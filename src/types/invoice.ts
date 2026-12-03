import z from "zod";
import { SavedClient } from "@/types/client";

export const invoiceStatuses = ["unpaid", "partially_paid", "paid", "void"] as const;
export const paymentMethods = ["cash", "cheque", "transfer"] as const;

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const moneyRegex = /^\d+\.\d{2}$/;

const date = z.string().regex(dateRegex, "YYYY-MM-DD");
const money = z.string().regex(moneyRegex);

export const InvoiceValidationSchema = z.object({
    client_id : z.number().int().positive(),
    trip_ids : z.array(z.number().int().positive()).default([]),
    service_ids : z.array(z.number().int().positive()).default([]),
    issue_date : date,
    due_date : date.optional()
})

export const VoidValidationSchema = z.object({
    reason : z.string().trim().min(3).max(500)
})

export const PaymentValidationSchema = z.object({
    amount : money,
    payment_date : date,
    method : z.enum(paymentMethods)
})

export const InvoiceFiltersSchema = z.object({
    client_id : z.coerce.number().int().positive().optional(),
    status : z.enum(invoiceStatuses).optional(),
    overdue : z.enum(["true", "false"]).transform((v) => v === "true").optional(),
    page : z.coerce.number().int().min(1).default(1),
    page_size : z.coerce.number().int().min(1).max(100).default(20)
})

export type Invoice = z.infer<typeof InvoiceValidationSchema>;
export type VoidRequest = z.infer<typeof VoidValidationSchema>;
export type Payment = z.infer<typeof PaymentValidationSchema>;
export type InvoiceFilters = z.infer<typeof InvoiceFiltersSchema>;
export type InvoiceStatus = (typeof invoiceStatuses)[number];
export type PaymentMethod = (typeof paymentMethods)[number];

export type InvoiceLine = {
    id : number,
    trip_id : number | null,
    service_id : number | null,
    description : string,
    amount : string
};

export type SavedPayment = {
    id : number,
    invoice_id : number,
    amount : string,
    payment_date : string,
    method : PaymentMethod,
    created_by : number,
    created_at : Date
};

export type SavedInvoice = {
    id : number,
    number : string,
    client_id : number,
    issue_date : string,
    due_date : string,
    status : InvoiceStatus,
    total : string,
    balance : string,
    days_overdue : number,
    voided_by : number | null,
    voided_at : Date | null,
    void_reason : string | null,
    lines : InvoiceLine[],
    payments : SavedPayment[],
    created_by : number,
    created_at : Date
};

export type InvoiceCreateData = {
    number : string,
    client_id : number,
    issue_date : string,
    due_date : string,
    total : string,
    lines : { trip_id : number | null, service_id : number | null, amount : string }[]
};

export type ClientOutstanding = {
    client : SavedClient,
    total_owed : string,
    invoices : SavedInvoice[]
};