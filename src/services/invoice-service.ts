import PDFDocument from "pdfkit";
import { InvoiceRepository, toCents, fromCents } from "@/repository/invoice-repository";
import { ClientRepository } from "@/repository/client-repository";
import { toDateString } from "@/lib/dates";
import { badRequest, conflict, notFound } from "@/lib/errors";
import {
    Invoice,
    InvoiceFilters,
    Payment,
    SavedInvoice,
    SavedPayment,
    ClientOutstanding,
} from "@/types/invoice";

function addDays(date: string, days: number): string {
    const result = new Date(date);
    result.setUTCDate(result.getUTCDate() + days);
    return toDateString(result)!;
}

export class InvoiceService {
    /////////CREATE AN INVOICE FROM DELIVERED TRIPS AND DONE SERVICES 
    static async createInvoice(data: Invoice, userId: number): Promise<SavedInvoice> {
        // remove duplicates in case the same id is sent twice
        const tripIds = [...new Set(data.trip_ids)];
        const serviceIds = [...new Set(data.service_ids)];

        if (tripIds.length === 0 && serviceIds.length === 0) {
            throw badRequest("VALIDATION_ERROR", "An invoice needs at least one trip or service");
        }

        const client = await ClientRepository.getClientById(data.client_id);
        if (!client) {
            throw notFound(`Client ${data.client_id} not found`);
        }

        // due date = issue date + 30 days if not sent
        const dueDate = data.due_date ?? addDays(data.issue_date, 30);
        if (dueDate < data.issue_date) {
            throw badRequest("VALIDATION_ERROR", "due_date is before issue_date");
        }

        // trips: must exist, be of this client, and be delivered
        const trips = await InvoiceRepository.getTripsByIds(tripIds);
        if (trips.length !== tripIds.length) {
            throw notFound("One or more trips were not found");
        }
        for (const trip of trips) {
            if (trip.client_id !== data.client_id) throw conflict("NOT_SAME_CLIENT", `Trip ${trip.id} belongs to another client`);
            if (trip.status !== "delivered") throw conflict("TRIP_NOT_DELIVERED", `Trip ${trip.id} is ${trip.status}, not delivered`);
        }

        //  services: must exist, be of this client, and be done
        const services = await InvoiceRepository.getServicesByIds(serviceIds);
        if (services.length !== serviceIds.length) {
            throw notFound("One or more services were not found");
        }
        for (const service of services) {
            if (service.client_id !== data.client_id) throw conflict("NOT_SAME_CLIENT", `Service ${service.id} belongs to another client`);
            if (service.status !== "done") throw conflict("SERVICE_NOT_DONE", `Service ${service.id} is ${service.status}, not done`);
        }

        // a trip or service can be on only one non-void invoice
        const invoicedTrips = await InvoiceRepository.findInvoicedTripIds(tripIds);
        const invoicedServices = await InvoiceRepository.findInvoicedServiceIds(serviceIds);
        if (invoicedTrips.length > 0 || invoicedServices.length > 0) {
            throw conflict("ALREADY_INVOICED", "A trip or service is already on another invoice", { trip_ids: invoicedTrips, service_ids: invoicedServices });
        }

        // one line per trip and per service, total fixed now
        const lines = [
            ...trips.map((trip) => ({ trip_id: trip.id, service_id: null, amount: Number(trip.agreed_price).toFixed(2) })),
            ...services.map((service) => ({ trip_id: null, service_id: service.id, amount: Number(service.selling_price).toFixed(2) })),
        ];

        const totalCents = lines.reduce((sum, line) => sum + toCents(line.amount), 0);

        const year = data.issue_date.slice(0, 4);
        const number = await InvoiceRepository.getNextNumber(year);

        return await InvoiceRepository.createInvoice(
            {
                number: number,
                client_id: data.client_id,
                issue_date: data.issue_date,
                due_date: dueDate,
                total: fromCents(totalCents),
                lines: lines,
            },
            userId
        );
    }

    /////////LIST INVOICES - status and overdue are calculated, so we filter here
    static async getInvoices(filters: InvoiceFilters) {
        let invoices = await InvoiceRepository.getInvoices(filters.client_id);

        if (filters.status) {
            invoices = invoices.filter((invoice) => invoice.status === filters.status);
        }
        if (filters.overdue === true) {
            invoices = invoices.filter((invoice) => invoice.days_overdue > 0);
        }
        if (filters.overdue === false) {
            invoices = invoices.filter((invoice) => invoice.days_overdue === 0);
        }

        const start = (filters.page - 1) * filters.page_size;

        return {
            page: filters.page,
            page_size: filters.page_size,
            total: invoices.length,
            data: invoices.slice(start, start + filters.page_size),
        };
    }

