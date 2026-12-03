import { prisma } from "@/lib/db";
import { toDate, toDateString } from "@/lib/dates";
import { Maintenance, SavedMaintenanceEntry, MaintenanceResult } from "@/types/maintenance";
import { SavedExpense } from "@/types/expense";

// turns the entry + its expense into what the API sends back
function formatEntry(entry: any, expense: any): SavedMaintenanceEntry {
    return {
        id: entry.id,
        vehicle_id: entry.vehicle_id,
        entry_date: toDateString(entry.entry_date)!,
        odometer: entry.odometer,
        cost: expense ? Number(expense.amount).toFixed(2) : "0.00",
        notes: entry.notes,
        expense_id: expense?.id ?? null,
        created_by: entry.created_by,
        created_at: entry.created_at,
    };
}

function formatExpense(expense: any): SavedExpense {
    return {
        id: expense.id,
        category: expense.category,
        amount: Number(expense.amount).toFixed(2),
        expense_date: toDateString(expense.expense_date)!,
        trip_id: expense.trip_id,
        truck_id: expense.truck_id,
        maintenance_entry_id: expense.maintenance_entry_id,
        created_by: expense.created_by,
        created_at: expense.created_at,
    };
}

export class MaintenanceRepository {
    // HERE WE SAVE THE ENTRY AND ITS REPAIRS EXPENSE (one transaction + audit log)
    static async createEntry(vehicleId: number, data: Maintenance, userId: number): Promise<MaintenanceResult> {
        return await prisma.$transaction(async (tx) => {
            const entry = await tx.maintenance_entries.create({
                data: {
                    vehicle_id: vehicleId,
                    entry_date: toDate(data.entry_date)!,
                    odometer: data.odometer,
                    notes: data.notes ?? null,
                    created_by: userId,
                    created_at: new Date(),
                },
            });

            // the cost lives only here, as a repairs expense on the vehicle
            const expense = await tx.expenses.create({
                data: {
                    category: "repairs",
                    amount: data.cost,
                    expense_date: toDate(data.entry_date)!,
                    trip_id: null,
                    truck_id: vehicleId,
                    maintenance_entry_id: entry.id,
                    created_by: userId,
                    created_at: new Date(),
                },
            });

            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    entity_type: "expense",
                    entity_id: expense.id,
                    action: "create",
                    new_value: {
                        category: "repairs",
                        amount: data.cost,
                        expense_date: data.entry_date,
                        truck_id: vehicleId,
                        maintenance_entry_id: entry.id,
                    },
                    created_at: new Date(),
                },
            });

            return {
                entry: formatEntry(entry, expense),
                expense: formatExpense(expense),
            };
        });
    }

    //HERE WE GET THE HISTORY OF A VEHICLE (newest first)
    static async getEntriesOfVehicle(vehicleId: number): Promise<SavedMaintenanceEntry[]> {
        const entries = await prisma.maintenance_entries.findMany({
            where: { vehicle_id: vehicleId },
            orderBy: [{ entry_date: "desc" }, { id: "desc" }],
        });

        if (entries.length === 0) return [];

        // the expenses that hold the cost of these entries
        const expenses = await prisma.expenses.findMany({
            where: { maintenance_entry_id: { in: entries.map((entry) => entry.id) } },
        });

        return entries.map((entry) => {
            const expense = expenses.find((e) => e.maintenance_entry_id === entry.id);
            return formatEntry(entry, expense);
        });
    }

    /////////HERE WE GET THE LAST SERVICE DATE OF EVERY VEHICLE
    static async getLastServiceDates(): Promise<Map<number, string>> {
        const rows = await prisma.maintenance_entries.groupBy({
            by: ["vehicle_id"],
            _max: { entry_date: true },
        });

        const result = new Map<number, string>();
        for (const row of rows) {
            if (row._max.entry_date) {
                result.set(row.vehicle_id, toDateString(row._max.entry_date)!);
            }
        }
        return result;
    }

    //HERE WE GET VEHICLE DOCUMENTS EXPIRING BEFORE A DATE (retired vehicles don't matter)
    static async getExpiringVehicles(untilDate: string) {
        const until = toDate(untilDate)!;

        return await prisma.vehicles.findMany({
            where: {
                status: { not: "retired" },
                OR: [
                    { insurance_expiry: { lte: until } },
                    { registration_expiry: { lte: until } },
                ],
            },
            select: { id: true, plate: true, insurance_expiry: true, registration_expiry: true },
        });
    }

    //HERE WE GET DRIVER LICENSES EXPIRING BEFORE A DATE
    static async getExpiringLicenses(untilDate: string) {
        return await prisma.drivers.findMany({
            where: { license_expiry: { lte: toDate(untilDate)! } },
            select: { id: true, name: true, license_expiry: true },
        });
    }
}