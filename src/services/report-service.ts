import { ReportRepository } from "@/repository/report-repository";
import { InvoiceRepository } from "@/repository/invoice-repository";
import { toCents, fromCents } from "@/lib/money";
import { todayInBeirut, toDateString, addDays } from "@/lib/dates";
import {
    ProfitQuery,
    ProfitReport,
    ProfitRow,
    Kpis,
    TruckUtilization,
    AuditFilters,
    MonthRange,
} from "@/types/report";

// "2026-11" -> { start: "2026-11-01", end: "2026-11-30", days: 30 }
function getMonthRange(month: string): MonthRange {
    const [year, m] = month.split("-").map(Number);
    const days = new Date(Date.UTC(year, m, 0)).getUTCDate();

    return {
        start: `${month}-01`,
        end: `${month}-${String(days).padStart(2, "0")}`,
        days: days,
    };
}

// "2026-11-25" -> "25/11"
function shortDate(value: Date | null): string {
    const date = toDateString(value);
    if (!date) return "";
    const [, month, day] = date.split("-");
    return `${day}/${month}`;
}

// adds revenue and cost to a row of the report (creates the row if it's new)
type Bucket = { label: string; revenue: number; cost: number };

function addToBucket(buckets: Map<number, Bucket>, key: number, label: string, revenueCents: number, costCents: number) {
    const bucket = buckets.get(key) ?? { label: label, revenue: 0, cost: 0 };
    bucket.revenue += revenueCents;
    bucket.cost += costCents;
    buckets.set(key, bucket);
}

function toRow(key: number, bucket: Bucket): ProfitRow {
    return {
        key: key,
        label: bucket.label,
        revenue: fromCents(bucket.revenue),
        cost: fromCents(bucket.cost),
        profit: fromCents(bucket.revenue - bucket.cost),
    };
}

export class ReportService {
    /////////REVENUE, COST AND PROFIT ; delivered trips and done services only
    static async getProfitReport(query: ProfitQuery): Promise<ProfitReport> {
        const range = getMonthRange(query.month);

        const trips = await ReportRepository.getDeliveredTrips(range.start, range.end);
        const services = await ReportRepository.getDoneServices(range.start, range.end);
        const tripExpenses = await ReportRepository.getTripExpenseTotals(trips.map((trip) => trip.id));

        // names for the labels
        const clientIds = [...new Set([...trips.map((t) => t.client_id), ...services.map((s) => s.client_id)])];
        const clientNames = await ReportRepository.getClientNames(clientIds);

        const buckets = new Map<number, Bucket>();

        //  one row per trip
        if (query.group_by === "trip") {
            for (const trip of trips) {
                const label = `#${trip.id} ${shortDate(trip.actual_start_date)} ${trip.loading_place} -> ${trip.discharge_place}`;
                addToBucket(buckets, trip.id, label, toCents(trip.agreed_price), toCents(tripExpenses.get(trip.id)));
            }
        }

        //  one row per service
        if (query.group_by === "service") {
            for (const service of services) {
                const label = `#${service.id} ${service.service_type.replace("_", " ")} - ${clientNames.get(service.client_id) ?? ""}`;
                addToBucket(buckets, service.id, label, toCents(service.selling_price), toCents(service.cost));
            }
        }

        //  one row per client (trips + services)
        if (query.group_by === "client") {
            for (const trip of trips) {
                const label = clientNames.get(trip.client_id) ?? "";
                addToBucket(buckets, trip.client_id, label, toCents(trip.agreed_price), toCents(tripExpenses.get(trip.id)));
            }
            for (const service of services) {
                const label = clientNames.get(service.client_id) ?? "";
                addToBucket(buckets, service.client_id, label, toCents(service.selling_price), toCents(service.cost));
            }
        }

        //  one row per vehicle (its trips + its services + expenses put directly on it this month)
        if (query.group_by === "truck") {
            const vehicleExpenses = await ReportRepository.getVehicleExpenseTotals(range.start, range.end);

            const vehicleIds = [
                ...trips.map((t) => t.truck_id),
                ...services.map((s) => s.vehicle_id),
                ...vehicleExpenses.keys(),
            ].filter((id): id is number => id !== null);
            const plates = await ReportRepository.getVehiclePlates([...new Set(vehicleIds)]);

            for (const trip of trips) {
                if (!trip.truck_id) continue;
                addToBucket(buckets, trip.truck_id, plates.get(trip.truck_id) ?? "", toCents(trip.agreed_price), toCents(tripExpenses.get(trip.id)));
            }
            for (const service of services) {
                if (!service.vehicle_id) continue;
                addToBucket(buckets, service.vehicle_id, plates.get(service.vehicle_id) ?? "", toCents(service.selling_price), toCents(service.cost));
            }
            for (const [vehicleId, amount] of vehicleExpenses) {
                addToBucket(buckets, vehicleId, plates.get(vehicleId) ?? "", 0, toCents(amount));
            }
        }

        // rows sorted by profit, best first
        const rows = [...buckets.entries()]
            .map(([key, bucket]) => toRow(key, bucket))
            .sort((a, b) => toCents(b.profit) - toCents(a.profit));

        // totals = sum of all rows
        const totals: Bucket = { label: "Total", revenue: 0, cost: 0 };
        for (const bucket of buckets.values()) {
            totals.revenue += bucket.revenue;
            totals.cost += bucket.cost;
        }

        return {
            month: query.month,
            group_by: query.group_by,
            rows: rows,
            totals: toRow(0, totals),
        };
    }

