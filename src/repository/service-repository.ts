import { prisma } from "@/lib/db";
import { toDate, toDateString } from "@/lib/dates";
import {
    Service,
    ServiceUpdate,
    ServiceFilters,
    ServiceStatus,
    SavedService,
    FacilitatorService,
} from "@/types/service";

// we always load the invoice lines to know if the service is invoiced
const serviceInclude = {
    invoice_lines: {
        select: { invoice: { select: { voided_at: true } } },
    },
};

// turns the database row into what the API sends back
function formatService(service: any): SavedService {
    const isInvoiced = (service.invoice_lines ?? []).some((line: any) => line.invoices?.voided_at === null);

    const cost = Number(service.cost);
    const sellingPrice = Number(service.selling_price);

    return {
        id: service.id,
        client_id: service.client_id,
        trip_id: service.trip_id,
        service_type: service.service_type,
        container_id: service.container_id,
        vehicle_id: service.vehicle_id,
        partner_id: service.partner_id,
        start_date: toDateString(service.start_date)!,
        end_date: toDateString(service.end_date)!,
        description: service.description,
        cost: cost.toFixed(2),
        selling_price: sellingPrice.toFixed(2),
        profit: (sellingPrice - cost).toFixed(2),
        status: service.status,
        is_invoiced: isInvoiced,
        created_by: service.created_by,
        created_at: service.created_at,
    };
}

export class ServiceRepository {
    // create the service
    static async createService(data: Service, userId: number): Promise<SavedService> {
        const service = await prisma.services.create({
            data: {
                client_id: data.client_id,
                trip_id: data.trip_id ?? null,
                service_type: data.service_type,
                container_id: data.container_id ?? null,
                vehicle_id: data.vehicle_id ?? null,
                partner_id: data.partner_id ?? null,
                start_date: toDate(data.start_date)!,
                end_date: toDate(data.end_date)!,
                description: data.description ?? null,
                cost: data.cost,
                selling_price: data.selling_price,
                status: "planned",
                created_by: userId,
                created_at: new Date(),
            },
            include: serviceInclude,
        });
        return formatService(service);
    }

    // get the service ( filters + page )
    static async getServices(filters: ServiceFilters) {
        const where = {
            ...(filters.client_id && { client_id: filters.client_id }),
            ...(filters.trip_id && { trip_id: filters.trip_id }),
            ...(filters.service_type && { service_type: filters.service_type }),
            ...(filters.status && { status: filters.status }),
            ...(filters.to && { start_date: { lte: toDate(filters.to)! } }),
            ...(filters.from && { end_date: { gte: toDate(filters.from)! } }),
        };

        const total = await prisma.services.count({ where });

        const services = await prisma.services.findMany({
            where,
            include: serviceInclude,
            orderBy: { start_date: "desc" },
            skip: (filters.page - 1) * filters.page_size,
            take: filters.page_size,
        });

        return { total, services: services.map(formatService) };
    }

    // get only one service
    static async getServiceById(id: number): Promise<SavedService | null> {
        const service = await prisma.services.findUnique({
            where: { id },
            include: serviceInclude,
        });
        return service ? formatService(service) : null;
    }

    // update the service (+ audit log if cost or price changed)
    static async updateService(id: number, data: ServiceUpdate, userId: number, old: SavedService): Promise<SavedService> {
        return await prisma.$transaction(async (tx) => {
            const updateData: any = { ...data };

            if (data.start_date) updateData.start_date = toDate(data.start_date);
            if (data.end_date) updateData.end_date = toDate(data.end_date);

            const service = await tx.services.update({
                where: { id },
                data: updateData,
                include: serviceInclude,
            });

            const costChanged = data.cost !== undefined && Number(data.cost) !== Number(old.cost);
            const priceChanged = data.selling_price !== undefined && Number(data.selling_price) !== Number(old.selling_price);

            // money changes go to the audit log
            if (costChanged || priceChanged) {
                await tx.audit_logs.create({
                    data: {
                        user_id: userId,
                        entity_type: "service",
                        entity_id: id,
                        action: "edit",
                        old_value: { cost: old.cost, selling_price: old.selling_price },
                        new_value: {
                            cost: data.cost ?? old.cost,
                            selling_price: data.selling_price ?? old.selling_price,
                        },
                        created_at: new Date(),
                    },
                });
            }

            return formatService(service);
        });
    }

