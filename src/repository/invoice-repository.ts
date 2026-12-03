import { prisma } from "@/lib/db";
import { toDate, toDateString, todayInBeirut } from "@/lib/dates";
import {
    InvoiceCreateData,
    InvoiceLine,
    InvoiceStatus,
    Payment,
    SavedInvoice,
    SavedPayment,
} from "@/types/invoice";

// we work in cents so we never lose a cent to rounding 
export const toCents = (value: any): number => Math.round(Number(value) * 100);
export const fromCents = (cents: number): string => (cents / 100).toFixed(2);

// lines (with what we need for the description) + payments
const invoiceInclude = {
    invoice_lines: {
        orderBy: { id: "asc" as const },
        include: {
            trip: {
                select: { expected_start_date: true, actual_start_date: true, loading_place: true, discharge_place: true },
            },
            services: {
                select: { service_type: true, start_date: true, end_date: true, description: true },
            },
        },
    },
    payments: { orderBy: { payment_date: "asc" as const } },
};

function toLebaneseDate(value: Date): string {
    const [year, month, day] = toDateString(value)!.split("-");
    return `${day}/${month}/${year}`;
}

function formatPayment(payment: any): SavedPayment {
    return {
        id: payment.id,
        invoice_id: payment.invoice_id,
        amount: Number(payment.amount).toFixed(2),
        payment_date: toDateString(payment.payment_date)!,
        method: payment.method,
        created_by: payment.created_by,
        created_at: payment.created_at,
    };
}

function formatLine(line: any): InvoiceLine {
    let description = "";

    if (line.trips) {
        const day = line.trips.actual_start_date ?? line.trips.expected_start_date;
        description = `${toLebaneseDate(day)} ${line.trips.loading_place} -> ${line.trips.discharge_place}`;
    } else if (line.services) {
        const type = line.services.service_type.replace("_", " ");
        description = `${toLebaneseDate(line.services.start_date)} - ${toLebaneseDate(line.services.end_date)} ${type}`;
        if (line.services.description) description += ` (${line.services.description})`;
    }

    return {
        id: line.id,
        trip_id: line.trip_id,
        service_id: line.service_id,
        description: description,
        amount: Number(line.amount).toFixed(2),
    };
}

// turns the database row into what the API sends back 
function formatInvoice(invoice: any): SavedInvoice {
    const totalCents = toCents(invoice.total);
    const paidCents = invoice.payments.reduce((sum: number, p: any) => sum + toCents(p.amount), 0);
    const balanceCents = totalCents - paidCents;

    let status: InvoiceStatus = "unpaid";
    if (invoice.voided_at) status = "void";
    else if (balanceCents <= 0) status = "paid";
    else if (paidCents > 0) status = "partially_paid";

    // overdue = not void, still owes money, and the due date has passed
    const today = todayInBeirut();
    const dueDate = toDateString(invoice.due_date)!;
    let daysOverdue = 0;
    if (status !== "void" && balanceCents > 0 && today > dueDate) {
        daysOverdue = Math.round((Date.parse(today) - Date.parse(dueDate)) / 86400000);
    }

    return {
        id: invoice.id,
        number: invoice.number,
        client_id: invoice.client_id,
        issue_date: toDateString(invoice.issue_date)!,
        due_date: dueDate,
        status: status,
        total: fromCents(totalCents),
        balance: fromCents(status === "void" ? 0 : balanceCents),
        days_overdue: daysOverdue,
        voided_by: invoice.voided_by,
        voided_at: invoice.voided_at,
        void_reason: invoice.void_reason,
        lines: invoice.invoice_lines.map(formatLine),
        payments: invoice.payments.map(formatPayment),
        created_by: invoice.created_by,
        created_at: invoice.created_at,
    };
}

export class InvoiceRepository {
    static async createInvoice(data: InvoiceCreateData, userId: number): Promise<SavedInvoice> {
        return await prisma.$transaction(async (tx) => {
            const invoice = await tx.invoices.create({
                data: {
                    number: data.number,
                    client_id: data.client_id,
                    issue_date: toDate(data.issue_date)!,
                    due_date: toDate(data.due_date)!,
                    total: data.total,
                    created_by: userId,
                    created_at: new Date(),
                },
            });

            await tx.invoice_lines.createMany({
                data: data.lines.map((line) => ({
                    invoice_id: invoice.id,
                    trip_id: line.trip_id,
                    service_id: line.service_id,
                    amount: line.amount,
                })),
            });

            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    entity_type: "invoice",
                    entity_id: invoice.id,
                    action: "create",
                    new_value: { number: data.number, client_id: data.client_id, total: data.total },
                    created_at: new Date(),
                },
            });

