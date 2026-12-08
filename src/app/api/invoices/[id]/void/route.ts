import { NextRequest, NextResponse } from "next/server";
import { VoidValidationSchema } from "@/types/invoice";
import { InvoiceService } from "@/services/invoice-service";
import { getUserId, handleRouteError, parseId, validationError } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

// POST /api/invoices/{id}/void (FR18) ; frees its trips and services
export async function POST(request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        const userId = getUserId(request);
        const body = await request.json();

        const parsed = VoidValidationSchema.safeParse(body);
        if (!parsed.success) return validationError(parsed.error);

        const invoice = await InvoiceService.voidInvoice(id, parsed.data.reason, userId);
        return NextResponse.json(invoice, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}
