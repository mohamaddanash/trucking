import z from "zod";
import { SavedVehicle } from "@/types/vehicles";
import { SavedExpense } from "@/types/expense";

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const moneyRegex = /^\d+\.\d{2}$/;

// RECORD MAINTENANCE (POST /vehicles/{id}/maintenance)
export const MaintenanceValidationSchema = z.object({
    entry_date : z.string().regex(dateRegex),
    odometer : z.number().int().min(0),
    cost : z.string().regex(moneyRegex),
    notes : z.string().max(1000).nullable().optional()
})

// DOCUMENT ALERTS (GET /alerts/documents?days=30)
export const DocumentAlertsQuerySchema = z.object({
    days : z.coerce.number().int().min(1).max(365).default(30)
})

export type Maintenance = z.infer<typeof MaintenanceValidationSchema>;

// cost is not on the entry, it comes from the linked repairs expense
export type SavedMaintenanceEntry = {
    id : number,
    vehicle_id : number,
    entry_date : string,
    odometer : number,
    cost : string,
    notes : string | null,
    expense_id : number,
    created_by : number,
    created_at : Date
};

export type MaintenanceResult = {
    entry : SavedMaintenanceEntry,
    expense : SavedExpense
};

export type MaintenanceDue = {
    vehicle : SavedVehicle,
    last_service_date : string | null,
    due_date : string
};

export type DocumentAlert = {
    kind : "insurance" | "registration" | "driver_license",
    vehicle_id : number | null,
    driver_id : number | null,
    label : string,
    expiry_date : string,
    days_left : number
};