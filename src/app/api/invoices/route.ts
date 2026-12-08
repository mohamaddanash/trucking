import { NextRequest, NextResponse } from "next/server";
import { InvoiceFiltersSchema, InvoiceValidationSchema } from "@/types/invoice";
import { InvoiceService } from "@/services/invoice-service";
import { getUserId, handleRouteError, queryObject, validationError } from "@/lib/http";

// GET /api/invoices (FR18)
export async function GET(request: NextRequest) {
    try {
        const filters = InvoiceFiltersSchema.safeParse(queryObject(request));
        if (!filters.success) return validationError(filters.error);

        const result = await InvoiceService.getInvoices(filters.data);
        return NextResponse.json(result, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}

// POST /api/invoices (FR18) ; from delivered trips and done services
export async function POST(request: NextRequest) {
    try {
        const userId = getUserId(request);
        const body = await request.json();

        const parsed = InvoiceValidationSchema.safeParse(body);
        if (!parsed.success) return validationError(parsed.error);

        const invoice = await InvoiceService.createInvoice(parsed.data, userId);
        return NextResponse.json(invoice, { status: 201 });
    } catch (err) {
        return handleRouteError(err);
    }
}
