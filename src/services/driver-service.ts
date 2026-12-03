import { DriverRepository } from "@/repository/driver-repository";
import { Driver, DriverUpdate, SavedDriver } from "@/types/driver";

function todayInBeirut(): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date());
}

export class DriverService {
    // register a driver
    static async createDriver(data: Driver): Promise<SavedDriver> {
        // we can't register a driver with an expired license
        if (data.license_expiry < todayInBeirut()) {
            throw new Error("license expiry");
        }

        const exists = await DriverRepository.getDriverByLicense(data.license_number);
        if (exists) {
            throw new Error("duplicate license");
        }

        if (data.user_id) {
            await this.checkUserCanBeLinked(data.user_id);
        }

        return await DriverRepository.createDriver(data);
    }

    // get all drivers
    static async getDrivers(search?: string): Promise<SavedDriver[]> {
        return await DriverRepository.getDrivers(search);
    }

    // get one driver
    static async getDriverById(id: number): Promise<SavedDriver> {
        const driver = await DriverRepository.getDriverById(id);
        if (!driver) {
            throw new Error("not found");
        }
        return driver;
    }

    // edit a driver
    static async updateDriver(id: number, data: DriverUpdate): Promise<SavedDriver> {
        const driver = await this.getDriverById(id);

        if (data.license_expiry && data.license_expiry < todayInBeirut()) {
            throw new Error("license expiry");
        }

        // the new license number must not belong to another driver
        if (data.license_number && data.license_number !== driver.license_number) {
            const exists = await DriverRepository.getDriverByLicense(data.license_number);
            if (exists) {
                throw new Error("duplicate license");
            }
        }

        if (data.user_id && data.user_id !== driver.user_id) {
            await this.checkUserCanBeLinked(data.user_id);
        }

        return await DriverRepository.updateDriver(id, data);
    }

    // check user acc before link to a driver
    private static async checkUserCanBeLinked(userId: number): Promise<void> {
        const user = await DriverRepository.getUserForLink(userId);
        if (!user) {
            throw new Error("user is not found");
        }

        if (user.role !== "driver") {
            throw new Error("user is not a driver");
        }

        // one user account = one driver only
        const linked = await DriverRepository.getDriverByUserId(userId);
        if (linked) {
            throw new Error("user already linked");
        }
    }
}