// we work in cents so we never lose a cent to rounding (NFR10)
export const toCents = (value: any): number => Math.round(Number(value ?? 0) * 100);

// 12050 -> "120.50", -12000 -> "-120.00"
export const fromCents = (cents: number): string => (cents / 100).toFixed(2);