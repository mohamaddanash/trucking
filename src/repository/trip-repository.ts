import { prisma } from "@/lib/db";
import { toDate, toDateString } from "@/lib/dates";
import {
    Trip,
    TripUpdate,
    TripAssign,
    TripFilters,
    TripStatus,
    Odometer,
    SavedTrip,
    DriverTrip,
    TripStatusChange,
} from "@/types/trip";

// we always load the invoice lines to know if the trip is invoiced
const tripInclude = {
    invoice_lines: {
        select: { invoice: { select: { voided_at: true } } },
    },
};

// fields we accept in ?sort=
const sortableFields = ["id", "expected_start_date", "expected_delivery_date", "agreed_price", "status", "created_at"];

// turns the database row into what the API sends back
function formatTrip(trip: any): SavedTrip {
    const isInvoiced = (trip.invoice_lines ?? []).some((line: any) => line.invoices?.voided_at === null);

    const distance =
        trip.start_odometer !== null && trip.end_odometer !== null
            ? trip.end_odometer - trip.start_odometer
            : null;

    return {
        id: trip.id,
        client_id: trip.client_id,
        agent_id: trip.agent_id,
        receiver_id: trip.receiver_id,
        truck_id: trip.truck_id,
        trailer_id: trip.trailer_id,
        driver_id: trip.driver_id,
        loading_place: trip.loading_place,
        discharge_place: trip.discharge_place,
        cargo: trip.cargo,
        expected_start_date: toDateString(trip.expected_start_date)!,
        actual_start_date: toDateString(trip.actual_start_date),
        expected_delivery_date: toDateString(trip.expected_delivery_date)!,
        actual_delivery_date: toDateString(trip.actual_delivery_date),
        agreed_price: Number(trip.agreed_price).toFixed(2),
        status: trip.status,
        start_odometer: trip.start_odometer,
        end_odometer: trip.end_odometer,
        distance_km: distance,
        cancel_reason: trip.cancel_reason,
        is_invoiced: isInvoiced,
        created_by: trip.created_by,
        created_at: trip.created_at,
    };
}

// builds the where for the list and the export
function buildWhere(filters: TripFilters) {
    return {
        ...(filters.client_id && { client_id: filters.client_id }),
        ...(filters.receiver_id && { receiver_id: filters.receiver_id }),
        ...(filters.truck_id && { truck_id: filters.truck_id }),
        ...(filters.driver_id && { driver_id: filters.driver_id }),
        ...(filters.status && { status: filters.status }),
        ...((filters.from || filters.to) && {
            expected_start_date: {
                ...(filters.from && { gte: toDate(filters.from)! }),
                ...(filters.to && { lte: toDate(filters.to)! }),
            },
        }),
    };
}

// "-expected_start_date" -> { expected_start_date: "desc" }
function buildOrderBy(sort?: string) {
    if (!sort) return { expected_start_date: "desc" as const };

    const desc = sort.startsWith("-");
    const field = desc ? sort.slice(1) : sort;

    if (!sortableFields.includes(field)) return { expected_start_date: "desc" as const };
    return { [field]: desc ? "desc" : "asc" };
}

export class TripRepository {
    /////////HERE WE CREATE THE TRIP (status planned + first history line)
    static async createTrip(data: Trip, userId: number): Promise<SavedTrip> {
        return await prisma.$transaction(async (tx) => {
            const trip = await tx.trips.create({
                data: {
                    client_id: data.client_id,
                    agent_id: data.agent_id ?? null,
                    receiver_id: data.receiver_id ?? null,
                    loading_place: data.loading_place,
                    discharge_place: data.discharge_place,
                    cargo: data.cargo,
                    expected_start_date: toDate(data.expected_start_date)!,
                    expected_delivery_date: toDate(data.expected_delivery_date)!,
                    agreed_price: data.agreed_price,
                    status: "planned",
                    created_by: userId,
                    created_at: new Date(),
                },
                include: tripInclude,
            });

            await tx.trip_status_changes.create({
                data: {
                    trip_id: trip.id,
                    from_status: null,
                    to_status: "planned",
                    changed_by: userId,
                    changed_at: new Date(),
                },
            });

            return formatTrip(trip);
        });
    }

    /////////HERE WE GET THE TRIPS (filters, sort, pages)
    static async getTrips(filters: TripFilters) {
        const where = buildWhere(filters);

        const total = await prisma.trips.count({ where });

        const trips = await prisma.trips.findMany({
            where,
            include: tripInclude,
            orderBy: buildOrderBy(filters.sort),
            skip: (filters.page - 1) * filters.page_size,
            take: filters.page_size,
        });

        return { total, trips: trips.map(formatTrip) };
    }

