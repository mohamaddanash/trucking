import { NextRequest, NextResponse } from "next/server";
import { InvoiceService } from "@/services/invoice-service";
import { handleRouteError, parseId } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

// GET /api/invoices/{id} ; with lines and payments
export async function GET(_request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        const invoice = await InvoiceService.getInvoiceById(id);
        return NextResponse.json(invoice, { status: 200 });
    } catch (err) {
        return handleRouteError(err);
    }
}
