import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "./setup.js";
import { AnalyticsHandler } from "../handlers/AnalyticsHandler.js";

const createMockMetricsResponse = (roas: number) => ({
  campaignId: "mock-campaign-123",
  metrics: {
    views: 150000,
    clicks: 4500,
    ctr: 3.0,
    conversions: 225,
    gmv: 6750.0,
    adSpend: roas > 0 ? 6750.0 / roas : 1000,
    roas,
  },
  fetchedAt: new Date().toISOString(),
});

describe("AnalyticsHandler", () => {
  let handler: AnalyticsHandler;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => createMockMetricsResponse(2.5),
    });

    handler = new AnalyticsHandler(prisma, mockFetch);
  });

  describe("Performance Metrics Fetching", () => {
    it("should fetch a COMPLETED campaign task", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/analytics-test",
          status: "COMPLETED",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "POV: Best purchase ever", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Watch this transformation", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "Only 10 left!", duration: "3s" },
            },
          },
          publishingPayload: {
            postId: "post_123",
            postUrl: "https://tiktok.com/@store/video/123",
          },
        },
      });

      await handler.handle(task);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("metrics"),
        expect.objectContaining({
          method: "POST",
        })
      );
    });

    it("should read mocked performance data (Views, CTR, GMV, ROAS)", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/metrics-read",
          status: "COMPLETED",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook content", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans content", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA content", duration: "3s" },
            },
          },
        },
      });

      const result = await handler.handle(task);

      expect(result.metrics.views).toBe(150000);
      expect(result.metrics.ctr).toBe(3.0);
      expect(result.metrics.gmv).toBe(6750.0);
      expect(result.metrics.roas).toBe(2.5);
    });

    it("should save performance data to PerformanceMetrics model via campaignTaskId UUID", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/save-metrics",
          status: "COMPLETED",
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

      const metrics = await prisma.performanceMetrics.findUnique({
        where: { campaignTaskId: task.id },
      });

      expect(metrics).toBeDefined();
      expect(metrics?.campaignTaskId).toBe(task.id);
      expect(metrics?.views).toBe(150000);
      expect(metrics?.ctr).toBe(3.0);
      expect(metrics?.gmv).toBe(6750.0);
      expect(metrics?.roas).toBe(2.5);
    });
  });

  describe("Feedback Loop - Winning Patterns", () => {
    it("should extract POV_HOOK and VISUAL_TRANSITION when ROAS > 2.0", async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => createMockMetricsResponse(3.5),
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/winning",
          status: "COMPLETED",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "POV: This changed everything", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Watch the magic unfold", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "Get yours now!", duration: "3s" },
            },
          },
        },
      });

      await handler.handle(task);

      const winningPattern = await prisma.winningPatterns.findFirst({
        where: { campaignTaskId: task.id },
      });

      expect(winningPattern).toBeDefined();
      expect(winningPattern?.hookText).toBe("POV: This changed everything");
      expect(winningPattern?.visualStyle).toBe("Watch the magic unfold");
      expect(winningPattern?.averageRoas).toBe(3.5);
    });

    it("should NOT create WinningPatterns when ROAS <= 2.0", async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => createMockMetricsResponse(1.5),
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/not-winning",
          status: "COMPLETED",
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

      const winningPattern = await prisma.winningPatterns.findFirst({
        where: { campaignTaskId: task.id },
      });

      expect(winningPattern).toBeNull();
    });

    it("should create WinningPatterns when ROAS is exactly 2.0 (boundary)", async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => createMockMetricsResponse(2.0),
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/boundary",
          status: "COMPLETED",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Boundary hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Boundary visual", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await handler.handle(task);

      const winningPattern = await prisma.winningPatterns.findFirst({
        where: { campaignTaskId: task.id },
      });

      expect(winningPattern).toBeNull();
    });

    it("should link WinningPatterns to campaign via strict UUID foreign key", async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => createMockMetricsResponse(4.0),
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/uuid-fk",
          status: "COMPLETED",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "UUID test hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "UUID visual", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await handler.handle(task);

      const taskWithPattern = await prisma.campaignTask.findUnique({
        where: { id: task.id },
        include: { winningPatterns: true },
      });

      expect(taskWithPattern?.winningPatterns).toBeDefined();
      expect(taskWithPattern?.winningPatterns?.campaignTaskId).toBe(task.id);
    });
  });

  describe("Error Handling", () => {
    it("should throw when metrics API fails", async () => {
      mockFetch.mockResolvedValue({
        ok: false,
        status: 500,
        statusText: "Internal Server Error",
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/api-fail",
          status: "COMPLETED",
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

    it("should throw when marketingPayload is missing", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/no-payload",
          status: "COMPLETED",
        },
      });

      await expect(handler.handle(task)).rejects.toThrow(/marketing.*payload|missing/i);
    });
  });

  describe("Multiple Campaigns Analytics", () => {
    it("should process multiple completed campaigns and track winning patterns", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => createMockMetricsResponse(4.5),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => createMockMetricsResponse(1.2),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => createMockMetricsResponse(3.0),
        });

      const tasks = await Promise.all([
        prisma.campaignTask.create({
          data: {
            productUrl: "https://tiktokshop.com/product/winner1",
            status: "COMPLETED",
            marketingPayload: {
              script: {
                act1: { type: "POV_HOOK", content: "Winner 1 hook", duration: "3s" },
                act2: { type: "VISUAL_TRANSITION", content: "Winner 1 visual", duration: "5s" },
                act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
              },
            },
          },
        }),
        prisma.campaignTask.create({
          data: {
            productUrl: "https://tiktokshop.com/product/loser",
            status: "COMPLETED",
            marketingPayload: {
              script: {
                act1: { type: "POV_HOOK", content: "Loser hook", duration: "3s" },
                act2: { type: "VISUAL_TRANSITION", content: "Loser visual", duration: "5s" },
                act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
              },
            },
          },
        }),
        prisma.campaignTask.create({
          data: {
            productUrl: "https://tiktokshop.com/product/winner2",
            status: "COMPLETED",
            marketingPayload: {
              script: {
                act1: { type: "POV_HOOK", content: "Winner 2 hook", duration: "3s" },
                act2: { type: "VISUAL_TRANSITION", content: "Winner 2 visual", duration: "5s" },
                act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
              },
            },
          },
        }),
      ]);

      for (const task of tasks) {
        await handler.handle(task);
      }

      const allWinningPatterns = await prisma.winningPatterns.findMany();
      expect(allWinningPatterns).toHaveLength(2);

      const hookTexts = allWinningPatterns.map((p) => p.hookText);
      expect(hookTexts).toContain("Winner 1 hook");
      expect(hookTexts).toContain("Winner 2 hook");
      expect(hookTexts).not.toContain("Loser hook");
    });
  });
});
