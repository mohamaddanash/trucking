import { NextRequest, NextResponse } from "next/server";
import { TripFiltersSchema, TripValidationSchema } from "@/types/trip";
import { TripService } from "@/services/trip-service";
import { getUserId, handleRouteError, queryObject, validationError } from "@/lib/http";

// GET /api/trips (FR26) ; filters, sort, pages
export async function GET(request: NextRequest) {
    try {
        const filters = TripFiltersSchema.safeParse(queryObject(request));
        if (!filters.success) return validationError(filters.error);

        const result = await TripService.getTrips(filters.data);
        return NextResponse.json(result, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}

// POST /api/trips (FR11) ; saved as planned
export async function POST(request: NextRequest) {
    try {
        const userId = getUserId(request);
        const body = await request.json();

        const parsed = TripValidationSchema.safeParse(body);
        if (!parsed.success) return validationError(parsed.error);

        const trip = await TripService.createTrip(parsed.data, userId);
        return NextResponse.json(trip, { status: 201 });
    } catch (err) {
        return handleRouteError(err);
    }
}
