import { ExpenseRepository } from "@/repository/expense-repository";
import { Expense, ExpenseUpdate, ExpenseFilters, SavedExpense } from "@/types/expense";

// the fields every expense must respect, on create and on edit
type ExpenseRulesData = {
    amount : string,
    trip_id : number | null,
    truck_id : number | null
};

export class ExpenseService {
    static async createExpense(data: Expense, userId: number): Promise<SavedExpense> {
        await this.checkExpenseRules({
            amount: data.amount,
            trip_id: data.trip_id ?? null,
            truck_id: data.truck_id ?? null,
        });

        return await ExpenseRepository.createExpense(data, userId);
    }

    static async getExpenses(filters: ExpenseFilters) {
        const { total, expenses } = await ExpenseRepository.getExpenses(filters);
        return {
            page: filters.page,
            page_size: filters.page_size,
            total: total,
            data: expenses,
        };
    }

    static async getExpenseById(id: number): Promise<SavedExpense> {
        const expense = await ExpenseRepository.getExpenseById(id);
        if (!expense) {
            throw new Error("expense with this id is not found");
        }
        return expense;
    }

    // edit an expense : checks the expense as it will be after the change
    static async updateExpense(id: number, data: ExpenseUpdate, userId: number): Promise<SavedExpense> {
        const expense = await this.getExpenseById(id);

        // the expense as it will be after the change
        const after = { ...expense, ...data };

        // an expense made by a maintenance entry stays repairs on the same vehicle
        if (expense.maintenance_entry_id !== null) {
            const linkChanged =
                after.category !== expense.category ||
                after.trip_id !== expense.trip_id ||
                after.truck_id !== expense.truck_id;

            if (linkChanged) {
                throw new Error("expense from maintenance");
            }
        }

        await this.checkExpenseRules({
            amount: after.amount,
            trip_id: after.trip_id ?? null,
            truck_id: after.truck_id ?? null,
        });

        return await ExpenseRepository.updateExpense(id, data, userId, expense);
    }

    // delete an expense
    static async deleteExpense(id: number, userId: number): Promise<void> {
        const expense = await this.getExpenseById(id);

        // a maintenance expense is deleted with its maintenance entry, not alone
        if (expense.maintenance_entry_id !== null) {
            throw new Error("expense is from the maintenance");
        }

        await ExpenseRepository.deleteExpense(expense, userId);
    }

    // checks operations

    // check for create and edit
    private static async checkExpenseRules(data: ExpenseRulesData): Promise<void> {
        if (Number(data.amount) <= 0) {
            throw new Error("invalid amount");
        }

        // exactly one: a trip OR a vehicle, not both, not none
        const hasTrip = data.trip_id !== null;
        const hasTruck = data.truck_id !== null;

        if (hasTrip === hasTruck) {
            throw new Error("expense link required");
        }

        if (hasTrip && !(await ExpenseRepository.tripExists(data.trip_id!))) {
            throw new Error("trip not found");
        }

        if (hasTruck && !(await ExpenseRepository.vehicleExists(data.truck_id!))) {
            throw new Error("vehicle not found");
        }
    }
}