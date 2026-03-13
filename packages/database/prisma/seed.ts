import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  await prisma.systemConfig.upsert({
    where: { key: "DAILY_VIDEO_LIMIT" },
    update: {},
    create: {
      key: "DAILY_VIDEO_LIMIT",
      value: 10,
    },
  });

  console.log("✓ Created DAILY_VIDEO_LIMIT config with value: 10");

  console.log("Seeding completed.");
}

main()
  .catch((e) => {
    console.error("Seeding error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
