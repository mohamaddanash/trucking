import { PartnerRepository } from "@/repository/partners-repository";
import { Partner ,PartnerUpdate,PartnerType,SavedPartner} from "@/types/partner";

export class PartnerService {
    //create a partner
    static async createpartner(data: Partner): Promise<SavedPartner>{
        return await PartnerRepository.createpartner(data);
    }
    //get all partners
    static async getPartners(type?: PartnerType, search?: string): Promise<SavedPartner[]> {
        return await PartnerRepository.getPartners(type, search);
    }

    //get bas 1 partner

    static async getPartnerById(id: number): Promise<SavedPartner | null> {
        const partner = await PartnerRepository.getPartnerById(id);
        if(!partner){
            throw new Error(`Partner with id ${id} not found`);
        }
        return partner;
    }

    //edit partner

    static async updatePartner(id: number, data: PartnerUpdate): Promise<SavedPartner | null> {
        await this.getPartnerById(id); 
        return await PartnerRepository.updatePartner(id, data);
    }
}
