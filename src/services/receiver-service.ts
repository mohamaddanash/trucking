import { ReceiverRepository } from "@/repository/receiver-repository";
import { Receiver , SafeReceiver ,ReceiverUpdate , ConvertResult} from "@/types/receiver";

export class ReceiverService {
    //create a receiver
    static async createReceiver(data: Receiver): Promise<SafeReceiver> {
        return await ReceiverRepository.createReceiver(data);
    }

    // GET ALL RECEIVERS
    static async getReceivers(search?: string, converted?: boolean, page: number = 1, pageSize: number = 20) {
        const { total, receivers } = await ReceiverRepository.getReceivers(search, converted, page, pageSize);

        return {
            page: page,
            page_size: pageSize,
            total: total,
            data: receivers,
        };
    }

    static async getReceiverById(id: number): Promise<SafeReceiver> {
        const r = await ReceiverRepository.getReceiverById(id);
        if(!r){
            throw new Error(`Receiver with id ${id} not found`);
        }
        return r;
    }

    //update the receiver
    static async updateReceiver(id: number, data: ReceiverUpdate): Promise<SafeReceiver | null> {
        const r = await this.getReceiverById(id);
        const updatedReceiver = await ReceiverRepository.updateReceiver(id,data);
        return updatedReceiver;
    }

    static async convertReceiverToClient(receiver: SafeReceiver): Promise<ConvertResult> {
        await this.getReceiverById(receiver.id)
        return await ReceiverRepository.convertToClient(receiver);
    }
}
