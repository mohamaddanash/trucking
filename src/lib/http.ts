import { NextRequest, NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";

type ErrorBody = { error: { code: string; message: string; details?: Record<string, unknown> } };

export function errorResponse(status: number, code: string, message: string, details?: Record<string, unknown>) {
    const body: ErrorBody = { error: { code, message, ...(details && { details }) } };
    return NextResponse.json(body, { status });
}

export function validationError(error: ZodError) {
    return errorResponse(400, "VALIDATION_ERROR", "Invalid input", {
        issues: error.issues.map((issue) => ({ path: issue.path, message: issue.message })),
    });
}

// one place that turns any thrown error into an HTTP response
export function handleRouteError(err: unknown) {
    // let Next.js internal signals (e.g. "this route is dynamic") pass through
    unstable_rethrow(err);

    if (err instanceof AppError) {
        return errorResponse(err.status, err.code, err.message, err.details);
    }
    if (err instanceof SyntaxError) {
        return errorResponse(400, "VALIDATION_ERROR", "Request body is not valid JSON");
    }

    const message = err instanceof Error ? err.message : "";
    // some repositories throw a plain Error when a record is missing
    if (/not found|doesnt exist/i.test(message)) {
        return errorResponse(404, "NOT_FOUND", message);
    }
    if (message.includes("Unique constraint failed")) {
        return errorResponse(409, "DUPLICATE", "Record already exists");
    }

    console.error(err);
    return errorResponse(500, "INTERNAL_ERROR", "Something went wrong");
}

// "12" -> 12 ; anything else is a 404 (no such record)
export function parseId(value: string): number {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) {
        throw new AppError(404, "NOT_FOUND", "Record not found");
    }
    return id;
}

// TEMPORARY until /auth/login and the session cookie exist:
// the acting user's id comes from the x-user-id header. Every write needs it
// (created_by, changed_by, audit_logs.user_id).
export function getUserId(request: NextRequest): number {
    const raw = request.headers.get("x-user-id");
    const id = Number(raw);
    if (!raw || !Number.isInteger(id) || id <= 0) {
        throw new AppError(401, "UNAUTHORIZED", "Missing or invalid x-user-id header (temporary until login exists)");
    }
    return id;
}

// ?a=1&b=2 -> { a: "1", b: "2" } for zod
export function queryObject(request: NextRequest): Record<string, string> {
    return Object.fromEntries(request.nextUrl.searchParams.entries());
}
