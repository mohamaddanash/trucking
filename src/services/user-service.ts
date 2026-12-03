import { UserRepository } from "@/repository/user-repository";
import { User, SafeUser , UpdateUser } from "@/types/user";
import bcrypt from "bcryptjs";
import { error } from "console";

export class UserService {
    static async createUser(data: User): Promise<SafeUser> {
        const mawjoud = await UserRepository.getUserByName(data.username);
        if(mawjoud){
            throw new Error("This user name is duplicated");
        }
        
        const hasedpass = await bcrypt.hash(data.password, 10);

        return await UserRepository.createUser(data);
    }

    ///get all the users
    static async getUsers(): Promise<SafeUser[]>{
        return await UserRepository.getUsers();
    }

    //get one user by id

    static async getUserById(id : number) : Promise<SafeUser>{
        const user = await UserRepository.getUserById(id);
        if(!user){
            throw new Error("This user is not found");
        }
        return user
    }


    ///edit the user 

    static async updateUser(id : number , data : UpdateUser) :Promise<SafeUser| null >{
        const user = await this.getUserById(id);

        if(!user){
            throw new Error("This user is not found");
        }

        const updatedData : any = { 
            name : data.name ,
            role : data.role , 
            is_active : data.is_active
        }
        return await UserRepository.updateUserById(id, updatedData);
    }
}
