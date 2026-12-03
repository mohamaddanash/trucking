import z from "zod";

export const tripStatuses = ["planned", "assigned", "in_transit", "delivered", "cancelled"] as const;

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const moneyRegex = /^\d+\.\d{2}$/;

const date = z.string().regex(dateRegex, "YYYY-MM-DD");
const money = z.string().regex(moneyRegex);

// create (post : trips)
export const TripValidationSchema = z.object({
    client_id : z.number().int().positive(),
    agent_id : z.number().int().positive().nullable().optional(),
    receiver_id : z.number().int().positive().nullable().optional(),
    loading_place : z.string().trim().min(2).max(200),
    discharge_place : z.string().trim().min(2).max(200),
    cargo : z.string().trim().min(2).max(200),
    expected_start_date : date,
    expected_delivery_date : date,
    agreed_price : money
})

// edit (PATCH /trips/{id}) ; the client can't change
export const TripUpdateValidationSchema = z.object({
    agent_id : z.number().int().positive().nullable().optional(),
    receiver_id : z.number().int().positive().nullable().optional(),
    loading_place : z.string().trim().min(2).max(200).optional(),
    discharge_place : z.string().trim().min(2).max(200).optional(),
    cargo : z.string().trim().min(2).max(200).optional(),
    expected_start_date : date.optional(),
    expected_delivery_date : date.optional(),
    agreed_price : money.optional()
})

// assign (POST /trips/{id}/assign)
export const TripAssignValidationSchema = z.object({
    truck_id : z.number().int().positive(),
    trailer_id : z.number().int().positive(),
    driver_id : z.number().int().positive()
})

// status (POST /trips/{id}/status)
export const TripStatusValidationSchema = z.object({
    to_status : z.enum(["in_transit", "delivered", "cancelled"]),
    cancel_reason : z.string().trim().min(3).max(500).optional()
})

// odometer (PATCH /trips/{id}/odometer and /me/trips/{id}/odometer)
export const OdometerValidationSchema = z.object({
    start_odometer : z.number().int().min(0).optional(),
    end_odometer : z.number().int().min(0).optional()
})

// filters (GET /trips and /trips/export)
export const TripFiltersSchema = z.object({
    from : date.optional(),
    to : date.optional(),
    client_id : z.coerce.number().int().positive().optional(),
    receiver_id : z.coerce.number().int().positive().optional(),
    truck_id : z.coerce.number().int().positive().optional(),
    driver_id : z.coerce.number().int().positive().optional(),
    status : z.enum(tripStatuses).optional(),
    sort : z.string().optional(),
    page : z.coerce.number().int().min(1).default(1),
    page_size : z.coerce.number().int().min(1).max(100).default(20)
})

export type Trip = z.infer<typeof TripValidationSchema>;
export type TripUpdate = z.infer<typeof TripUpdateValidationSchema>;
export type TripAssign = z.infer<typeof TripAssignValidationSchema>;
export type TripStatusRequest = z.infer<typeof TripStatusValidationSchema>;
export type Odometer = z.infer<typeof OdometerValidationSchema>;
export type TripFilters = z.infer<typeof TripFiltersSchema>;
export type TripStatus = (typeof tripStatuses)[number];

// WHAT OWNER, DISPATCHER AND ACCOUNTANT SEE
export type SavedTrip = {
    id : number,
    client_id : number,
    agent_id : number | null,
    receiver_id : number | null,
    truck_id : number | null,
    trailer_id : number | null,
    driver_id : number | null,
    loading_place : string,
    discharge_place : string,
    cargo : string,
    expected_start_date : string,
    actual_start_date : string | null,
    expected_delivery_date : string,
    actual_delivery_date : string | null,
    agreed_price : string,
    status : TripStatus,
    start_odometer : number | null,
    end_odometer : number | null,
    distance_km : number | null,
    cancel_reason : string | null,
    is_invoiced : boolean,
    created_by : number,
    created_at : Date
};

// WHAT THE DRIVER SEES (no price)
export type DriverTrip = {
    id : number,
    client_name : string,
    agent_name : string | null,
    agent_phone : string | null,
    receiver_name : string | null,
    receiver_phone : string | null,
    loading_place : string,
    discharge_place : string,
    cargo : string,
    expected_start_date : string,
    expected_delivery_date : string,
    truck_plate : string | null,
    trailer_plate : string | null,
    status : TripStatus,
    start_odometer : number | null,
    end_odometer : number | null,
    distance_km : number | null
};

export type TripStatusChange = {
    id : number,
    trip_id : number,
    from_status : TripStatus | null,
    to_status : TripStatus,
    changed_by : number,
    changed_at : Date
};

// the days a trip keeps its truck, trailer and driver busy (end null = no end yet)
export type BusyPeriod = {
    start : string,
    end : string | null
};