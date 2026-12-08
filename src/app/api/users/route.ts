import { prisma } from "@/lib/db";import { NextRequest, NextResponse } from "next/server";
import { UserValidationSchema } from "@/types/user";
import { UserService } from "@/services/user-service";

//POST /API/USERS (contractor) => handles request and resp validation, formatting , handling errors and responses
//service ==> buiness logic
//repository ==> data access layer , everything related to the DB or prisma


export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        
        const parseddata = UserValidationSchema.safeParse(body);
        
        if(!parseddata.success){
            return NextResponse.json({error : parseddata.error.issues.map( i =>({path : i.path, message : i.message}))} , {status : 400})
        }
        
        const user = await UserService.createUser(parseddata.data);

        return NextResponse.json({ user }, { status: 201 });
    }catch (err: any) {
        if (err.message?.includes("Unique constraint failed") || err.message?.includes("duplicated")) {
            return NextResponse.json(
                { error: "Failed to create user, it already exists" },
                { status: 409 }
            );
        }
        console.error(err);
        return NextResponse.json(
            { error: "Failed to create user" },
            { status: 500 }
        );
    }
}

export async function GET() {
    try {
        const users = await UserService.getUsers();
        
        return NextResponse.json(users, { status: 200 });
        
    } catch (err) {
        console.error(err);
        return NextResponse.json(
            { error: "Failed to fetch users" },
            { status: 500 }
        );
    }
}