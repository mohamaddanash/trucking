import { prisma } from "@/lib/db";
import { toDate, toDateString } from "@/lib/dates";
import { Expense, ExpenseUpdate, ExpenseFilters, SavedExpense } from "@/types/expense";

// turns the database row into what the API sends back
function formatExpense(expense: any): SavedExpense {
    return {
        id: expense.id,
        category: expense.category,
        amount: Number(expense.amount).toFixed(2),
        expense_date: toDateString(expense.expense_date)!,
        trip_id: expense.trip_id,
        truck_id: expense.truck_id,
        maintenance_entry_id: expense.maintenance_entry_id,
        created_by: expense.created_by,
        created_at: expense.created_at,
    };
}

// what we save in the audit log (old_value / new value ) 
function auditValue(expense: SavedExpense) {
    return {
        category: expense.category,
        amount: expense.amount,
        expense_date: expense.expense_date,
        trip_id: expense.trip_id,
        truck_id: expense.truck_id,
    };
}

export class ExpenseRepository {
    // create the expenses
    static async createExpense(data: Expense, userId: number): Promise<SavedExpense> {
        return await prisma.$transaction(async (tx) => {
            const row = await tx.expenses.create({
                data: {
                    category: data.category,
                    amount: data.amount,
                    expense_date: toDate(data.expense_date)!,
                    trip_id: data.trip_id ?? null,
                    truck_id: data.truck_id ?? null,
                    created_by: userId,
                    created_at: new Date(),
                },
            });
            const expense = formatExpense(row);

            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    entity_type: "expense",
                    entity_id: expense.id,
                    action: "create",
                    old_value: undefined,
                    new_value: auditValue(expense),
                    created_at: new Date(),
                },
            });

            return expense;
        });
    }

    // get the expenses
    static async getExpenses(filters: ExpenseFilters) {
        const where = {
            ...(filters.trip_id && { trip_id: filters.trip_id }),
            ...(filters.truck_id && { truck_id: filters.truck_id }),
            ...(filters.category && { category: filters.category }),
            ...((filters.from || filters.to) && {
                expense_date: {
                    ...(filters.from && { gte: toDate(filters.from)! }),
                    ...(filters.to && { lte: toDate(filters.to)! }),
                },
            }),
        };

        const total = await prisma.expenses.count({ where });

        const expenses = await prisma.expenses.findMany({
            where,
            orderBy: { expense_date: "desc" },
            skip: (filters.page - 1) * filters.page_size,
            take: filters.page_size,
        });

        return { total, expenses: expenses.map(formatExpense) };
    }

    // get one expense by ID
    static async getExpenseById(id: number): Promise<SavedExpense | null> {
        const expense = await prisma.expenses.findUnique({
            where: { id },
        });
        return expense ? formatExpense(expense) : null;
    }
    // update the expense
    static async updateExpense(id: number, data: ExpenseUpdate, userId: number, old: SavedExpense): Promise<SavedExpense> {
        return await prisma.$transaction(async (tx) => {
            const updateData: any = { ...data };

            if (data.expense_date) {
                updateData.expense_date = toDate(data.expense_date);
            }

            const row = await tx.expenses.update({
                where: { id },
                data: updateData,
            });
            const expense = formatExpense(row);

            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    entity_type: "expense",
                    entity_id: id,
                    action: "edit",
                    old_value: auditValue(old),
                    new_value: auditValue(expense),
                    created_at: new Date(),
                },
            });

            return expense;
        });
    }

    // delete the expenses
    static async deleteExpense(old: SavedExpense, userId: number): Promise<void> {
        await prisma.$transaction(async (tx) => {
            await tx.expenses.delete({
                where: { id: old.id },
            });

            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    entity_type: "expense",
                    entity_id: old.id,
                    action: "delete",
                    old_value: auditValue(old),
                    new_value: undefined,
                    created_at: new Date(),
                },
            });
        });
    }

    // check the trip and the vehicle exit
    static async tripExists(id: number): Promise<boolean> {
        const trip = await prisma.trips.findUnique({ where: { id }, select: { id: true } });
        return trip !== null;
    }

    static async vehicleExists(id: number): Promise<boolean> {
        const vehicle = await prisma.vehicles.findUnique({ where: { id }, select: { id: true } });
        return vehicle !== null;
    }
}