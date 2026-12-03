import { prisma } from "@/lib/db";
import { Client ,SavedClient,ClientUpdate} from "@/types/client";
import { tr } from "zod/v4/locales";



export class ClientRepository {
    // HERE WE CREATE THE client
    static async createclient(data: Client): Promise<SavedClient> {  
        const client = await prisma.clients.create({
            data: {
                name: data.name,
                phone : data.phone,
                address : data.address,
                notes : data.notes,
                created_at : new Date()
            },
        });
        return client
        };
        static async getClients(search?: string, archived: boolean = false): Promise<SavedClient[]> {
            return await prisma.clients.findMany({
                where: {
                    is_archived: archived,
                    ...(search && {
                        OR: [
                            { name: { contains: search, mode: "insensitive" } },
                            { phone: { contains: search } },
                        ],
                    }),
                },
                orderBy: { name: "asc" },
            });
        }

        ///get the client by id
        static async getClientById(id: number): Promise<SavedClient | null> {
            const client =  await prisma.clients.findUnique({
                where: { id },
            });
            if(!client){
                throw new Error("Client not found");
            }
            return client;
        }

        //update the client by id 
        static async updateClient(id: number, data: ClientUpdate): Promise<SavedClient | null> {
            const client = await prisma.clients.update({
                where : {id},
                data : data
            })
            return client;
        }

        //archive or unarchive the client by id

        static async archiveClient(id: number, archive: boolean): Promise<SavedClient | null> {
            const client = await prisma.clients.update({
                where : {id},
                data : { is_archived: archive }
            })
            return client;
        }

        //calculate what the client still owes
        // balance = total of non invoices - payments on invoices
        static async getBalance(id : number): Promise<number>{
            const invoices = await prisma.invoices.aggregate({
                where : {client_id : id, voided_at : null},
                _sum : {total : true}
            });

            const payments = await prisma.payments.aggregate({
                where : { invoice: {client_id : id, voided_at : null}},
                _sum : {amount : true}
            });

            const total_invoices = Number(invoices._sum.total || 0);
            const total_payments = Number(payments._sum.amount || 0);
            return total_invoices - total_payments;
        }
    }
    
