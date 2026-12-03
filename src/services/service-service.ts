import { ServiceRepository } from "@/repository/service-repository";
import { ClientRepository } from "@/repository/client-repository";
import { VehicleRepository } from "@/repository/vehicle-repository";
import { Role } from "@/types/user";
import {
    Service,
    ServiceUpdate,
    ServiceStatusRequest,
    ServiceFilters,
    ServiceType,
    SavedService,
    FacilitatorService,
} from "@/types/service";

// the fields every service must respect, on create and on edit
type ServiceRulesData = {
    id : number | null,
    client_id : number,
    trip_id : number | null,
    service_type : ServiceType,
    container_id : number | null,
    vehicle_id : number | null,
    partner_id : number | null,
    start_date : string,
    end_date : string,
    cost : string,
    selling_price : string
};

const commissionTypes: ServiceType[] = ["clearance_commission", "shipping_commission"];

export class ServiceService {
    // create a service ; saved as planned
    static async createService(data: Service, userId: number): Promise<SavedService> {
        await this.checkServiceRules({
            id: null,
            client_id: data.client_id,
            trip_id: data.trip_id ?? null,
            service_type: data.service_type,
            container_id: data.container_id ?? null,
            vehicle_id: data.vehicle_id ?? null,
            partner_id: data.partner_id ?? null,
            start_date: data.start_date,
            end_date: data.end_date,
            cost: data.cost,
            selling_price: data.selling_price,
        });

        return await ServiceRepository.createService(data, userId);
    }

    // list of the services
    static async getServices(filters: ServiceFilters) {
        const { total, services } = await ServiceRepository.getServices(filters);
        return {
            page: filters.page,
            page_size: filters.page_size,
            total: total,
            data: services,
        };
    }

    // get only one service
    static async getServiceById(id: number): Promise<SavedService> {
        const service = await ServiceRepository.getServiceById(id);
        if (!service) {
            throw new Error("This service is not found");
        }
        return service;
    }

    // edit a service - same checks as create, on the service after the change
    static async updateService(id: number, data: ServiceUpdate, userId: number): Promise<SavedService> {
        const service = await this.getServiceById(id);

        if (service.is_invoiced) {
            throw new Error("This service is already invoiced");
        }

        // the service as it will be after the change
        const after = { ...service, ...data };

        await this.checkServiceRules({
            id: id,
            client_id: after.client_id,
            trip_id: after.trip_id ?? null,
            service_type: after.service_type,
            container_id: after.container_id ?? null,
            vehicle_id: after.vehicle_id ?? null,
            partner_id: after.partner_id ?? null,
            start_date: after.start_date,
            end_date: after.end_date,
            cost: after.cost,
            selling_price: after.selling_price,
        });

        return await ServiceRepository.updateService(id, data, userId, service);
    }

    // mark service done or cancelled
    static async changeStatus(id: number, data: ServiceStatusRequest, role: Role): Promise<SavedService | FacilitatorService> {
        const service = await this.getServiceById(id);

        // the facilitator can only mark done
        if (role === "facilitator" && data.to_status !== "done") {
            throw new Error("Forbidden");
        }

        // only planned -> done and planned -> cancelled
        if (service.status !== "planned") {
            throw new Error("invalid status change");
        }

        const updated = await ServiceRepository.changeStatus(id, data.to_status);

        // the facilitator never sees cost or price
        if (role === "facilitator") {
            return (await ServiceRepository.getFacilitatorServiceById(id))!;
        }
        return updated;
    }

    // planned servies for facilitator
    static async getMyServices(date?: string): Promise<FacilitatorService[]> {
        return await ServiceRepository.getFacilitatorServices(date);
    }

    // Do the checks

    // checks for create and edit
    private static async checkServiceRules(data: ServiceRulesData): Promise<void> {
        if (data.end_date < data.start_date) {
            throw new Error("end before start");
        }

        if (Number(data.cost) < 0 || Number(data.selling_price) <= 0) {
            throw new Error("invalid price");
        }

        // a container service needs a container
        if (data.service_type === "container" && !data.container_id) {
            throw new Error("containe required");
        }

        // a commission needs the partner who pays it
        if (commissionTypes.includes(data.service_type) && !data.partner_id) {
            throw new Error("partner required");
        }

        const client = await ClientRepository.getClientById(data.client_id);
        if (!client) {
            throw new Error("client is nout fouund");
        }
        if (client.is_archived) {
            throw new Error("client is archived");
        }

        // the trip must belong to the same client
        if (data.trip_id) {
            const trip = await ServiceRepository.getTrip(data.trip_id);
            if (!trip) {
                throw new Error("trip is not found");
            }
            if (trip.client_id !== data.client_id) {
                throw new Error("tripe not of client");
            }
        }

        if (data.container_id) {
            const container = await ServiceRepository.getContainer(data.container_id);
            if (!container) {
                throw new Error("container not found");
            }
            if (container.status === "sold" || container.status === "damaged") {
                throw new Error("container not available");
            }
        }

        // only our own forklift or crane, and it must be active
        if (data.vehicle_id) {
            const vehicle = await VehicleRepository.getVehicleById(data.vehicle_id);
            if (!vehicle) {
                throw new Error("vehicle not found");
            }
            if (vehicle.type !== "forklift" && vehicle.type !== "crane") {
                throw new Error("wrong vehicle type");
            }
            if (vehicle.status !== "active") {
                throw new Error("vehicle not archived");
            }
        }

        if (data.partner_id) {
            const partner = await ServiceRepository.getPartner(data.partner_id);
            if (!partner) {
                throw new Error("partner is not found");
            }
        }

        // the container or vehicle can't be on another service on the same days
        const conflict = await ServiceRepository.findOverlappingService(
            data.id,
            data.container_id,
            data.vehicle_id,
            data.start_date,
            data.end_date
        );
        if (conflict) {
            throw new Error("ressource is busy");
        }
    }
}