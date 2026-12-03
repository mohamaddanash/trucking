import { NextRequest, NextResponse } from "next/server";
import { PartnerValidationSchema } from "@/types/partner";
import { PartnerService } from "@/services/partner-service";
export async function POST(request : NextRequest){
    try{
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
    }catch(err){

    }

}



