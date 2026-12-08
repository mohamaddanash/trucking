import { NextRequest } from "next/server";
import { InvoiceService } from "@/services/invoice-service";
import { getUserId, handleRouteError, parseId } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

// DELETE /api/payments/{id} ; a wrong payment, the balance comes back by itself
export async function DELETE(request: NextRequest, { params }: Context) {
    try {
        const id = parseId((await params).id);
        const userId = getUserId(request);
        await InvoiceService.deletePayment(id, userId);
        return new Response(null, { status: 204 });
    } catch (err) {
        return handleRouteError(err);
    }
}
