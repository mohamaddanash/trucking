import z from "zod";
import { SavedVehicle } from "@/types/vehicles";
import { SavedDriver } from "./driver";
export const AvailabilityQuerySchema = z.object({
    date : z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
})

export type Availability = {
    date : string,
    trucks : SavedVehicle[],
    trailers : SavedVehicle[],
    drivers : SavedDriver[]
};

export type BusyResources = {
    truckIds : number[],
    trailerIds : number[],
    driverIds : number[]
};