    /////////MONTHLY KPI DASHBOARD 
    static async getKpis(month: string): Promise<Kpis> {
        const range = getMonthRange(month);

        const trips = await ReportRepository.getDeliveredTrips(range.start, range.end);
        const services = await ReportRepository.getDoneServices(range.start, range.end);

        //   profit = revenue - all expenses of the month - cost of the services
        const revenueCents =
            trips.reduce((sum, trip) => sum + toCents(trip.agreed_price), 0) +
            services.reduce((sum, service) => sum + toCents(service.selling_price), 0);

        const expensesCents = toCents(await ReportRepository.getTotalExpenses(range.start, range.end));
        const serviceCostCents = services.reduce((sum, service) => sum + toCents(service.cost), 0);

        const profitCents = revenueCents - expensesCents - serviceCostCents;

        //   receivables = what clients still owe on invoices issued until the end of the month
        const invoices = await InvoiceRepository.getInvoices();
        const receivablesCents = invoices
            .filter((invoice) => invoice.issue_date <= range.end)
            .filter((invoice) => invoice.status === "unpaid" || invoice.status === "partially_paid")
            .reduce((sum, invoice) => sum + toCents(invoice.balance), 0);

        //   cost per km = expenses of the month / km driven on trips delivered this month
        const totalKm = trips.reduce((sum, trip) => {
            if (trip.start_odometer === null || trip.end_odometer === null) return sum;
            return sum + (trip.end_odometer - trip.start_odometer);
        }, 0);

        const costPerKm = totalKm > 0 ? (expensesCents / 100 / totalKm).toFixed(2) : null;

        //   on time rate = trips delivered on or before the expected date / trips delivered
        const onTime = trips.filter(
            (trip) => toDateString(trip.actual_delivery_date)! <= toDateString(trip.expected_delivery_date)!
        ).length;

        const onTimeRate = trips.length > 0 ? Number((onTime / trips.length).toFixed(2)) : null;

        return {
            month: month,
            profit: fromCents(profitCents),
            receivables: fromCents(receivablesCents),
            cost_per_km: costPerKm,
            on_time_rate: onTimeRate,
            truck_utilization: await this.getTruckUtilization(range),
        };
    }

    /////////AUDIT LOG OF MONEY RECORDS ; read only
    static async getAuditLogs(filters: AuditFilters) {
        const { total, data } = await ReportRepository.getAuditLogs(filters);
        return {
            page: filters.page,
            page_size: filters.page_size,
            total: total,
            data: data,
        };
    }

    // ============================== HELPERS ==============================

    /////////TRUCK UTILIZATION = busy days in the month / days in the month
    private static async getTruckUtilization(range: MonthRange): Promise<TruckUtilization[]> {
        const trucks = await ReportRepository.getTrucks();
        const trips = await ReportRepository.getTripsTouchingMonth(range.start, range.end);

        // truck id -> the days it was busy (a Set, so two trips on the same day count once)
        const busyDays = new Map<number, Set<string>>();

        for (const trip of trips) {
            let start: string;
            let end: string;

            // busy rule
            if (trip.status === "assigned") {
                start = toDateString(trip.expected_start_date)!;
                end = toDateString(trip.expected_delivery_date)!;
            } else if (trip.status === "in_transit") {
                start = toDateString(trip.actual_start_date)!;
                end = range.end; // no end until delivered
            } else {
                start = toDateString(trip.actual_start_date)!;
                end = toDateString(trip.actual_delivery_date)!;
            }

            // keep only the part inside the month
            if (start < range.start) start = range.start;
            if (end > range.end) end = range.end;

            const days = busyDays.get(trip.truck_id!) ?? new Set<string>();
            for (let day = start; day <= end; day = addDays(day, 1)) {
                days.add(day);
            }
            busyDays.set(trip.truck_id!, days);
        }

        return trucks.map((truck) => ({
            truck_id: truck.id,
            plate: truck.plate,
            utilization: Number(((busyDays.get(truck.id)?.size ?? 0) / range.days).toFixed(2)),
        }));
    }
}