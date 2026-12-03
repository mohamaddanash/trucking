import { prisma } from "@/lib/db";
import { Vehicle, VehicleUpdate, VehicleType, VehicleStatus, SavedVehicle } from "@/types/vehicles";

// hone format lal date
function toDate(value?: string | null): Date | null {
    if (!value) return null;
    return new Date(value);
}

function toDateString(value: Date | null): string | null {
    if (!value) return null;
    return value.toISOString().slice(0, 10);
}

// transform db row la what API send back
function formatVehicle(vehicle: any, currentOdometer: number | null): SavedVehicle {
    return {
        id: vehicle.id,
        plate: vehicle.plate,
        type: vehicle.type,
        capacity_tons: Number(vehicle.capacity_tons).toFixed(2),
        year: vehicle.year,
        status: vehicle.status,
        insurance_expiry: toDateString(vehicle.insurance_expiry),
        registration_expiry: toDateString(vehicle.registration_expiry),
        service_interval_months: vehicle.service_interval_months,
        current_odometer: currentOdometer,
        created_at: vehicle.created_at,
    };
}

export class VehicleRepository {
    //HERE WE CREATE THE vehicle
    static async createVehicle(data: Vehicle): Promise<SavedVehicle> {
        const vehicle = await prisma.vehicles.create({
            data: {
                plate: data.plate,
                type: data.type,
                capacity_tons: data.capacity_tons,
                year: data.year,
                status: data.status,
                insurance_expiry: toDate(data.insurance_expiry),
                registration_expiry: toDate(data.registration_expiry),
                service_interval_months: data.service_interval_months,
                created_at: new Date(),
            },
        });
        return formatVehicle(vehicle, null);
    }

    // HERE WE GET THE VEHICLES (filter by type and status)
    static async getVehicles(type?: VehicleType, status?: VehicleStatus): Promise<SavedVehicle[]> {
        const vehicles = await prisma.vehicles.findMany({
            where: {
                ...(type && { type: type }),
                ...(status && { status: status }),
            },
            orderBy: { plate: "asc" },
        });

        const result: SavedVehicle[] = [];
        for (const vehicle of vehicles) {
            const odometer = await this.getCurrentOdometer(vehicle.id);
            result.push(formatVehicle(vehicle, odometer));
        }
        return result;
    }

    // HERE WE GET ONE VEHICLE
    static async getVehicleById(id: number): Promise<SavedVehicle | null> {
        const vehicle = await prisma.vehicles.findUnique({
            where: { id },
        });
        if (!vehicle) {
            throw new Error(`Vehicle with id ${id} not found`);
        }

        const odometer = await this.getCurrentOdometer(id);
        return formatVehicle(vehicle, odometer);
    }

    /////////HERE WE FIND A VEHICLE BY PLATE
    static async getVehicleByPlate(plate: string) {
        return await prisma.vehicles.findUnique({
            where: { plate },
        });
    }

    /////////HERE WE UPDATE THE VEHICLE
    static async updateVehicle(id: number, data: VehicleUpdate): Promise<SavedVehicle> {
        const updateData: any = { ...data };

        const vehicle = await prisma.vehicles.update({
            where: { id },
            data: updateData,
        });

        const odometer = await this.getCurrentOdometer(id);
        return formatVehicle(vehicle, odometer);
    }

    /////////HERE WE CHECK IF THE VEHICLE IS USED ON A TRIP (as truck or trailer)
    static async isUsedOnTrips(id: number): Promise<boolean> {
        const count = await prisma.trips.count({
            where: {
                status: { not: "cancelled" },
                OR: [{ truck_id: id }, { trailer_id: id }],
            },
        });
        return count > 0;
    }

    /////////HERE WE CALCULATE THE CURRENT ODOMETER
    // highest reading from its trips and its maintenance entries
    static async getCurrentOdometer(id: number): Promise<number | null> {
        const trips = await prisma.trips.aggregate({
            where: { truck_id: id },
            _max: { start_odometer: true, end_odometer: true },
        });

        const maintenance = await prisma.maintenance_entries.aggregate({
            where: { vehicle_id: id },
            _max: { odometer: true },
        });

        const readings = [
            trips._max.start_odometer,
            trips._max.end_odometer,
            maintenance._max.odometer,
        ].filter((value): value is number => value !== null);

        if (readings.length === 0) return null;
        return Math.max(...readings);
    }
}