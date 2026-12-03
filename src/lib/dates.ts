// today's date in Lebanon, like "2026-12-01" (NFR15)
export function todayInBeirut(): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date());
}

// "2026-11-25" -> Date
export function toDate(value?: string | null): Date | null {
    if (!value) return null;
    return new Date(value);
}

// Date -> "2026-11-25"
export function toDateString(value?: Date | null): string | null {
    if (!value) return null;
    return value.toISOString().slice(0, 10);
}

// "2026-11-28" + 30 days -> "2026-12-28"
export function addDays(date: string, days: number): string {
    const result = new Date(date);
    result.setUTCDate(result.getUTCDate() + days);
    return toDateString(result)!;
}

// "2026-08-31" + 6 months -> "2027-02-28" (stays on the last day if the month is shorter)
export function addMonths(date: string, months: number): string {
    const result = new Date(date);
    const day = result.getUTCDate();

    result.setUTCDate(1);
    result.setUTCMonth(result.getUTCMonth() + months);

    const lastDayOfMonth = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
    result.setUTCDate(Math.min(day, lastDayOfMonth));

    return toDateString(result)!;
}

// number of days from a to b ("2026-12-01" -> "2026-12-13" = 12)
export function daysBetween(a: string, b: string): number {
    return Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
}