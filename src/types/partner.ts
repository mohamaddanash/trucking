import z from "zod"
export const partnertypes = ["clearance","shipping","equipment","other"] as const
export const PartnerValidationSchema = z.object({
    name : z.string().trim().min(3).max(20),
    type : z.enum(partnertypes),
    phone : z.string().min(6).max(20),
    address : z.string().max(200).nullable().optional(),
    notes : z.string().max(1000).nullable().optional()
})

export type Partner = z.infer<typeof PartnerValidationSchema>;

export const PartnerUpdateValidationSchema = z.object({
    name : z.string().trim().min(2).max(100).optional(),
    type : z.enum(partnertypes).optional(),
    phone : z.string().min(8).max(20).optional(),
    address : z.string().max(200).nullable().optional(),
    notes : z.string().max(1000).nullable().optional()
})


export type PartnerUpdate = z.infer<typeof PartnerUpdateValidationSchema>;
export type PartnerType = (typeof partnertypes)[number];

export type SavedPartner = {
    id : number,
    name : string,
    type : PartnerType,
    phone : string,
    address : string | null,
    notes : string | null,
    created_at : Date  
}