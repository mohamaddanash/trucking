// An error a service throws on purpose: the route turns it into
// { error: { code, message, details? } } with the right HTTP status (openapi.yaml Error schema).
export class AppError extends Error {
    constructor(
        public readonly status: number,
        public readonly code: string,
        message: string,
        public readonly details?: Record<string, unknown>
    ) {
        super(message);
        this.name = "AppError";
    }
}

export const notFound = (message = "Record not found") => new AppError(404, "NOT_FOUND", message);
export const badRequest = (code: string, message: string) => new AppError(400, code, message);
export const conflict = (code: string, message: string, details?: Record<string, unknown>) =>
    new AppError(409, code, message, details);
