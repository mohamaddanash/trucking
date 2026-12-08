import { NextRequest, NextResponse } from "next/server";
import { TripStatusValidationSchema } from "@/types/trip";
import { TripService } from "@/services/trip-service";
import { getUserId, handleRouteError, parseId, validationError } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

// POST /api/trips/{id}/status (FR13, FR15)
export async function POST(request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        const userId = getUserId(request);
        const body = await request.json();

        const parsed = TripStatusValidationSchema.safeParse(body);
        if (!parsed.success) return validationError(parsed.error);

        const trip = await TripService.changeStatus(id, parsed.data, userId);
        return NextResponse.json(trip, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}
