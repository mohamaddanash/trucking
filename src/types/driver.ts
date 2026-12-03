import z from "zod";

const phoneRegex = /^\+961\d{7,8}$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const DriverValidationSchema = z.object({
    name : z.string().trim().min(2).max(100),
    phone : z.string().regex(phoneRegex, "~+96171123456"),
    license_number : z.string().trim().min(3).max(30),
    license_category : z.string().trim().min(2).max(50),
    license_expiry : z.string().regex(dateRegex, "YYYY-MM-DD"),
    user_id : z.number().int().positive().nullable().optional()
})

export const DriverUpdateValidationSchema = z.object({
    name : z.string().trim().min(2).max(100).optional(),
    phone : z.string().regex(phoneRegex, "~+96171123456").optional(),
    license_number : z.string().trim().min(3).max(30).optional(),
    license_category : z.string().trim().min(2).max(50).optional(),
    license_expiry : z.string().regex(dateRegex, "YYYY-MM-DD").optional(),
    user_id : z.number().int().positive().nullable().optional()
})

export type Driver = z.infer<typeof DriverValidationSchema>;
export type DriverUpdate = z.infer<typeof DriverUpdateValidationSchema>;

export type SavedDriver = {
    id : number,
    user_id : number | null,
    name : string,
    phone : string,
    license_number : string,
    license_category : string,
    license_expiry : string,
    created_at : Date
};