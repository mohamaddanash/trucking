import z from "zod";

export const containerTypes = ["dry", "high_cube", "reefer", "open_top", "flat_rack", "tank"] as const;
export const containerStatuses = ["in_warehouse", "in_use", "damaged", "sold"] as const;
export const containerSizes = [20, 40, 45] as const;

const containerNumberRegex = /^[A-Z]{4}\d{7}$/;
const numberRegex = /^\d+(\.\d{1,2})?$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const moneyRegex = /^\d+\.\d{2}$/;

export const ContainerValidationSchema = z.object({
    container_number : z.string().regex(containerNumberRegex),
    size_ft : z.union([z.literal(20), z.literal(40), z.literal(45)]),
    type : z.enum(containerTypes),
    cbm : z.string().regex(numberRegex),
    purchase_date : z.string().regex(dateRegex).optional(),
    purchase_price : z.string().regex(moneyRegex).optional(),
    status : z.enum(containerStatuses),
    location : z.string().max(100).nullable().optional()
})

export const ContainerUpdateValidationSchema = z.object({
    container_number : z.string().regex(containerNumberRegex).optional(),
    size_ft : z.union([z.literal(20), z.literal(40), z.literal(45)]).optional(),
    type : z.enum(containerTypes).optional(),
    cbm : z.string().regex(numberRegex).optional(),
    purchase_date : z.string().regex(dateRegex).optional(),
    purchase_price : z.string().regex(moneyRegex).optional(),
    status : z.enum(containerStatuses).optional(),
    location : z.string().max(100).nullable().optional()
})

export type Container = z.infer<typeof ContainerValidationSchema>;
export type ContainerUpdate = z.infer<typeof ContainerUpdateValidationSchema>;
export type ContainerType = (typeof containerTypes)[number];
export type ContainerStatus = (typeof containerStatuses)[number];



export type SavedContainer = {
    id : number,
    container_number : string,
    size_ft : number,
    type : ContainerType,
    cbm : string,
    purchase_date : string | null,
    purchase_price : string | null,
    status : ContainerStatus,
    location : string | null,
    created_at : Date
}

// chou el facilitator f ychouf 

export type ContainerBasic = Omit<SavedContainer, "purchase_date" | "purchase_price" | "created_at">;

export type ContainerFilters = {
    status? : ContainerStatus,
    type? : ContainerType,
    size_ft? : number
};

