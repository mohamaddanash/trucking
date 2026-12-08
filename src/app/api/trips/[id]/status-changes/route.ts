import { NextRequest, NextResponse } from "next/server";
import { TripService } from "@/services/trip-service";
import { handleRouteError, parseId } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

// GET /api/trips/{id}/status-changes (FR13) ; oldest first
export async function GET(_request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        const changes = await TripService.getStatusChanges(id);
        return NextResponse.json(changes, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}
