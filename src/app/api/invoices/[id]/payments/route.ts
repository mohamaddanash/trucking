import { NextRequest, NextResponse } from "next/server";
import { PaymentValidationSchema } from "@/types/invoice";
import { InvoiceService } from "@/services/invoice-service";
import { getUserId, handleRouteError, parseId, validationError } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

// GET /api/invoices/{id}/payments
export async function GET(_request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        const payments = await InvoiceService.getPayments(id);
        return NextResponse.json(payments, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}

// POST /api/invoices/{id}/payments (FR19) ; returns the payment and the updated invoice
export async function POST(request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        const userId = getUserId(request);
        const body = await request.json();

        const parsed = PaymentValidationSchema.safeParse(body);
        if (!parsed.success) return validationError(parsed.error);

        const result = await InvoiceService.addPayment(id, parsed.data, userId);
        return NextResponse.json(result, { status: 201 });
    } catch (err) {
        return handleRouteError(err);
    }
}
