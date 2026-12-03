import { MaintenanceRepository } from "@/repository/maintenance-repository";
import { VehicleRepository } from "@/repository/vehicle-repository";
import { todayInBeirut, addDays, addMonths, daysBetween, toDateString } from "@/lib/dates";
import {
    Maintenance,
    MaintenanceResult,
    SavedMaintenanceEntry,
    MaintenanceDue,
    DocumentAlert,
} from "@/types/maintenance";

export class MaintenanceService {
    //MAINTENANCE HISTORY OF A VEHICLE 
    static async getHistory(vehicleId: number): Promise<SavedMaintenanceEntry[]> {
        await this.checkVehicleExists(vehicleId);
        return await MaintenanceRepository.getEntriesOfVehicle(vehicleId);
    }

    ///RECORD MAINTENANCE 
    static async recordMaintenance(vehicleId: number, data: Maintenance, userId: number): Promise<MaintenanceResult> {
        await this.checkVehicleExists(vehicleId);

        if (Number(data.cost) <= 0) {
            throw new Error("invalid amount");
        }

        // we can't record maintenance that hasn't happened yet
        if (data.entry_date > todayInBeirut()) {
            throw new Error("date in future");
        }

        return await MaintenanceRepository.createEntry(vehicleId, data, userId);
    }

    /////////VEHICLES DUE FOR SERVICE
    // due date = last service + interval months
    static async getDueVehicles(): Promise<MaintenanceDue[]> {
        const today = todayInBeirut();
        const vehicles = await VehicleRepository.getVehicles();
        const lastDates = await MaintenanceRepository.getLastServiceDates();

        const result: MaintenanceDue[] = [];

        for (const vehicle of vehicles) {
            if (vehicle.status === "retired") continue;

            const lastService = lastDates.get(vehicle.id) ?? null;
            const startFrom = lastService ?? toDateString(vehicle.created_at)!;
            const dueDate = addMonths(startFrom, vehicle.service_interval_months);

            if (dueDate <= today) {
                result.push({
                    vehicle: vehicle,
                    last_service_date: lastService,
                    due_date: dueDate,
                });
            }
        }

        // most late first
        return result.sort((a, b) => a.due_date.localeCompare(b.due_date));
    }

    //DOCUMENTS EXPIRING SOON 
    static async getDocumentAlerts(days: number): Promise<DocumentAlert[]> {
        const today = todayInBeirut();
        const until = addDays(today, days);

        const alerts: DocumentAlert[] = [];
        const vehicles = await MaintenanceRepository.getExpiringVehicles(until);
        for (const vehicle of vehicles) {
            const insurance = toDateString(vehicle.insurance_expiry);
            if (insurance && insurance <= until) {
                alerts.push({
                    kind: "insurance",
                    vehicle_id: vehicle.id,
                    driver_id: null,
                    label: `${vehicle.plate} - insurance`,
                    expiry_date: insurance,
                    days_left: daysBetween(today, insurance),
                });
            }
            const registration = toDateString(vehicle.registration_expiry);
            if (registration && registration <= until) {
                alerts.push({
                    kind: "registration",
                    vehicle_id: vehicle.id,
                    driver_id: null,
                    label: `${vehicle.plate} - registration`,
                    expiry_date: registration,
                    days_left: daysBetween(today, registration),
                });
            }
        }

        // driver licenses
        const drivers = await MaintenanceRepository.getExpiringLicenses(until);
        for (const driver of drivers) {
            const expiry = toDateString(driver.license_expiry)!;
            alerts.push({
                kind: "driver_license",
                vehicle_id: null,
                driver_id: driver.id,
                label: `${driver.name} - driver license`,
                expiry_date: expiry,
                days_left: daysBetween(today, expiry),
            });
        }

        return alerts.sort((a, b) => a.expiry_date.localeCompare(b.expiry_date));
    }

    // vehicle must exist
    private static async checkVehicleExists(vehicleId: number): Promise<void> {
        const vehicle = await VehicleRepository.getVehicleById(vehicleId);
        if (!vehicle) {
            throw new Error("vehicle is not found");
        }
    }
}