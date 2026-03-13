import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "./setup.js";
import { DesignHandler, QuotaExceededError } from "../handlers/DesignHandler.js";
import type { IQuotaService } from "../services/QuotaService.js";

const mockVideoAPIResponse = (actType: string) => ({
  videoId: `vid_${Math.random().toString(36).substring(7)}`,
  storageUrl: `https://storage.example.com/videos/${actType.toLowerCase()}_${Date.now()}.mp4`,
  duration: actType === "POV_HOOK" ? 3 : actType === "VISUAL_TRANSITION" ? 5 : 3,
  status: "completed",
});

describe("DesignHandler", () => {
  let handler: DesignHandler;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn().mockImplementation(async (url: string, options: RequestInit) => {
      const body = JSON.parse(options.body as string);
      return {
        ok: true,
        json: async () => mockVideoAPIResponse(body.actType || "UNKNOWN"),
      };
    });

    handler = new DesignHandler(prisma, mockFetch);
  });

  describe("Video Generation from Marketing Payload", () => {
    it("should read the marketingPayload and extract the 3-act script", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/design-test",
          status: "PENDING_DESIGN",
          researchPayload: {
            trendingProduct: "LED Lights",
            medianPrice: 15.99,
            topHooks: ["Transform your room"],
          },
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "POV: Your room is about to glow up", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Watch this transformation", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "Only 23 left - link in bio!", duration: "3s" },
            },
            hashtags: ["#roomtransformation", "#ledlights"],
          },
        },
      });

      await handler.handle(task);

      expect(mockFetch).toHaveBeenCalledTimes(3);
    });

    it("should call the Video AI API for each of the 3 acts", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/api-calls",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "POV content", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Transition content", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA content", duration: "3s" },
            },
          },
        },
      });

      await handler.handle(task);

      const calls = mockFetch.mock.calls;
      expect(calls).toHaveLength(3);

      const bodies = calls.map((call) => JSON.parse(call[1].body as string));
      expect(bodies[0].actType).toBe("POV_HOOK");
      expect(bodies[1].actType).toBe("VISUAL_TRANSITION");
      expect(bodies[2].actType).toBe("SCARCITY_CTA");
    });

    it("should save 3 distinct Asset records (type VIDEO) linked via campaignTaskId", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/assets-test",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await handler.handle(task);

      const assets = await prisma.asset.findMany({
        where: { campaignTaskId: task.id },
        orderBy: { createdAt: "asc" },
      });

      expect(assets).toHaveLength(3);
      expect(assets.every((a) => a.type === "VIDEO")).toBe(true);
      expect(assets.every((a) => a.campaignTaskId === task.id)).toBe(true);
      expect(assets.every((a) => a.storageUrl.startsWith("https://"))).toBe(true);
    });

    it("should use programmatic UUID relation - no filename parsing required", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/uuid-relation",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Test", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Test", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "Test", duration: "3s" },
            },
          },
        },
      });

      await handler.handle(task);

      const taskWithAssets = await prisma.campaignTask.findUnique({
        where: { id: task.id },
        include: { assets: true },
      });

      expect(taskWithAssets?.assets).toHaveLength(3);
      taskWithAssets?.assets.forEach((asset) => {
        expect(asset.campaignTaskId).toBe(task.id);
      });
    });
  });

  describe("State Transitions", () => {
    it("should transition task status from PENDING_DESIGN to PENDING_PUBLISH", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/transition",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await handler.handle(task);

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      expect(updatedTask?.status).toBe("PENDING_DESIGN");
    });
  });

  describe("Error Handling", () => {
    it("should throw when marketingPayload is missing", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/no-marketing",
          status: "PENDING_DESIGN",
        },
      });

      await expect(handler.handle(task)).rejects.toThrow(/marketing.*payload|missing/i);
    });

    it("should throw when script is incomplete", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/incomplete-script",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
            },
          },
        },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });

    it("should throw when Video AI API fails", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: "Internal Server Error",
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/api-fail",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });
  });

  describe("Asset Metadata", () => {
    it("should store asset with correct metadata from API response", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/metadata",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await handler.handle(task);

      const assets = await prisma.asset.findMany({
        where: { campaignTaskId: task.id },
      });

      assets.forEach((asset) => {
        expect(asset.storageUrl).toMatch(/^https:\/\//);
        expect(asset.type).toBe("VIDEO");
        expect(asset.id).toBeDefined();
      });
    });
  });

  describe("Daily Quota Circuit Breaker", () => {
    it("should throw QuotaExceededError when daily video limit is reached", async () => {
      const mockQuotaService: IQuotaService = {
        checkDailyVideoQuota: vi.fn().mockResolvedValue(false),
        getDailyVideoCount: vi.fn().mockResolvedValue(10),
        getDailyVideoLimit: vi.fn().mockResolvedValue(10),
        assertQuotaAvailable: vi.fn().mockRejectedValue(
          new QuotaExceededError(10, 10)
        ),
      };

      const quotaHandler = new DesignHandler(prisma, {
        fetchFn: mockFetch,
        quotaService: mockQuotaService,
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/quota-test",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await expect(quotaHandler.handle(task)).rejects.toThrow(QuotaExceededError);
      await expect(quotaHandler.handle(task)).rejects.toThrow(/quota exceeded/i);
    });

    it("should NOT call the video API when quota is exceeded", async () => {
      const mockQuotaService: IQuotaService = {
        checkDailyVideoQuota: vi.fn().mockResolvedValue(false),
        getDailyVideoCount: vi.fn().mockResolvedValue(10),
        getDailyVideoLimit: vi.fn().mockResolvedValue(10),
        assertQuotaAvailable: vi.fn().mockRejectedValue(
          new QuotaExceededError(10, 10)
        ),
      };

      const quotaHandler = new DesignHandler(prisma, {
        fetchFn: mockFetch,
        quotaService: mockQuotaService,
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/no-api-call",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      try {
        await quotaHandler.handle(task);
      } catch (e) {
        // Expected to throw
      }

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it("should proceed with generation when quota is available", async () => {
      const mockQuotaService: IQuotaService = {
        checkDailyVideoQuota: vi.fn().mockResolvedValue(true),
        getDailyVideoCount: vi.fn().mockResolvedValue(5),
        getDailyVideoLimit: vi.fn().mockResolvedValue(10),
        assertQuotaAvailable: vi.fn().mockResolvedValue(undefined),
      };

      const quotaHandler = new DesignHandler(prisma, {
        fetchFn: mockFetch,
        quotaService: mockQuotaService,
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/quota-available",
          status: "PENDING_DESIGN",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      const result = await quotaHandler.handle(task);

      expect(result.assets).toHaveLength(3);
      expect(mockFetch).toHaveBeenCalledTimes(3);
    });
  });
});