            const full = await tx.invoices.findUnique({
                where: { id: invoice.id },
                include: invoiceInclude,
            });
            return formatInvoice(full);
        });
    }

    static async getNextNumber(year: string): Promise<string> {
        const last = await prisma.invoices.findFirst({
            where: { number: { startsWith: `INV-${year}-` } },
            orderBy: { number: "desc" },
            select: { number: true },
        });

        const lastCounter = last ? Number(last.number.split("-")[2]) : 0;
        return `INV-${year}-${String(lastCounter + 1).padStart(4, "0")}`;
    }

    /////////HERE WE GET THE INVOICES (status is calculated, so the service filters it)
    static async getInvoices(clientId?: number): Promise<SavedInvoice[]> {
        const invoices = await prisma.invoices.findMany({
            where: { ...(clientId && { client_id: clientId }) },
            include: invoiceInclude,
            orderBy: { issue_date: "desc" },
        });
        return invoices.map(formatInvoice);
    }

    /////////HERE WE GET ONE INVOICE
    static async getInvoiceById(id: number): Promise<SavedInvoice | null> {
        const invoice = await prisma.invoices.findUnique({
            where: { id },
            include: invoiceInclude,
        });
        return invoice ? formatInvoice(invoice) : null;
    }

    //get the trips and services we want to invoice
    static async getTripsByIds(ids: number[]) {
        if (ids.length === 0) return [];
        return await prisma.trips.findMany({
            where: { id: { in: ids } },
            select: { id: true, client_id: true, status: true, agreed_price: true },
        });
    }

    static async getServicesByIds(ids: number[]) {
        if (ids.length === 0) return [];
        return await prisma.services.findMany({
            where: { id: { in: ids } },
            select: { id: true, client_id: true, status: true, selling_price: true },
        });
    }

    // find which trips or services are already on non void invoice
    static async findInvoicedTripIds(ids: number[]): Promise<number[]> {
        if (ids.length === 0) return [];
        const lines = await prisma.invoice_lines.findMany({
            where: { trip_id: { in: ids }, invoices: { voided_at: null } },
            select: { trip_id: true },
        });
        return lines.map((line) => line.trip_id!);
    }

    static async findInvoicedServiceIds(ids: number[]): Promise<number[]> {
        if (ids.length === 0) return [];
        const lines = await prisma.invoice_lines.findMany({
            where: { service_id: { in: ids }, invoices: { voided_at: null } },
            select: { service_id: true },
        });
        return lines.map((line) => line.service_id!);
    }

    /////////HERE WE VOID THE INVOICE (+ audit log)
    static async voidInvoice(id: number, reason: string, userId: number): Promise<SavedInvoice> {
        return await prisma.$transaction(async (tx) => {
            const invoice = await tx.invoices.update({
                where: { id },
                data: {
                    voided_at: new Date(),
                    voided_by: userId,
                    void_reason: reason,
                },
                include: invoiceInclude,
            });

            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    entity_type: "invoice",
                    entity_id: id,
                    action: "void",
                    old_value: { voided_at: null },
                    new_value: { voided_at: invoice.voided_at, void_reason: reason },
                    created_at: new Date(),
                },
            });

            return formatInvoice(invoice);
        });
    }

    /////////HERE WE GET THE PAYMENTS OF AN INVOICE
    static async getPayments(invoiceId: number): Promise<SavedPayment[]> {
        const payments = await prisma.payments.findMany({
            where: { invoice_id: invoiceId },
            orderBy: { payment_date: "asc" },
        });
        return payments.map(formatPayment);
    }

    /////////HERE WE GET ONE PAYMENT
    static async getPaymentById(id: number): Promise<SavedPayment | null> {
        const payment = await prisma.payments.findUnique({
            where: { id },
        });
        return payment ? formatPayment(payment) : null;
    }

    /////////HERE WE SAVE A PAYMENT (+ audit log)
    static async createPayment(invoiceId: number, data: Payment, userId: number): Promise<SavedPayment> {
        return await prisma.$transaction(async (tx) => {
            const payment = await tx.payments.create({
                data: {
                    invoice_id: invoiceId,
                    amount: data.amount,
                    payment_date: toDate(data.payment_date)!,
                    method: data.method,
                    created_by: userId,
                    created_at: new Date(),
                },
            });

            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    entity_type: "payment",
                    entity_id: payment.id,
                    action: "create",
                    new_value: { invoice_id: invoiceId, amount: data.amount, method: data.method, payment_date: data.payment_date },
                    created_at: new Date(),
                },
            });

            return formatPayment(payment);
        });
    }

    /////////HERE WE DELETE A WRONG PAYMENT (+ audit log)
    static async deletePayment(payment: SavedPayment, userId: number): Promise<void> {
        await prisma.$transaction(async (tx) => {
            await tx.payments.delete({
                where: { id: payment.id },
            });

            await tx.audit_logs.create({
                data: {
                    user_id: userId,
                    entity_type: "payment",
                    entity_id: payment.id,
                    action: "delete",
                    old_value: {
                        invoice_id: payment.invoice_id,
                        amount: payment.amount,
                        method: payment.method,
                        payment_date: payment.payment_date,
                    },
                    created_at: new Date(),
                },
            });
        });
    }
}