    /////////HERE WE GET ALL THE FILTERED TRIPS (no pages, for the CSV)
    static async getTripsForExport(filters: TripFilters): Promise<SavedTrip[]> {
        const trips = await prisma.trips.findMany({
            where: buildWhere(filters),
            include: tripInclude,
            orderBy: buildOrderBy(filters.sort),
        });
        return trips.map(formatTrip);
    }

    /////////HERE WE GET ONE TRIP
    static async getTripById(id: number): Promise<SavedTrip | null> {
        const trip = await prisma.trips.findUnique({
            where: { id },
            include: tripInclude,
        });
        return trip ? formatTrip(trip) : null;
    }

    /////////HERE WE GET AN AGENT (to check it belongs to the client)
    static async getAgentById(id: number) {
        return await prisma.client_agents.findUnique({
            where: { id },
        });
    }

    /////////HERE WE UPDATE THE TRIP (+ audit log if the price changed)
    static async updateTrip(id: number, data: TripUpdate, userId: number, oldPrice: string): Promise<SavedTrip> {
        return await prisma.$transaction(async (tx) => {
            const updateData: any = { ...data };

            if (data.expected_start_date) {
                updateData.expected_start_date = toDate(data.expected_start_date);
            }
            if (data.expected_delivery_date) {
                updateData.expected_delivery_date = toDate(data.expected_delivery_date);
            }

            const trip = await tx.trips.update({
                where: { id },
                data: updateData,
                include: tripInclude,
            });

            // every price change goes to the audit log (FR27)
            if (data.agreed_price && Number(data.agreed_price) !== Number(oldPrice)) {
                await tx.audit_logs.create({
                    data: {
                        user_id: userId,
                        entity_type: "trip",
                        entity_id: id,
                        action: "edit",
                        old_value: { agreed_price: oldPrice },
                        new_value: { agreed_price: data.agreed_price },
                        created_at: new Date(),
                    },
                });
            }

            return formatTrip(trip);
        });
    }

    /////////HERE WE ASSIGN TRUCK, TRAILER AND DRIVER (+ history + audit log)
    static async assignTrip(oldTrip: SavedTrip, data: TripAssign, userId: number): Promise<SavedTrip> {
        return await prisma.$transaction(async (tx) => {
            const trip = await tx.trips.update({
                where: { id: oldTrip.id },
                data: {
                    truck_id: data.truck_id,
                    trailer_id: data.trailer_id,
                    driver_id: data.driver_id,
                    status: "assigned",
                },
                include: tripInclude,
            });

            // planned -> assigned goes in the history (a reassign stays assigned)
            if (oldTrip.status === "planned") {
                await tx.trip_status_changes.create({
                    data: {
                        trip_id: oldTrip.id,
                        from_status: "planned",
                        to_status: "assigned",
                        changed_by: userId,
                        changed_at: new Date(),
                    },
                });
            }

            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    entity_type: "trip",
                    entity_id: oldTrip.id,
                    action: "assign",
                    old_value: {
                        truck_id: oldTrip.truck_id,
                        trailer_id: oldTrip.trailer_id,
                        driver_id: oldTrip.driver_id,
                    },
                    new_value: {
                        truck_id: data.truck_id,
                        trailer_id: data.trailer_id,
                        driver_id: data.driver_id,
                    },
                    created_at: new Date(),
                },
            });

