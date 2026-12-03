import { NextRequest, NextResponse } from "next/server";
import { ClientValidationSchema } from "@/types/client";
import { ClientService } from "@/services/client-service";

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();

        const parseddata = ClientValidationSchema.safeParse(body);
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

        const client = await ClientService.createclient(parseddata.data);
        return NextResponse.json({ client }, { status: 201 });
    } catch (err: any) {
        if (err.message?.includes("Unique constraint failed")) {
            return NextResponse.json(
                { error: "Client already exists" },
                { status: 409 }
            );
        }

        console.error(err);
        return NextResponse.json(
            { error: "Failed to create client" },
            { status: 500 }
        );
    }
}

export async function GET() {
    try {
        const clients = await ClientService.getClients();
        
        return NextResponse.json(clients, { status: 200 });
        
    } catch (err) {
        console.error(err);
        return NextResponse.json(
            { error: "Failed to fetch users" },
            { status: 500 }
        );
    }
}