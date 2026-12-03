import { prisma } from "@/lib/db";
import { Partner,PartnerType,PartnerUpdate,SavedPartner } from "@/types/partner";
import { NextResponse } from "next/server";



export class PartnerRepository {
    //HERE WE CREATE THE partner
    static async createpartner(data: Partner):Promise<SavedPartner> {  
        const partner = await prisma.partners.create({
            data: {
                name : data.name,
                type : data.type,
                phone : data.phone,
                address : data.address??null,
                notes : data.notes??null, 
                created_at : new Date()
            },
        });
        return partner as SavedPartner;
        };


        //get the partner by type , name or phone
        static async getPartners(type?: PartnerType, search?: string): Promise<SavedPartner[]> {
        const partners = await prisma.partners.findMany({
            where: {
                ...(type && { type: type }),
                ...(search && {
                    OR: [
                        { name: { contains: search, mode: "insensitive" } },
                        { phone: { contains: search } },
                    ],
                }),
            },
            orderBy: { name: "asc" },
        });
        return partners as SavedPartner[];
    }

    //get one partner

    static async getPartnerById(id: number):Promise<SavedPartner>{
        const partner = await prisma.partners.findUnique({
            where : {id},
        });

        if(!partner){
            throw new Error("This partner doesnt exist");
        }
        else{
            return partner as SavedPartner;
        }
        
    }

    //update partner 
    static async updatePartner(id: number, data: PartnerUpdate):Promise<SavedPartner>{
        const partner = await prisma.partners.update({
            where : {id},
            data : data
        });
        return partner as SavedPartner;
    }
    
    
}
