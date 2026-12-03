import z from "zod";


export const RoleEnum = z.enum(["owner" , "dispatcher", "accountant", "driver","facilitator"])
export type Role = z.infer<typeof RoleEnum>;


export const UserValidationSchema = z.object({
    name : z.string().trim().min(3).max(20),
    username : z.string().trim().min(3).max(10),
    password : z.string().trim().min(4).max(100),
    role : RoleEnum
})

export type User = z.infer<typeof UserValidationSchema>;


const updateUserValidationSchema = z.object({
    name : z.string().trim().min(3).max(20).optional(),
    username : z.string().trim().min(3).max(10).optional(),
    password : z.string().trim().min(4).max(100).optional(),
    role : RoleEnum.optional(),
    is_active : z.boolean().optional(),
});

export type UpdateUser = z.infer<typeof updateUserValidationSchema>;
export type SafeUser = {
    id : number , 
    name : string , 
    username : string ,
    role  :Role , 
    is_active : boolean , 
    locked_until : Date | null, 
    created_at : Date
};