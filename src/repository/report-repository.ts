import { prisma } from "@/lib/db";
import { toDate, addDays } from "@/lib/dates";
import { AuditFilters, SavedAuditLog } from "@/types/report";

export class ReportRepository {
    /////////HERE WE GET THE TRIPS DELIVERED IN THE MONTH
    static async getDeliveredTrips(start: string, end: string) {
        return await prisma.trips.findMany({
            where: {
                status: "delivered",
                actual_delivery_date: { gte: toDate(start)!, lte: toDate(end)! },
            },
            select: {
                id: true,
                client_id: true,
                truck_id: true,
                agreed_price: true,
                loading_place: true,
                discharge_place: true,
                expected_delivery_date: true,
                actual_start_date: true,
                actual_delivery_date: true,
                start_odometer: true,
                end_odometer: true,
            },
        });
    }

    /////////HERE WE GET THE SERVICES DONE IN THE MONTH (by end date)
    static async getDoneServices(start: string, end: string) {
        return await prisma.services.findMany({
            where: {
                status: "done",
                end_date: { gte: toDate(start)!, lte: toDate(end)! },
            },
            select: {
                id: true,
                client_id: true,
                vehicle_id: true,
                service_type: true,
                cost: true,
                selling_price: true,
            },
        });
    }

    /////////HERE WE SUM THE EXPENSES OF EACH TRIP (trip id -> amount)
    static async getTripExpenseTotals(tripIds: number[]): Promise<Map<number, number>> {
        const result = new Map<number, number>();
        if (tripIds.length === 0) return result;

        const rows = await prisma.expenses.groupBy({
            by: ["trip_id"],
            where: { trip_id: { in: tripIds } },
            _sum: { amount: true },
        });

        for (const row of rows) {
            result.set(row.trip_id!, Number(row._sum.amount ?? 0));
        }
        return result;
    }

    /////////HERE WE SUM THE EXPENSES PUT DIRECTLY ON EACH VEHICLE IN THE MONTH (vehicle id -> amount)
    static async getVehicleExpenseTotals(start: string, end: string): Promise<Map<number, number>> {
        const rows = await prisma.expenses.groupBy({
            by: ["truck_id"],
            where: {
                truck_id: { not: null },
                expense_date: { gte: toDate(start)!, lte: toDate(end)! },
            },
            _sum: { amount: true },
        });

        const result = new Map<number, number>();
        for (const row of rows) {
            result.set(row.truck_id!, Number(row._sum.amount ?? 0));
        }
        return result;
    }

    /////////HERE WE SUM ALL THE EXPENSES OF THE MONTH
    static async getTotalExpenses(start: string, end: string): Promise<number> {
        const result = await prisma.expenses.aggregate({
            where: { expense_date: { gte: toDate(start)!, lte: toDate(end)! } },
            _sum: { amount: true },
        });
        return Number(result._sum.amount ?? 0);
    }

    /////////HERE WE GET NAMES AND PLATES FOR THE LABELS
    static async getClientNames(ids: number[]): Promise<Map<number, string>> {
        const clients = await prisma.clients.findMany({
            where: { id: { in: ids } },
            select: { id: true, name: true },
        });
        return new Map(clients.map((client) => [client.id, client.name]));
    }

    static async getVehiclePlates(ids: number[]): Promise<Map<number, string>> {
        const vehicles = await prisma.vehicles.findMany({
            where: { id: { in: ids } },
            select: { id: true, plate: true },
        });
        return new Map(vehicles.map((vehicle) => [vehicle.id, vehicle.plate]));
    }

    /////////HERE WE GET THE TRUCKS FOR UTILIZATION (not retired)
    static async getTrucks() {
        return await prisma.vehicles.findMany({
            where: { type: "truck", status: { not: "retired" } },
            select: { id: true, plate: true },
            orderBy: { plate: "asc" },
        });
    }

    /////////HERE WE GET THE TRIPS THAT KEEP A TRUCK BUSY DURING THE MONTH (busy rule)
    static async getTripsTouchingMonth(start: string, end: string) {
        const s = toDate(start)!;
        const e = toDate(end)!;

        return await prisma.trips.findMany({
            where: {
                truck_id: { not: null },
                OR: [
                    { status: "assigned", expected_start_date: { lte: e }, expected_delivery_date: { gte: s } },
                    { status: "in_transit", actual_start_date: { lte: e } },
                    { status: "delivered", actual_start_date: { lte: e }, actual_delivery_date: { gte: s } },
                ],
            },
            select: {
                truck_id: true,
                status: true,
                expected_start_date: true,
                expected_delivery_date: true,
                actual_start_date: true,
                actual_delivery_date: true,
            },
        });
    }

    /////////HERE WE GET THE AUDIT LOG (filters + pages, newest first)
    static async getAuditLogs(filters: AuditFilters) {
        const where = {
            ...(filters.entity_type && { entity_type: filters.entity_type }),
            ...(filters.entity_id && { entity_id: filters.entity_id }),
            ...(filters.user_id && { user_id: filters.user_id }),
            ...((filters.from || filters.to) && {
                created_at: {
                    ...(filters.from && { gte: toDate(filters.from)! }),
                    // "to" includes the whole day
                    ...(filters.to && { lt: toDate(addDays(filters.to, 1))! }),
                },
            }),
        };

        const total = await prisma.audit_logs.count({ where });

        const logs = await prisma.audit_logs.findMany({
            where,
            orderBy: [{ created_at: "desc" }, { id: "desc" }],
            skip: (filters.page - 1) * filters.page_size,
            take: filters.page_size,
        });

        // the names of the users who did the actions
        const userIds = [...new Set(logs.map((log) => log.user_id))];
        const users = await prisma.users.findMany({
            where: { id: { in: userIds } },
            select: { id: true, name: true },
        });
        const names = new Map(users.map((user) => [user.id, user.name]));

        const data: SavedAuditLog[] = logs.map((log) => ({
            id: log.id,
            user_id: log.user_id,
            user_name: names.get(log.user_id) ?? "",
            entity_type: log.entity_type as SavedAuditLog["entity_type"],
            entity_id: log.entity_id,
            action: log.action as SavedAuditLog["action"],
            old_value: (log.old_value as Record<string, unknown>) ?? null,
            new_value: (log.new_value as Record<string, unknown>) ?? null,
            created_at: log.created_at,
        }));

        return { total, data };
    }
}