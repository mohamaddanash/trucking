import z from "zod";

export const expenseCategories = ["fuel", "tolls", "repairs", "driver_pay", "fines"] as const;

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const moneyRegex = /^\d+\.\d{2}$/;

const date = z.string().regex(dateRegex, "YYYY-MM-DD");
const money = z.string().regex(moneyRegex, "1250.00");

export const ExpenseValidationSchema = z.object({
    category : z.enum(expenseCategories),
    amount : money,
    expense_date : date,
    trip_id : z.number().int().positive().nullable().optional(),
    truck_id : z.number().int().positive().nullable().optional()
})

export const ExpenseUpdateValidationSchema = z.object({
    category : z.enum(expenseCategories).optional(),
    amount : money.optional(),
    expense_date : date.optional(),
    trip_id : z.number().int().positive().nullable().optional(),
    truck_id : z.number().int().positive().nullable().optional()
})

export const ExpenseFiltersSchema = z.object({
    trip_id : z.coerce.number().int().positive().optional(),
    truck_id : z.coerce.number().int().positive().optional(),
    category : z.enum(expenseCategories).optional(),
    from : date.optional(),
    to : date.optional(),
    page : z.coerce.number().int().min(1).default(1),
    page_size : z.coerce.number().int().min(1).max(100).default(20)
})

export type Expense = z.infer<typeof ExpenseValidationSchema>;
export type ExpenseUpdate = z.infer<typeof ExpenseUpdateValidationSchema>;
export type ExpenseFilters = z.infer<typeof ExpenseFiltersSchema>;
export type ExpenseCategory = (typeof expenseCategories)[number];

export type SavedExpense = {
    id : number,
    category : ExpenseCategory,
    amount : string,
    expense_date : string,
    trip_id : number | null,
    truck_id : number | null,
    maintenance_entry_id : number | null,
    created_by : number,
    created_at : Date
};