    // change the status
    static async changeStatus(id: number, status: ServiceStatus): Promise<SavedService> {
        const service = await prisma.services.update({
            where: { id },
            data: { status: status },
            include: serviceInclude,
        });
        return formatService(service);
    }

    /////////HERE WE LOOK FOR ANOTHER SERVICE THAT USES THE SAME CONTAINER OR VEHICLE ON THE SAME DAYS
    // planned and done services occupy their container or vehicle from start_date to end_date
    static async findOverlappingService(
        serviceId: number | null,
        containerId: number | null,
        vehicleId: number | null,
        start: string,
        end: string
    ) {
        const resources: any[] = [];
        if (containerId) resources.push({ container_id: containerId });
        if (vehicleId) resources.push({ vehicle_id: vehicleId });

        if (resources.length === 0) return null;

        return await prisma.services.findFirst({
            where: {
                ...(serviceId && { id: { not: serviceId } }),
                status: { in: ["planned", "done"] },
                start_date: { lte: toDate(end)! },
                end_date: { gte: toDate(start)! },
                OR: resources,
            },
            select: { id: true },
        });
    }

    /////////HERE WE GET THE THINGS WE NEED TO CHECK (simple lookups)
    static async getTrip(id: number) {
        return await prisma.trips.findUnique({
            where: { id },
            select: { id: true, client_id: true },
        });
    }

    static async getContainer(id: number) {
        return await prisma.containers.findUnique({
            where: { id },
            select: { id: true, status: true },
        });
    }

    static async getPartner(id: number) {
        return await prisma.partners.findUnique({
            where: { id },
            select: { id: true },
        });
    }

    /////////HERE WE GET THE PLANNED SERVICES FOR THE FACILITATOR (date inside start -> end)
    static async getFacilitatorServices(date?: string): Promise<FacilitatorService[]> {
        const services = await prisma.services.findMany({
            where: {
                status: "planned",
                ...(date && {
                    start_date: { lte: toDate(date)! },
                    end_date: { gte: toDate(date)! },
                }),
            },
            orderBy: { start_date: "asc" },
        });

        const result: FacilitatorService[] = [];
        for (const service of services) {
            result.push(await this.toFacilitatorService(service));
        }
        return result;
    }

    /////////HERE WE GET ONE SERVICE IN THE FACILITATOR VERSION
    static async getFacilitatorServiceById(id: number): Promise<FacilitatorService | null> {
        const service = await prisma.services.findUnique({
            where: { id },
        });
        return service ? await this.toFacilitatorService(service) : null;
    }

    /////////HERE WE BUILD THE FACILITATOR VERSION (names, plate, location, no money)
    private static async toFacilitatorService(service: any): Promise<FacilitatorService> {
        const client = await prisma.clients.findUnique({
            where: { id: service.client_id },
            select: { name: true, address: true },
        });
        const trip = service.trip_id
            ? await prisma.trips.findUnique({ where: { id: service.trip_id }, select: { loading_place: true } })
            : null;
        const vehicle = service.vehicle_id
            ? await prisma.vehicles.findUnique({ where: { id: service.vehicle_id }, select: { plate: true } })
            : null;
        const container = service.container_id
            ? await prisma.containers.findUnique({ where: { id: service.container_id }, select: { container_number: true } })
            : null;

        return {
            id: service.id,
            service_type: service.service_type,
            start_date: toDateString(service.start_date)!,
            end_date: toDateString(service.end_date)!,
            client_name: client?.name ?? "",
            // loading place of the trip, or the client address
            location: trip?.loading_place ?? client?.address ?? null,
            vehicle_plate: vehicle?.plate ?? null,
            container_number: container?.container_number ?? null,
            description: service.description,
            status: service.status,
        };
    }
}