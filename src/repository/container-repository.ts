import { prisma } from "@/lib/db";
import { Container, ContainerUpdate, ContainerFilters, SavedContainer } from "@/types/container";

function toDate(value?: string | null): Date | null {
    if (!value) return null;
    return new Date(value);
}

function toDateString(value: Date | null): string | null {
    if (!value) return null;
    return value.toISOString().slice(0, 10);
}

// turns the DB la API sends back
function formatContainer(container: any): SavedContainer {
    return {
        id: container.id,
        container_number: container.container_number,
        size_ft: container.size_ft,
        type: container.type,
        cbm: Number(container.cbm).toFixed(2),
        purchase_date: toDateString(container.purchase_date),
        purchase_price: container.purchase_price !== null ? Number(container.purchase_price).toFixed(2) : null,
        status: container.status,
        location: container.location,
        created_at: container.created_at,
    };
}




export class ContainerRepository{
    //create the container 
    static async createContainer(data : Container): Promise<SavedContainer>{
        const container = await prisma.containers.create({
            data : {
                container_number: data.container_number,
                size_ft: data.size_ft,
                type: data.type,
                cbm: data.cbm,
                purchase_date: toDate(data.purchase_date),
                purchase_price: data.purchase_price ?? null,
                status: data.status,
                location: data.location ?? null,
                created_at: new Date(),
            }
        })
        return formatContainer(container);
    }


    /// get the container filtered by status , type and size 

    static async getContainers(filters : ContainerFilters):Promise<SavedContainer[]>{
        const containers = await prisma.containers.findMany({
            where : {
                ...(filters.status && { status: filters.status }),
                ...(filters.type && { type: filters.type }),
                ...(filters.size_ft && { size_ft: filters.size_ft }),
            },
            orderBy : { container_number : "asc"},
        });
        return containers.map(formatContainer);
    }


    ///get container by id

    static async getContainerById(id : number): Promise<SavedContainer | null > {
        const containere = await prisma.containers.findUnique({
            where : { id },
        });
        return containere ? formatContainer(containere) : null
    }

    //container by the container number 

    static async getContainerByNumber(containerNumber: string) {
        return await prisma.containers.findUnique({
            where: { container_number: containerNumber },
        });
    }


    //update the container 
    static async updateContainer(id : number , data : ContainerUpdate) :Promise<SavedContainer>{
        const updateData : any = {...data};
        const container = await prisma.containers.update({
            where : {id},
            data : updateData,
        })

        return formatContainer(container);
    }

}














