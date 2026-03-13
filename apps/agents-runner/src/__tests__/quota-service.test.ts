import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "./setup.js";
import { QuotaService, QuotaExceededError } from "../services/QuotaService.js";

describe("QuotaService", () => {
  let service: QuotaService;

  beforeEach(async () => {
    service = new QuotaService(prisma, 10);

    await prisma.systemConfig.upsert({
      where: { key: "DAILY_VIDEO_LIMIT" },
      update: { value: 10 },
      create: { key: "DAILY_VIDEO_LIMIT", value: 10 },
    });
  });

  describe("getDailyVideoLimit", () => {
    it("should return the configured daily video limit", async () => {
      const limit = await service.getDailyVideoLimit();
      expect(limit).toBe(10);
    });

    it("should return default limit when config is missing", async () => {
      await prisma.systemConfig.delete({
        where: { key: "DAILY_VIDEO_LIMIT" },
      }).catch(() => {});

      const defaultService = new QuotaService(prisma, 5);
      const limit = await defaultService.getDailyVideoLimit();
      expect(limit).toBe(5);
    });
  });

  describe("getDailyVideoCount", () => {
    it("should return 0 when no videos exist", async () => {
      const count = await service.getDailyVideoCount();
      expect(count).toBe(0);
    });

    it("should count only VIDEO type assets created today", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          status: "PENDING_DESIGN",
          marketingPayload: { test: true },
        },
      });

      await prisma.asset.createMany({
        data: [
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://example.com/1.mp4" },
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://example.com/2.mp4" },
          { campaignTaskId: task.id, type: "IMAGE", storageUrl: "https://example.com/1.jpg" },
        ],
      });

      const count = await service.getDailyVideoCount();
      expect(count).toBe(2);
    });
  });

  describe("checkDailyVideoQuota", () => {
    it("should return true when under limit", async () => {
      const hasQuota = await service.checkDailyVideoQuota();
      expect(hasQuota).toBe(true);
    });

    it("should return false when at limit", async () => {
      await prisma.systemConfig.update({
        where: { key: "DAILY_VIDEO_LIMIT" },
        data: { value: 2 },
      });

      const task = await prisma.campaignTask.create({
        data: {
          status: "PENDING_DESIGN",
          marketingPayload: { test: true },
        },
      });

      await prisma.asset.createMany({
        data: [
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://example.com/1.mp4" },
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://example.com/2.mp4" },
        ],
      });

      const hasQuota = await service.checkDailyVideoQuota();
      expect(hasQuota).toBe(false);
    });
  });

  describe("assertQuotaAvailable", () => {
    it("should not throw when quota is available", async () => {
      await expect(service.assertQuotaAvailable()).resolves.not.toThrow();
    });

    it("should throw QuotaExceededError when quota is exceeded", async () => {
      await prisma.systemConfig.update({
        where: { key: "DAILY_VIDEO_LIMIT" },
        data: { value: 1 },
      });

      const task = await prisma.campaignTask.create({
        data: {
          status: "PENDING_DESIGN",
          marketingPayload: { test: true },
        },
      });

      await prisma.asset.create({
        data: {
          campaignTaskId: task.id,
          type: "VIDEO",
          storageUrl: "https://example.com/1.mp4",
        },
      });

      await expect(service.assertQuotaAvailable()).rejects.toThrow(QuotaExceededError);
    });

    it("should include count and limit in error message", async () => {
      await prisma.systemConfig.update({
        where: { key: "DAILY_VIDEO_LIMIT" },
        data: { value: 2 },
      });

      const task = await prisma.campaignTask.create({
        data: {
          status: "PENDING_DESIGN",
          marketingPayload: { test: true },
        },
      });

      await prisma.asset.createMany({
        data: [
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://example.com/1.mp4" },
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://example.com/2.mp4" },
        ],
      });

      try {
        await service.assertQuotaAvailable();
        expect.fail("Should have thrown");
      } catch (error) {
        expect(error).toBeInstanceOf(QuotaExceededError);
        const quotaError = error as QuotaExceededError;
        expect(quotaError.currentCount).toBe(2);
        expect(quotaError.limit).toBe(2);
        expect(quotaError.message).toContain("2/2");
      }
    });
  });
});
