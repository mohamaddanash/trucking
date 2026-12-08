import { NextRequest, NextResponse } from "next/server";
import { TripUpdateValidationSchema } from "@/types/trip";
import { TripService } from "@/services/trip-service";
import { getUserId, handleRouteError, parseId, validationError } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

// GET /api/trips/{id}
export async function GET(_request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        const trip = await TripService.getTripById(id);
        return NextResponse.json(trip, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}

// PATCH /api/trips/{id} (FR15) ; same checks as create, on the trip after the change
export async function PATCH(request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        const userId = getUserId(request);
        const body = await request.json();

        const parsed = TripUpdateValidationSchema.safeParse(body);
        if (!parsed.success) return validationError(parsed.error);

        const trip = await TripService.updateTrip(id, parsed.data, userId);
        return NextResponse.json(trip, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}
