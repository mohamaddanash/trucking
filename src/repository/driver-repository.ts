import { prisma } from "@/lib/db";
import { Driver, DriverUpdate, SavedDriver } from "@/types/driver";

// turns the db row into what the API can send again
export function formatDriver(driver: any): SavedDriver {
    return {
        id: driver.id,
        user_id: driver.user_id,
        name: driver.name,
        phone: driver.phone,
        license_number: driver.license_number,
        license_category: driver.license_category,
        license_expiry: driver.license_expiry.toISOString().slice(0, 10),
        created_at: driver.created_at,
    };
}

export class DriverRepository {
    // create the driver
    static async createDriver(data: Driver): Promise<SavedDriver> {
        const driver = await prisma.drivers.create({
            data: {
                name: data.name,
                phone: data.phone,
                license_number: data.license_number,
                license_category: data.license_category,
                license_expiry: new Date(data.license_expiry),
                user_id: data.user_id ?? null,
                created_at: new Date(),
            },
        });
        return formatDriver(driver);
    }

    // search the driver by his name or phone number
    static async getDrivers(search?: string): Promise<SavedDriver[]> {
        const drivers = await prisma.drivers.findMany({
            where: {
                ...(search && {
                    OR: [
                        { name: { contains: search, mode: "insensitive" } },
                        { phone: { contains: search } },
                    ],
                }),
            },
            orderBy: { name: "asc" },
        });
        return drivers.map(formatDriver);
    }

    // get only one driver
    static async getDriverById(id: number): Promise<SavedDriver | null> {
        const driver = await prisma.drivers.findUnique({
            where: { id },
        });
        return driver ? formatDriver(driver) : null;
    }

    // get the driver by his license number
    static async getDriverByLicense(licenseNumber: string) {
        return await prisma.drivers.findUnique({
            where: { license_number: licenseNumber },
        });
    }

    //  find the driver linked to a user account
    static async getDriverByUserId(userId: number) {
        return await prisma.drivers.findUnique({
            where: { user_id: userId },
        });
    }

    //  get the user we want to link
    static async getUserForLink(userId: number) {
        return await prisma.users.findUnique({
            where: { id: userId },
            select: { id: true, role: true },
        });
    }

    //  get the drivers with a valid license on a day ( for availability )
    static async getDriversWithValidLicense(date: string): Promise<SavedDriver[]> {
        const drivers = await prisma.drivers.findMany({
            where: { license_expiry: { gte: new Date(date) } },
            orderBy: { name: "asc" },
        });
        return drivers.map(formatDriver);
    }

    // update the driver
    static async updateDriver(id: number, data: DriverUpdate): Promise<SavedDriver> {
        const updateData: any = { ...data };

        if (data.license_expiry !== undefined) {
            updateData.license_expiry = new Date(data.license_expiry);
        }

        const driver = await prisma.drivers.update({
            where: { id },
            data: updateData,
        });
        return formatDriver(driver);
    }
}