    /////////UNPAID AND OVERDUE INVOICES GROUPED BY CLIENT; biggest debt first
    static async getOutstanding(): Promise<ClientOutstanding[]> {
        const invoices = await InvoiceRepository.getInvoices();
        const open = invoices.filter((invoice) => invoice.status === "unpaid" || invoice.status === "partially_paid");

        // group the invoices by client
        const byClient = new Map<number, SavedInvoice[]>();
        for (const invoice of open) {
            const list = byClient.get(invoice.client_id) ?? [];
            list.push(invoice);
            byClient.set(invoice.client_id, list);
        }

        const result: ClientOutstanding[] = [];
        for (const [clientId, clientInvoices] of byClient) {
            const client = await ClientRepository.getClientById(clientId);
            if (!client) continue;

            const owedCents = clientInvoices.reduce((sum, invoice) => sum + toCents(invoice.balance), 0);

            result.push({
                client: client,
                total_owed: fromCents(owedCents),
                invoices: clientInvoices,
            });
        }

        return result.sort((a, b) => toCents(b.total_owed) - toCents(a.total_owed));
    }

    // get one invoice with the lines and payments
    static async getInvoiceById(id: number): Promise<SavedInvoice> {
        const invoice = await InvoiceRepository.getInvoiceById(id);
        if (!invoice) {
            throw notFound("Invoice not found");
        }
        return invoice;
    }

    // void an invoice
    static async voidInvoice(id: number, reason: string, userId: number): Promise<SavedInvoice> {
        const invoice = await this.getInvoiceById(id);

        if (invoice.status === "void") {
            throw conflict("INVOICE_VOID", "This invoice is already void");
        }

        // an invoice with payments can't be voided (delete the payments first)
        if (invoice.payments.length > 0) {
            throw conflict("HAS_PAYMENTS", "Delete the payments before voiding this invoice");
        }

        return await InvoiceRepository.voidInvoice(id, reason, userId);
    }

    /////////LIST PAYMENTS OF AN INVOICE
    static async getPayments(invoiceId: number): Promise<SavedPayment[]> {
        await this.getInvoiceById(invoiceId);
        return await InvoiceRepository.getPayments(invoiceId);
    }

    /////////RECORD A PAYMENT 
    static async addPayment(invoiceId: number, data: Payment, userId: number) {
        const invoice = await this.getInvoiceById(invoiceId);

        if (invoice.status === "void") {
            throw conflict("INVOICE_VOID", "Can not pay a void invoice");
        }

        if (toCents(data.amount) <= 0) {
            throw badRequest("VALIDATION_ERROR", "amount must be greater than 0");
        }

        // can't pay more than what is left
        if (toCents(data.amount) > toCents(invoice.balance)) {
            throw conflict("PAYMENT_EXCEEDS_BALANCE", `Payment is more than the balance (${invoice.balance})`);
        }

        const payment = await InvoiceRepository.createPayment(invoiceId, data, userId);
        const updatedInvoice = await this.getInvoiceById(invoiceId);

        return { payment: payment, invoice: updatedInvoice };
    }

    /////////DELETE A WRONG PAYMENT the balance comes back by itself (it's calculated)
    static async deletePayment(paymentId: number, userId: number): Promise<void> {
        const payment = await InvoiceRepository.getPaymentById(paymentId);
        if (!payment) {
            throw notFound("Payment not found");
        }

        await InvoiceRepository.deletePayment(payment, userId);
    }

    /////////DOWNLOAD THE INVOICE AS PDF 
    static async getInvoicePdf(id: number): Promise<Buffer> {
        
        const invoice = await this.getInvoiceById(id);
        const client = await ClientRepository.getClientById(invoice.client_id);

        return new Promise((resolve, reject) => {
            const doc = new PDFDocument({ size: "A4", margin: 50 });
            const chunks: Buffer[] = [];

            doc.on("data", (chunk) => chunks.push(chunk));
            doc.on("end", () => resolve(Buffer.concat(chunks)));
            doc.on("error", reject);

            // ----- header
            doc.fontSize(20).text(`Invoice ${invoice.number}`);
            if (invoice.status === "void") {
                doc.fontSize(14).fillColor("red").text(`VOID - ${invoice.void_reason}`).fillColor("black");
            }
            doc.moveDown();

            doc.fontSize(11);
            doc.text(`Issue date: ${invoice.issue_date}`);
            doc.text(`Due date: ${invoice.due_date}`);
            doc.moveDown();

            // ----- client
            doc.text(`Bill to: ${client?.name ?? ""}`);
            doc.text(`Phone: ${client?.phone ?? ""}`);
            if (client?.address) doc.text(`Address: ${client.address}`);
            doc.moveDown();

            // ----- lines
            doc.fontSize(12).text("Details", { underline: true });
            doc.fontSize(11);
            for (const line of invoice.lines) {
                doc.text(`${line.description}`, { continued: true });
                doc.text(`   $${line.amount}`, { align: "right" });
            }
            doc.moveDown();

            // ----- totals
            const paidCents = toCents(invoice.total) - toCents(invoice.balance);
            doc.text(`Total: $${invoice.total}`, { align: "right" });
            doc.text(`Paid: $${fromCents(paidCents)}`, { align: "right" });
            doc.fontSize(13).text(`Balance: $${invoice.balance}`, { align: "right" });

            doc.end();
        });
    }
}