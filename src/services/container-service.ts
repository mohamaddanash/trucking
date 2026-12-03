import { ContainerRepository } from "@/repository/container-repository";
import { Role } from "@/types/user";
import {
    Container,
    ContainerUpdate,
    ContainerFilters,
    SavedContainer,
    ContainerBasic,
} from "@/types/container";


// removes the purchase info for the facilitator
function toBasic(container: SavedContainer): ContainerBasic {
    return {
        id: container.id,
        container_number: container.container_number,
        size_ft: container.size_ft,
        type: container.type,
        cbm: container.cbm,
        status: container.status,
        location: container.location,
    };
}

export class ContainerService{
    static async createContainer(data: Container): Promise<SavedContainer>{
        const exists = await ContainerRepository.getContainerByNumber(data.container_number);
        if(exists) { 
            throw new Error("Container already exists");
        }
        if (Number(data.cbm) <= 0) {
            throw new Error("Data entry has error");
        }
        return await ContainerRepository.createContainer(data);
    }

    ///get all the containers 
    static async getContainers(filters: ContainerFilters, role: Role): Promise<SavedContainer[] | ContainerBasic[]> {
        const containers = await ContainerRepository.getContainers(filters);
        if (role === "facilitator") {
            return containers.map(toBasic);
        }
        return containers;
    }

    //get one container
    static async getContainerById(id: number, role: Role): Promise<SavedContainer | ContainerBasic> {
        const container = await ContainerRepository.getContainerById(id);
        if (!container) {
            throw new Error("Container not found");
        }

        if (role === "facilitator") {
            return toBasic(container);
        }
        return container;
    }

    //update the container info
    static async updateContainer(id: number, data: ContainerUpdate): Promise<SavedContainer> {
        const container = await ContainerRepository.getContainerById(id);

        if (!container) {
            throw new Error("this container is not found");
        }
        // the new number must not belong to another container
        if (data.container_number && data.container_number !== container.container_number) {
            const exists = await ContainerRepository.getContainerByNumber(data.container_number);
            if (exists) {
                throw new Error("This container number is already exists");
            }
        }

        if (data.cbm !== undefined && Number(data.cbm) <= 0) {
            throw new Error("Data entry error");
        }
        return await ContainerRepository.updateContainer(id, data);
    }








}