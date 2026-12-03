import { VehicleRepository } from "@/repository/vehicle-repository";
import { Vehicle, VehicleUpdate, VehicleType, VehicleStatus, SavedVehicle } from "@/types/vehicles";
import { da } from "zod/v4/locales";


export class VehicleService {
    //register the vehicle 
    static async createVehicle(data : Vehicle):Promise<SavedVehicle> { 
        const is_existing = await VehicleRepository.getVehicleByPlate(data.plate);
        if(is_existing){
            throw new Error(`Vehicle with plate ${data.plate} already exists`);
        }
        return await VehicleRepository.createVehicle(data);
    }

    //get all vehicles 
    static async getVehicles(type?:VehicleType, status?:VehicleStatus): Promise<SavedVehicle[]>{
        return await VehicleRepository.getVehicles(type,status)
    }
    //get bas one vehicle
    static async getVehicleById(id : number) : Promise<SavedVehicle> {
        const vehicle = await VehicleRepository.getVehicleById(id);
        if(!vehicle){
            throw new Error("This vehicle is not found");
        }
        return vehicle
    }

    //edit vehicle or change it status
    static async updateVehicle(id : number , data : VehicleUpdate):Promise<SavedVehicle>{
        const vehicle = await VehicleRepository.getVehicleById(id);
        if(!vehicle){
            throw new Error("This vehicle is not found");
        }
        if(data.plate && data.plate !== vehicle.plate){
            const is_existing = await VehicleRepository.getVehicleByPlate(data.plate);
            if(is_existing){
                throw new Error("It is a duplicate plate number exsiting one");
            }
        }

        if(data.capacity_tons !== undefined && Number(data.capacity_tons) <=0){
            throw new Error("Invalid data entry")
        }
        return await VehicleRepository.updateVehicle(id, data);
    }


}