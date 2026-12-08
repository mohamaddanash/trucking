import { NextRequest } from "next/server";
import { TripFiltersSchema } from "@/types/trip";
import { TripService } from "@/services/trip-service";
import { handleRouteError, queryObject, validationError } from "@/lib/http";

// GET /api/trips/export (FR26) ; same filters as GET /api/trips, as CSV
export async function GET(request: NextRequest) {
    try {
        const filters = TripFiltersSchema.safeParse(queryObject(request));
        if (!filters.success) return validationError(filters.error);

        const csv = await TripService.exportTripsCsv(filters.data);
        return new Response(csv, {
            status: 200,
            headers: {
                "Content-Type": "text/csv; charset=utf-8",
                "Content-Disposition": 'attachment; filename="trips.csv"',
            },
        });
    } catch (err) {
        return handleRouteError(err);
    }
}
