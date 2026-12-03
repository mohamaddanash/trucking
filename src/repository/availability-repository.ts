import { prisma } from "@/lib/db";
import { BusyResources } from "@/types/availability";

export class AvailabilityRepository {
    // find truck busy on the day
    static async getBusyResources(date: string): Promise<BusyResources> {
        const day = new Date(date);
        const trips = await prisma.trips.findMany({
            where: {
                OR: [
                    // assigned: from expected start to expected delivery
                    {
                        status: "assigned",
                        expected_start_date: { lte: day },
                        expected_delivery_date: { gte: day },
                    },

                    // in_transit: from actual start, no end until delivered
                    {
                        status: "in_transit",
                        actual_start_date: { lte: day },
                    },
                    
                    // delivered: from actual start to actual delivery
                    {
                        status: "delivered",
                        actual_start_date: { lte: day },
                        actual_delivery_date: { gte: day },
                    },
                ],
            },
            select: { truck_id: true, trailer_id: true, driver_id: true },
        });

        const truckIds: number[] = [];
        const trailerIds: number[] = [];
        const driverIds: number[] = [];

        for (const trip of trips) {
            if (trip.truck_id) truckIds.push(trip.truck_id);
            if (trip.trailer_id) trailerIds.push(trip.trailer_id);
            if (trip.driver_id) driverIds.push(trip.driver_id);
        }

        return { truckIds, trailerIds, driverIds };
    }


}