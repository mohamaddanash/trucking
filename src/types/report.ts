import z from "zod";

const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const groupByOptions = ["trip", "service", "truck", "client"] as const;
export const auditEntityTypes = ["trip", "invoice", "payment", "expense", "service"] as const;
export const auditActions = ["create", "edit", "delete", "void", "assign"] as const;

/////////PROFIT (GET /reports/profit?month=2026-11&group_by=client)
export const ProfitQuerySchema = z.object({
    month : z.string().regex(monthRegex, "Month must be YYYY-MM"),
    group_by : z.enum(groupByOptions)
})

/////////KPIS (GET /reports/kpis?month=2026-11)
export const KpisQuerySchema = z.object({
    month : z.string().regex(monthRegex, "Month must be YYYY-MM")
})

/////////AUDIT LOG (GET /audit-logs)
export const AuditFiltersSchema = z.object({
    entity_type : z.enum(auditEntityTypes).optional(),
    entity_id : z.coerce.number().int().positive().optional(),
    user_id : z.coerce.number().int().positive().optional(),
    from : z.string().regex(dateRegex, "Date must be YYYY-MM-DD").optional(),
    to : z.string().regex(dateRegex, "Date must be YYYY-MM-DD").optional(),
    page : z.coerce.number().int().min(1).default(1),
    page_size : z.coerce.number().int().min(1).max(100).default(20)
})

export type ProfitQuery = z.infer<typeof ProfitQuerySchema>;
export type AuditFilters = z.infer<typeof AuditFiltersSchema>;
export type GroupBy = (typeof groupByOptions)[number];

export type ProfitRow = {
    key : number,
    label : string,
    revenue : string,
    cost : string,
    profit : string
};

export type ProfitReport = {
    month : string,
    group_by : GroupBy,
    rows : ProfitRow[],
    totals : ProfitRow
};

export type TruckUtilization = {
    truck_id : number,
    plate : string,
    utilization : number
};

export type Kpis = {
    month : string,
    profit : string,
    receivables : string,
    cost_per_km : string | null,
    on_time_rate : number | null,
    truck_utilization : TruckUtilization[]
};

export type SavedAuditLog = {
    id : number,
    user_id : number,
    user_name : string,
    entity_type : (typeof auditEntityTypes)[number],
    entity_id : number,
    action : (typeof auditActions)[number],
    old_value : Record<string, unknown> | null,
    new_value : Record<string, unknown> | null,
    created_at : Date
};

// first day, last day and number of days of a month
export type MonthRange = {
    start : string,
    end : string,
    days : number
};