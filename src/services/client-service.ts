import { ClientRepository } from "@/repository/client-repository";
import { Client,SavedClient,ClientUpdate} from "@/types/client";

export class ClientService {

    //create client
    static async createclient(data: Client):Promise<SavedClient> {
        return await ClientRepository.createclient(data);
    }

    //get all the clients
    static async getClients(search?: string, archived: boolean = false){
        return await ClientRepository.getClients(search, archived);
    }

    //get the client by the id
    static async getClientById(id: number): Promise<SavedClient | null> {
        const client = await ClientRepository.getClientById(id);
        if(!client){
            throw new Error("Client not found");
        }
        return client;
    }

    //edit a client 

    static async updateClient(id: number, data: Client): Promise<SavedClient | null> {
        await this.getClientById(id)
        return await ClientRepository.updateClient(id,data)
    }

    //archive an client 

    static async archiveClient(id: number):Promise<SavedClient| null>  { 
        const client = await this.getClientById(id)
        if(client?.is_archived){
            return client
        }
        //eza ba3ed 3le masare ma fine a3melo archive

        const balance = await ClientRepository.getBalance(id);
        if( balance > 0){
            throw new Error("Client still on balance")
        }
        return await ClientRepository.archiveClient(id, true);
    }

    //eza ken aslan archived 
    static async unarchiveClient(id: number):Promise<SavedClient | null> {
        await this.getClientById(id)
        return await ClientRepository.archiveClient(id, false)
    }

}
