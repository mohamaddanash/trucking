import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/app/generated/prisma/client";
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  const ali = await prisma.users.upsert({
    where: { username: "Mohamad" },
    update: {},
    create: {
      name: "Hasan",
      username: "Mohamad",
      password_hash: "replace_with_hashed_password",
      role: "dispatcher",
      created_at: new Date(),
    },
  });

  console.log("Seeded user:", ali.username);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });