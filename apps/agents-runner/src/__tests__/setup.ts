import { PrismaClient } from "@prisma/client";
import { beforeAll, afterAll, beforeEach } from "vitest";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://testuser:testpassword@localhost:5433/tiktokshop_test?schema=public";

process.env.DATABASE_URL = DATABASE_URL;

export const prisma = new PrismaClient({
  datasources: {
    db: {
      url: DATABASE_URL,
    },
  },
});

beforeAll(async () => {
  await prisma.$connect();
  console.log("Test database connected.");
});

beforeEach(async () => {
  await prisma.asset.deleteMany();
  await prisma.performanceMetrics.deleteMany();
  await prisma.winningPatterns.deleteMany();
  await prisma.campaignTask.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
  console.log("Test database disconnected.");
});
