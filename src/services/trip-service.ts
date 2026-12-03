import { TripRepository } from "@/repository/trip-repository";
import { ClientRepository } from "@/repository/client-repository";
import { ReceiverRepository } from "@/repository/receiver-repository";
import { VehicleRepository } from "@/repository/vehicle-repository";
import { DriverRepository } from "@/repository/driver-repository";
import { todayInBeirut } from "@/lib/dates";
import {
    Trip,
    TripUpdate,
    TripAssign,
    TripStatusRequest,
    TripFilters,
    TripStatus,
    Odometer,
    SavedTrip,
    DriverTrip,
    TripStatusChange,
    BusyPeriod,
} from "@/types/trip";

// the fields every trip must respect, on create and on edit
type TripRulesData = {
    client_id : number,
    agent_id : number | null,
    receiver_id : number | null,
    expected_start_date : string,
    expected_delivery_date : string,
    agreed_price : string
};

// assigned = expected dates, in_transit = from actual start with no end
function getBusyPeriod(trip: SavedTrip): BusyPeriod {
    if (trip.status === "in_transit") {
        return { start: trip.actual_start_date!, end: null };
    }
    return { start: trip.expected_start_date, end: trip.expected_delivery_date };
}

export class TripService {
    /////////CREATE A TRIP ; saved as planned
    static async createTrip(data: Trip, userId: number): Promise<SavedTrip> {
        await this.checkTripRules({
            client_id: data.client_id,
            agent_id: data.agent_id ?? null,
            receiver_id: data.receiver_id ?? null,
            expected_start_date: data.expected_start_date,
            expected_delivery_date: data.expected_delivery_date,
            agreed_price: data.agreed_price,
        });

        return await TripRepository.createTrip(data, userId);
    }

    /////////LIST AND FILTER TRIPS 
    static async getTrips(filters: TripFilters) {
        const { total, trips } = await TripRepository.getTrips(filters);
        return {
            page: filters.page,
            page_size: filters.page_size,
            total: total,
            data: trips,
        };
    }

    /////////EXPORT THE FILTERED TRIPS TO CSV 
    static async exportTripsCsv(filters: TripFilters): Promise<string> {
        const trips = await TripRepository.getTripsForExport(filters);

        const header = [
            "id", "client_id", "status", "loading_place", "discharge_place", "cargo",
            "expected_start_date", "expected_delivery_date", "actual_start_date", "actual_delivery_date",
            "truck_id", "trailer_id", "driver_id", "agreed_price", "distance_km",
        ];

        // puts quotes around a value and doubles the quotes inside it
        const cell = (value: any) => `"${String(value ?? "").replace(/"/g, '""')}"`;

        const rows = trips.map((trip) =>
            [
                trip.id, trip.client_id, trip.status, trip.loading_place, trip.discharge_place, trip.cargo,
                trip.expected_start_date, trip.expected_delivery_date, trip.actual_start_date, trip.actual_delivery_date,
                trip.truck_id, trip.trailer_id, trip.driver_id, trip.agreed_price, trip.distance_km,
            ].map(cell).join(",")
        );

        return [header.join(","), ...rows].join("\n");
    }

    /////////GET ONE TRIP
    static async getTripById(id: number): Promise<SavedTrip> {
        const trip = await TripRepository.getTripById(id);
        if (!trip) {
            throw new Error("Not found");
        }
        return trip;
    }

    /////////EDIT A TRIP same checks as create, on the trip after the change
    static async updateTrip(id: number, data: TripUpdate, userId: number): Promise<SavedTrip> {
        const trip = await this.getTripById(id);

        if (trip.is_invoiced) {
            throw new Error("Already invoiced");
        }

        // the trip as it will be after the change
        const after: SavedTrip = { ...trip, ...data } as SavedTrip;

        await this.checkTripRules({
            client_id: after.client_id,
            agent_id: after.agent_id ?? null,
            receiver_id: after.receiver_id ?? null,
            expected_start_date: after.expected_start_date,
            expected_delivery_date: after.expected_delivery_date,
            agreed_price: after.agreed_price,
        });

        // new dates on a trip that already holds a truck, trailer and driver
        const datesChanged =
            after.expected_start_date !== trip.expected_start_date ||
            after.expected_delivery_date !== trip.expected_delivery_date;

        if (datesChanged && (trip.status === "assigned" || trip.status === "in_transit")) {
            await this.checkLicense(after.driver_id!, after.expected_delivery_date);
            await this.checkOverlap(after);
        }

        return await TripRepository.updateTrip(id, data, userId, trip.agreed_price);
    }

    /////////ASSIGN OR REASSIGN TRUCK, TRAILER AND DRIVER 
    static async assignTrip(id: number, data: TripAssign, userId: number): Promise<SavedTrip> {
        const trip = await this.getTripById(id);

        // only planned or assigned trips (so a broken truck can be replaced)
        if (trip.status !== "planned" && trip.status !== "assigned") {
            throw new Error("invalid status changed");
        }

        await this.checkVehicle(data.truck_id, "truck");
        await this.checkVehicle(data.trailer_id, "trailer");
        await this.checkLicense(data.driver_id, trip.expected_delivery_date);

        await this.checkOverlap({
            ...trip,
            truck_id: data.truck_id,
            trailer_id: data.trailer_id,
            driver_id: data.driver_id,
            status: "assigned",
        });

        return await TripRepository.assignTrip(trip, data, userId);
    }