            return formatTrip(trip);
        });
    }

    /////////HERE WE CHANGE THE STATUS (+ history line)
    static async changeStatus(
        id: number,
        fromStatus: TripStatus,
        toStatus: TripStatus,
        extra: { actual_start_date?: string; actual_delivery_date?: string; cancel_reason?: string },
        userId: number
    ): Promise<SavedTrip> {
        return await prisma.$transaction(async (tx) => {
            const trip = await tx.trips.update({
                where: { id },
                data: {
                    status: toStatus,
                    ...(extra.actual_start_date && { actual_start_date: toDate(extra.actual_start_date) }),
                    ...(extra.actual_delivery_date && { actual_delivery_date: toDate(extra.actual_delivery_date) }),
                    ...(extra.cancel_reason && { cancel_reason: extra.cancel_reason }),
                },
                include: tripInclude,
            });

            await tx.trip_status_changes.create({
                data: {
                    trip_id: id,
                    from_status: fromStatus,
                    to_status: toStatus,
                    changed_by: userId,
                    changed_at: new Date(),
                },
            });

            return formatTrip(trip);
        });
    }

    /////////HERE WE GET THE STATUS HISTORY (oldest first)
    static async getStatusChanges(tripId: number): Promise<TripStatusChange[]> {
        const changes = await prisma.trip_status_changes.findMany({
            where: { trip_id: tripId },
            orderBy: { changed_at: "asc" },
        });
        return changes as TripStatusChange[];
    }

    /////////HERE WE SAVE THE ODOMETER READINGS
    static async updateOdometer(id: number, data: Odometer): Promise<SavedTrip> {
        const trip = await prisma.trips.update({
            where: { id },
            data: data,
            include: tripInclude,
        });
        return formatTrip(trip);
    }

    /////////HERE WE LOOK FOR ANOTHER TRIP THAT USES THE SAME TRUCK, TRAILER OR DRIVER ON THE SAME DAYS
    // busy rule: assigned = expected dates, in_transit = from actual start with no end, delivered = actual dates
    static async findOverlappingTrip(
        tripId: number,
        truckId: number | null,
        trailerId: number | null,
        driverId: number | null,
        start: string,
        end: string | null
    ) {
        const resources: any[] = [];
        if (truckId) resources.push({ truck_id: truckId });
        if (trailerId) resources.push({ trailer_id: trailerId });
        if (driverId) resources.push({ driver_id: driverId });

        if (resources.length === 0) return null;

        const s = toDate(start)!;
        const e = toDate(end);

        // if our trip has no end, anything that ends after our start is a conflict
        const dateRules = e
            ? [
                  { status: "assigned", expected_start_date: { lte: e }, expected_delivery_date: { gte: s } },
                  { status: "in_transit", actual_start_date: { lte: e } },
                  { status: "delivered", actual_start_date: { lte: e }, actual_delivery_date: { gte: s } },
              ]
            : [
                  { status: "assigned", expected_delivery_date: { gte: s } },
                  { status: "in_transit" },
                  { status: "delivered", actual_delivery_date: { gte: s } },
              ];

        return await prisma.trips.findFirst({
            where: {
                id: { not: tripId },
                AND: [{ OR: resources }, { OR: dateRules }],
            },
            select: { id: true },
        });
    }

    /////////HERE WE GET THE TRIPS OF ONE DRIVER
    static async getDriverTrips(driverId: number, status?: TripStatus): Promise<DriverTrip[]> {
        const trips = await prisma.trips.findMany({
            where: {
                driver_id: driverId,
                ...(status && { status: status }),
            },
            orderBy: { expected_start_date: "desc" },
        });

        const result: DriverTrip[] = [];
        for (const trip of trips) {
            result.push(await this.toDriverTrip(trip));
        }
        return result;
    }

    /////////HERE WE GET ONE TRIP OF A DRIVER (null if it's not his)
    static async getDriverTripById(driverId: number, tripId: number): Promise<DriverTrip | null> {
        const trip = await prisma.trips.findFirst({
            where: { id: tripId, driver_id: driverId },
        });
        return trip ? await this.toDriverTrip(trip) : null;
    }

    /////////HERE WE BUILD THE DRIVER VERSION OF A TRIP (names and plates, no price)
    private static async toDriverTrip(trip: any): Promise<DriverTrip> {
        const client = await prisma.clients.findUnique({
            where: { id: trip.client_id },
            select: { name: true },
        });
        const agent = trip.agent_id
            ? await prisma.client_agents.findUnique({ where: { id: trip.agent_id }, select: { name: true, phone: true } })
            : null;
        const receiver = trip.receiver_id
            ? await prisma.receivers.findUnique({ where: { id: trip.receiver_id }, select: { name: true, phone: true } })
            : null;
        const truck = trip.truck_id
            ? await prisma.vehicles.findUnique({ where: { id: trip.truck_id }, select: { plate: true } })
            : null;
        const trailer = trip.trailer_id
            ? await prisma.vehicles.findUnique({ where: { id: trip.trailer_id }, select: { plate: true } })
            : null;

        const distance =
            trip.start_odometer !== null && trip.end_odometer !== null
                ? trip.end_odometer - trip.start_odometer
                : null;

        return {
            id: trip.id,
            client_name: client?.name ?? "",
            agent_name: agent?.name ?? null,
            agent_phone: agent?.phone ?? null,
            receiver_name: receiver?.name ?? null,
            receiver_phone: receiver?.phone ?? null,
            loading_place: trip.loading_place,
            discharge_place: trip.discharge_place,
            cargo: trip.cargo,
            expected_start_date: toDateString(trip.expected_start_date)!,
            expected_delivery_date: toDateString(trip.expected_delivery_date)!,
            truck_plate: truck?.plate ?? null,
            trailer_plate: trailer?.plate ?? null,
            status: trip.status,
            start_odometer: trip.start_odometer,
            end_odometer: trip.end_odometer,
            distance_km: distance,
        };
    }
}