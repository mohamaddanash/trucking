import { prisma } from "@/lib/db";
import { User ,Role , SafeUser} from "@/types/user";



export class UserRepository {
    //create the user
    // passwordHash is the bcrypt hash made by the service, never the plain password
    static async createUser(data: User, passwordHash: string): Promise<SafeUser> {
        const user = await prisma.users.create({
            data: {
                name: data.name,
                username: data.username,
                password_hash: passwordHash,
                role: data.role,
                created_at: new Date(),
            },
            select: userSelectFields,
        });
        return user as SafeUser; // a3tine el return metel el safe user
    }
    // get the user
    static async getUsers(): Promise<SafeUser[]> {
        const users = await prisma.users.findMany({
            select: userSelectFields,
            orderBy: { id : "asc" },
        });
        return users as SafeUser[];
    }


    //get user by id
    static async getUserById(id: number) : Promise<SafeUser | null> {
        const user = await prisma.users.findUnique({
            where : {id},
            select : userSelectFields
        })
        if(!user){
            throw new Error("This user doesnt exist")
        }
        return user as SafeUser | null
    }

    // get the user by username (null when nobody has this username)
    static async getUserByName(username : string) : Promise<SafeUser | null> {
        const user = await prisma.users.findUnique({
            where : {username},
            select : userSelectFields
        })
        return user as SafeUser | null
    }

    //update the user by id 
    static async updateUserById(id : number , data : any) : Promise<SafeUser> {
        await this.getUserById(id)
        const user = await prisma.users.update({
            where : {id},
            data : data, 
            select : userSelectFields
        });
        return user as SafeUser
    }

    //update the user by name 
    static async updateUserByName(username : string , data : any) : Promise<SafeUser> {
        const existing = await this.getUserByName(username)
        if(!existing){
            throw new Error("This user doesnt exist")
        }
        const user = await prisma.users.update({
            where : {username},
            data : data, 
            select : userSelectFields
        });
        return user as SafeUser
    }

    //delete the user by id 
    static async deleteUserById(id : number) : Promise<SafeUser> {
        const user = await prisma.users.delete({
            where : {id},
            select : userSelectFields
        });
        return user as SafeUser
    }

}


const userSelectFields = {
    id: true,
    name: true,
    username: true,
    role: true,
    is_active: true,
    locked_until: true,
    created_at: true,
};