    /////////CHANGE TRIP STATUS 
    static async changeStatus(id: number, data: TripStatusRequest, userId: number): Promise<SavedTrip> {
        const trip = await this.getTripById(id);
        const today = todayInBeirut();

        // assigned -> in_transit : the trip starts today
        if (data.to_status === "in_transit" && trip.status === "assigned") {
            return await TripRepository.changeStatus(id, trip.status, "in_transit", { actual_start_date: today }, userId);
        }

        // in_transit -> delivered : the trip ends today
        if (data.to_status === "delivered" && trip.status === "in_transit") {
            return await TripRepository.changeStatus(id, trip.status, "delivered", { actual_delivery_date: today }, userId);
        }

        // planned or assigned -> cancelled : we need a reason
        if (data.to_status === "cancelled" && (trip.status === "planned" || trip.status === "assigned")) {
            if (!data.cancel_reason) {
                throw new Error("cancel reson required");
            }
            return await TripRepository.changeStatus(id, trip.status, "cancelled", { cancel_reason: data.cancel_reason }, userId);
        }

        throw new Error("invalid status change");
    }

    /////////STATUS HISTORY OF A TRIP 
    static async getStatusChanges(id: number): Promise<TripStatusChange[]> {
        await this.getTripById(id);
        return await TripRepository.getStatusChanges(id);
    }

    /////////RECORD ODOMETER READINGS
    static async updateOdometer(id: number, data: Odometer): Promise<SavedTrip> {
        const trip = await this.getTripById(id);
        this.checkOdometer(trip, data);
        return await TripRepository.updateOdometer(id, data);
    }

    /////////THE LOGGED-IN DRIVER'S TRIPS  
    static async getMyTrips(userId: number, status?: TripStatus): Promise<DriverTrip[]> {
        const driverId = await this.getDriverIdOfUser(userId);
        return await TripRepository.getDriverTrips(driverId, status);
    }

    /////////ONE OF THE LOGGED-IN DRIVER'S TRIPS (another driver's trip = 404)
    static async getMyTrip(userId: number, tripId: number): Promise<DriverTrip> {
        const driverId = await this.getDriverIdOfUser(userId);

        const trip = await TripRepository.getDriverTripById(driverId, tripId);
        if (!trip) {
            throw new Error("not found");
        }
        return trip;
    }

    /////////DRIVER RECORDS ODOMETER ON HIS OWN TRIP  
    static async updateMyOdometer(userId: number, tripId: number, data: Odometer): Promise<DriverTrip> {
        const driverId = await this.getDriverIdOfUser(userId);

        const trip = await this.getTripById(tripId);
        if (trip.driver_id !== driverId) {
            throw new Error("not found");
        }

        this.checkOdometer(trip, data);
        await TripRepository.updateOdometer(tripId, data);

        return await this.getMyTrip(userId, tripId);
    }

    //  CHECKS  

    /////////CHECKS FOR CREATE AND EDIT
    private static async checkTripRules(data: TripRulesData): Promise<void> {
        if (data.expected_delivery_date < data.expected_start_date) {
            throw new Error("delivery is before the start");
        }

        if (Number(data.agreed_price) <= 0) {
            throw new Error("Error in the price");
        }

        const client = await ClientRepository.getClientById(data.client_id);
        if (!client) {
            throw new Error(`The client with id : ${data.client_id} is not found`);
        }
        if (client.is_archived) {
            throw new Error("This client is archived");
        }

        // the agent must work for this client
        if (data.agent_id) {
            const agent = await TripRepository.getAgentById(data.agent_id);
            if (!agent || agent.client_id !== data.client_id) {
                throw new Error("This agent is not for this client");
            }
        }

        if (data.receiver_id) {
            const receiver = await ReceiverRepository.getReceiverById(data.receiver_id);
            if (!receiver) {
                throw new Error("The receiver is not found");
            }
        }
    }

    /////////THE VEHICLE MUST EXIST, BE THE RIGHT TYPE AND BE ACTIVE 
    private static async checkVehicle(vehicleId: number, type: "truck" | "trailer"): Promise<void> {
        const vehicle = await VehicleRepository.getVehicleById(vehicleId);
        if (!vehicle) {
            throw new Error("This vehicle is not found");
        }
        if (vehicle.type !== type) {
            throw new Error("Wrong vehicle type");
        }
        if (vehicle.status !== "active") {
            throw new Error("vehicle not activve");
        }
    }

    /////////THE DRIVER'S LICENSE MUST BE VALID UNTIL THE END OF THE TRIP
    private static async checkLicense(driverId: number, untilDate: string): Promise<void> {
        const driver = await DriverRepository.getDriverById(driverId);
        if (!driver) {
            throw new Error("This driver is not found");
        }
        if (driver.license_expiry < untilDate) {
            throw new Error("license expired");
        }
    }

    /////////NO OTHER TRIP CAN USE THE SAME TRUCK, TRAILER OR DRIVER ON THE SAME DAYS
    private static async checkOverlap(trip: SavedTrip): Promise<void> {
        const period = getBusyPeriod(trip);

        const conflict = await TripRepository.findOverlappingTrip(
            trip.id,
            trip.truck_id,
            trip.trailer_id,
            trip.driver_id,
            period.start,
            period.end
        );

        if (conflict) {
            throw new Error("trip overlap");
        }
    }

    /////////END ODOMETER CAN'T BE LOWER THAN START
    private static checkOdometer(trip: SavedTrip, data: Odometer): void {
        if (data.start_odometer === undefined && data.end_odometer === undefined) {
            throw new Error("validation error");
        }

        const start = data.start_odometer ?? trip.start_odometer;
        const end = data.end_odometer ?? trip.end_odometer;

        if (start !== null && end !== null && end < start) {
            throw new Error("odometer end before the start");
        }
    }

    /////////FIND THE DRIVER LINKED TO THE LOGGED-IN USER
    private static async getDriverIdOfUser(userId: number): Promise<number> {
        const driver = await DriverRepository.getDriverByUserId(userId);
        if (!driver) {
            throw new Error("Driver not linked");
        }
        return driver.id;
    }
}