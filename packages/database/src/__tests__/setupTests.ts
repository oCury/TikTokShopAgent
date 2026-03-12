import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import { beforeAll, afterAll, beforeEach } from "vitest";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://testuser:testpassword@localhost:5433/tiktokshop_test?schema=public";

process.env.DATABASE_URL = DATABASE_URL;

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: DATABASE_URL,
    },
  },
});

beforeAll(async () => {
  console.log("Setting up test database...");

  await prisma.$connect();
  console.log("Database connected successfully.");
});

beforeEach(async () => {
  const tablenames = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename FROM pg_tables WHERE schemaname='public'
  `;

  const tables = tablenames
    .map(({ tablename }) => tablename)
    .filter((name) => name !== "_prisma_migrations")
    .map((name) => `"public"."${name}"`)
    .join(", ");

  if (tables.length > 0) {
    try {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} CASCADE;`);
    } catch {
      // Tables might not exist yet, that's okay
    }
  }
});

afterAll(async () => {
  await prisma.$disconnect();
  console.log("Test database disconnected.");
});

export { prisma };

export async function resetDatabase(): Promise<void> {
  console.log("Resetting database schema...");
  execSync("npx prisma db push --force-reset --accept-data-loss", {
    env: { ...process.env, DATABASE_URL },
    stdio: "inherit",
    cwd: process.cwd(),
  });
  console.log("Database schema reset complete.");
}
