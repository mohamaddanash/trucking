import { NextRequest, NextResponse } from "next/server";
import { OdometerValidationSchema } from "@/types/trip";
import { TripService } from "@/services/trip-service";
import { getUserId, handleRouteError, parseId, validationError } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

// PATCH /api/trips/{id}/odometer (FR14)
export async function PATCH(request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        getUserId(request);
        const body = await request.json();

        const parsed = OdometerValidationSchema.safeParse(body);
        if (!parsed.success) return validationError(parsed.error);

        const trip = await TripService.updateOdometer(id, parsed.data);
        return NextResponse.json(trip, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}
