import z from "zod";

export const serviceTypes = ["container", "forklift", "crane", "clearance_commission", "shipping_commission", "labor"] as const;
export const serviceStatuses = ["planned", "done", "cancelled"] as const;

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const moneyRegex = /^\d+\.\d{2}$/;

const date = z.string().regex(dateRegex, "YYYY-MM-DD");
const money = z.string().regex(moneyRegex);

export const ServiceValidationSchema = z.object({
    client_id : z.number().int().positive(),
    trip_id : z.number().int().positive().nullable().optional(),
    service_type : z.enum(serviceTypes),
    container_id : z.number().int().positive().nullable().optional(),
    vehicle_id : z.number().int().positive().nullable().optional(),
    partner_id : z.number().int().positive().nullable().optional(),
    start_date : date,
    end_date : date,
    description : z.string().max(1000).nullable().optional(),
    cost : money.default("0.00"),
    selling_price : money
})

// edit (PATCH /services/{id}) ; the client can't change
export const ServiceUpdateValidationSchema = z.object({
    trip_id : z.number().int().positive().nullable().optional(),
    service_type : z.enum(serviceTypes).optional(),
    container_id : z.number().int().positive().nullable().optional(),
    vehicle_id : z.number().int().positive().nullable().optional(),
    partner_id : z.number().int().positive().nullable().optional(),
    start_date : date.optional(),
    end_date : date.optional(),
    description : z.string().max(1000).nullable().optional(),
    cost : money.optional(),
    selling_price : money.optional()
})

// status (POST /services/{id}/status)
export const ServiceStatusValidationSchema = z.object({
    to_status : z.enum(["done", "cancelled"])
})

// filters (GET /services)
export const ServiceFiltersSchema = z.object({
    client_id : z.coerce.number().int().positive().optional(),
    trip_id : z.coerce.number().int().positive().optional(),
    service_type : z.enum(serviceTypes).optional(),
    status : z.enum(serviceStatuses).optional(),
    from : date.optional(),
    to : date.optional(),
    page : z.coerce.number().int().min(1).default(1),
    page_size : z.coerce.number().int().min(1).max(100).default(20)
})

export type Service = z.infer<typeof ServiceValidationSchema>;
export type ServiceUpdate = z.infer<typeof ServiceUpdateValidationSchema>;
export type ServiceStatusRequest = z.infer<typeof ServiceStatusValidationSchema>;
export type ServiceFilters = z.infer<typeof ServiceFiltersSchema>;
export type ServiceType = (typeof serviceTypes)[number];
export type ServiceStatus = (typeof serviceStatuses)[number];

//what they can see
export type SavedService = {
    id : number,
    client_id : number,
    trip_id : number | null,
    service_type : ServiceType,
    container_id : number | null,
    vehicle_id : number | null,
    partner_id : number | null,
    start_date : string,
    end_date : string,
    description : string | null,
    cost : string,
    selling_price : string,
    profit : string,
    status : ServiceStatus,
    is_invoiced : boolean,
    created_by : number,
    created_at : Date
};

// what the facilitator can see
export type FacilitatorService = {
    id : number,
    service_type : ServiceType,
    start_date : string,
    end_date : string,
    client_name : string,
    location : string | null,
    vehicle_plate : string | null,
    container_number : string | null,
    description : string | null,
    status : ServiceStatus
};