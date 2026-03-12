import { describe, it, expect } from "vitest";
import { PrismaClient } from "@prisma/client";

describe("Database Health Check", () => {
  it("should connect to the PostgreSQL database successfully", async () => {
    const prisma = new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.DATABASE_URL ||
            "postgresql://testuser:testpassword@localhost:5433/tiktokshop_test?schema=public",
        },
      },
    });

    try {
      const result = await prisma.$queryRaw<[{ version: string }]>`
        SELECT version()
      `;

      expect(result).toBeDefined();
      expect(result.length).toBeGreaterThan(0);
      expect(result[0]?.version).toContain("PostgreSQL");

      console.log("PostgreSQL Version:", result[0]?.version);
    } finally {
      await prisma.$disconnect();
    }
  });

  it("should be able to perform basic database operations", async () => {
    const prisma = new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.DATABASE_URL ||
            "postgresql://testuser:testpassword@localhost:5433/tiktokshop_test?schema=public",
        },
      },
    });

    try {
      const result = await prisma.$queryRaw<[{ result: number }]>`
        SELECT 1 + 1 AS result
      `;

      expect(result).toBeDefined();
      expect(result[0]?.result).toBe(2);
    } finally {
      await prisma.$disconnect();
    }
  });

  it("should confirm the correct database is connected", async () => {
    const prisma = new PrismaClient({
      datasources: {
        db: {
          url:
            process.env.DATABASE_URL ||
            "postgresql://testuser:testpassword@localhost:5433/tiktokshop_test?schema=public",
        },
      },
    });

    try {
      const result = await prisma.$queryRaw<[{ current_database: string }]>`
        SELECT current_database()
      `;

      expect(result).toBeDefined();
      expect(result[0]?.current_database).toBe("tiktokshop_test");
    } finally {
      await prisma.$disconnect();
    }
  });
});
