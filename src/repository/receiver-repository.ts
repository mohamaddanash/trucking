import { prisma } from "@/lib/db";
import { ConvertResult, Receiver, ReceiverUpdate, SafeReceiver } from "@/types/receiver";

export class ReceiverRepository {
    // create the receiver
    static async createReceiver(data: Receiver) : Promise<SafeReceiver> {  
        const receiver = await prisma.receivers.create({
            data: {
                name: data.name,
                phone: data.phone,
                address: data.address??null,
                notes: data.notes??null,
                created_at: new Date()
            },
        });
        return receiver;
    }
    // get the reeiver
    static async getReceivers(search?: string, converted?: boolean, page: number = 1, pageSize: number = 20) {
        const where = {
            ...(search && {
                OR: [
                    { name: { contains: search, mode: "insensitive" as const } },
                    { phone: { contains: search } },
                ],
            }),
            ...(converted === true && { converted_client_id: { not: null } }),
            ...(converted === false && { converted_client_id: null }),
        };

        const total = await prisma.receivers.count({ where });

        const receivers = await prisma.receivers.findMany({
            where,
            orderBy: { name: "asc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
        });

        return { total, receivers };
    }

    // get by id

    static async getReceiverById(id: number): Promise<SafeReceiver> {
        const r =  await prisma.receivers.findUnique({
            where : {id},
        })
        if(!r){
            throw new Error("This receiver doesnt exists")
        }
        else{
            return r
        };
    }

    // update the  receiver 
    static async updateReceiver(id: number,data :ReceiverUpdate):Promise<SafeReceiver | null>{
        await this.getReceiverById(id)
        const r = await prisma.receivers.update({
            where : {id},
            data : data
        })
        return r;
    }


    /// convert the receiver to client
    static async convertToClient(receiver: SafeReceiver): Promise<ConvertResult> {
        return await prisma.$transaction(async (tx) => {
            const client = await tx.clients.create({
                data: {
                    name: receiver.name,
                    phone: receiver.phone,
                    address: receiver.address,
                    notes: receiver.notes,
                    created_at: new Date(),
                },
            });

            const updatedReceiver = await tx.receivers.update({
                where: { id: receiver.id },
                data: { converted_client_id: client.id },
            });

            return { receiver: updatedReceiver, client: client };
        });
    }

}
