import { NextRequest, NextResponse } from "next/server";
import { PartnerValidationSchema } from "@/types/partner";
import { PartnerService } from "@/services/partner-service";

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();

        const parseddata = PartnerValidationSchema.safeParse(body);
        if (!parseddata.success) {
            return NextResponse.json(
                {
                    error: parseddata.error.issues.map((issue) => ({
                        path: issue.path,
                        message: issue.message,
                    })),
                },
                { status: 400 }
            );
        }

        const partner = await PartnerService.createpartner(parseddata.data);
        return NextResponse.json({ partner }, { status: 201 });
    } catch (err) {
        if (err instanceof SyntaxError) {
            return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
        }
        if (err instanceof Error && err.message.includes("Unique constraint failed")) {
            return NextResponse.json(
                { error: "Partner already exists" },
                { status: 409 }
            );
        }

        console.error(err);
        return NextResponse.json(
            { error: "Failed to create partner" },
            { status: 500 }
        );
    }
}

export async function GET() {
    try {
        const partners = await PartnerService.getPartners();
        return NextResponse.json(partners, { status: 200 });
    } catch (err) {
        console.error(err);
        return NextResponse.json(
            { error: "Failed to fetch partners" },
            { status: 500 }
        );
    }
}
