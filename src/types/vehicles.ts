import z from "zod";

export const VehicleType = ["truck","trailer","forklift","crane"];

export const VehicleStatus = ["active","retired","in_maintenance"];

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const VehicleValidationSchema = z.object({
    plate : z.string().trim().min(2).max(20),
    type : z.enum(VehicleType),
    capacity_tons : z.string(),
    year : z.number().int().min(1970).max(new Date().getFullYear() + 1),
    status : z.enum(VehicleStatus),
    insurance_expiry : z.string().regex(dateRegex, "YYYY-MM-DD").nullable().optional(),
    registration_expiry : z.string().regex(dateRegex, "YYYY-MM-DD").nullable().optional(),
    service_interval_months : z.number().int().min(1).default(6)
})

export const VehicleUpdateValidationSchema = z.object({
    plate : z.string().trim().min(2).max(20).optional(),
    type : z.enum(VehicleType).optional(),
    capacity_tons : z.string().optional(),  
    year : z.number().int().min(1970).max(new Date().getFullYear() + 1).optional(),
    status : z.enum(VehicleStatus).optional(),
    insurance_expiry : z.string().regex(dateRegex, "YYYY-MM-DD").nullable().optional(),
    registration_expiry : z.string().regex(dateRegex, "YYYY-MM-DD").nullable().optional(),
    service_interval_months : z.number().int().min(1).default(6).optional()
})

export type Vehicle = z.infer<typeof VehicleValidationSchema>;
export type VehicleUpdate = z.infer<typeof VehicleUpdateValidationSchema>;
export type VehicleType = (typeof VehicleType)[number];
export type VehicleStatus = (typeof VehicleStatus)[number];


export type SavedVehicle = {
    id : number,
    plate : string,
    type : VehicleType,
    capacity_tons : string,
    year : number,
    status : VehicleStatus,
    insurance_expiry : string | null,
    registration_expiry : string | null,
    service_interval_months : number,
    current_odometer : number | null,
    created_at : Date
}




