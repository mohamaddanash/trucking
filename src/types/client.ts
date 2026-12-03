import z from "zod"
export const ClientValidationSchema = z.object({
    name : z.string().trim().min(3).max(20),
    phone : z.string().trim().min(9).max(11),
    address : z.string().trim().min(4).max(50),
    notes : z.string().trim().min(3).max(100)
})

export type Client = z.infer<typeof ClientValidationSchema>;

export const ClientUpdateValidationSchema = z.object({
    name : z.string().trim().min(3).max(20).optional(),
    phone : z.string().trim().min(9).max(11).optional(),
    address : z.string().trim().min(4).max(50).optional(),
    notes : z.string().trim().min(3).max(100).optional()
})

export type ClientUpdate = z.infer<typeof ClientUpdateValidationSchema>;

export type SavedClient =  {
    id : number, 
    name : string, 
    phone : string , 
    address : string | null , 
    notes : string | null , 
    is_archived : boolean ,
    created_at : Date
}










