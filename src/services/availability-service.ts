import { AvailabilityRepository } from "@/repository/availability-repository";
import { VehicleRepository } from "@/repository/vehicle-repository";
import { Availability } from "@/types/availability";
import { DriverRepository } from "@/repository/driver-repository";

export class AvailabilityService {
    // free trucks , trailers, drivers in day
    static async getAvailability(date: string): Promise<Availability> {
        const busy = await AvailabilityRepository.getBusyResources(date);

        // only active vehicles can be free
        const trucks = await VehicleRepository.getVehicles("truck", "active");
        const trailers = await VehicleRepository.getVehicles("trailer", "active");

        // only drivers whose license is still valid that day
        const drivers = await DriverRepository.getDriversWithValidLicense(date);

        return {
            date: date,
            trucks: trucks.filter((truck) => !busy.truckIds.includes(truck.id)),
            trailers: trailers.filter((trailer) => !busy.trailerIds.includes(trailer.id)),
            drivers: drivers.filter((driver) => !busy.driverIds.includes(driver.id)),
        };
    }
}