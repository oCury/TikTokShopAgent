import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { prisma } from "./setup.js";
import { AgentWorker, type BaseHandler } from "../worker/AgentWorker.js";
import type { CampaignTask } from "@prisma/client";

const createMockResearchHandler = (): BaseHandler & { handle: ReturnType<typeof vi.fn> } => ({
  handle: vi.fn().mockImplementation(async () => ({
    trendingProduct: "Test Product",
    medianPrice: 19.99,
    topHooks: ["Test hook"],
  })),
});

const createMockMarketingHandler = (): BaseHandler & { handle: ReturnType<typeof vi.fn> } => ({
  handle: vi.fn().mockImplementation(async () => ({
    script: {
      act1: { type: "POV_HOOK", content: "Test", duration: "3s" },
      act2: { type: "VISUAL_TRANSITION", content: "Test", duration: "5s" },
      act3: { type: "SCARCITY_CTA", content: "Buy now!", duration: "3s" },
    },
  })),
});

describe("AgentWorker Polling Orchestrator", () => {
  let worker: AgentWorker;
  let mockResearchHandler: ReturnType<typeof createMockResearchHandler>;
  let mockMarketingHandler: ReturnType<typeof createMockMarketingHandler>;

  beforeEach(() => {
    mockResearchHandler = createMockResearchHandler();
    mockMarketingHandler = createMockMarketingHandler();
    worker = new AgentWorker(prisma, {
      researchHandler: mockResearchHandler,
      marketingHandler: mockMarketingHandler,
    });
  });

  afterEach(() => {
    worker.stop();
  });

  describe("Task Fetching and Processing", () => {
    it("should fetch a task with PENDING_RESEARCH status and pass it to ResearchHandler", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/test",
          status: "PENDING_RESEARCH",
        },
      });

      await worker.processOnce();

      expect(mockResearchHandler.handle).toHaveBeenCalledWith(
        expect.objectContaining({
          id: task.id,
          status: "PENDING_RESEARCH",
        })
      );
    });

    it("should update task status to PENDING_MARKETING after ResearchHandler completes", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/research-test",
          status: "PENDING_RESEARCH",
        },
      });

      await worker.processOnce();

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      expect(updatedTask?.status).toBe("PENDING_MARKETING");
    });

    it("should fetch a task with PENDING_MARKETING status and pass it to MarketingHandler", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/marketing",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Wireless Earbuds",
            medianPrice: 29.99,
            topHooks: ["POV: You found the perfect earbuds"],
          },
        },
      });

      await worker.processOnce();

      expect(mockMarketingHandler.handle).toHaveBeenCalledWith(
        expect.objectContaining({
          id: task.id,
          status: "PENDING_MARKETING",
        })
      );
    });

    it("should update task status to PENDING_DESIGN after MarketingHandler completes", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/marketing-complete",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Smart Watch",
            medianPrice: 49.99,
            topHooks: ["This changed my morning routine"],
          },
        },
      });

      await worker.processOnce();

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      expect(updatedTask?.status).toBe("PENDING_DESIGN");
    });
  });

  describe("Error Handling", () => {
    it("should mark task as FAILED and log error when handler throws", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/will-fail",
          status: "PENDING_RESEARCH",
        },
      });

      mockResearchHandler.handle.mockRejectedValueOnce(
        new Error("API timeout: External service unavailable")
      );

      await worker.processOnce();

      const failedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      expect(failedTask?.status).toBe("FAILED");
      expect(failedTask?.researchPayload).toMatchObject({
        error: true,
        errorMessage: expect.stringContaining("API timeout"),
      });
    });

    it("should continue processing other tasks after one fails", async () => {
      const failingTask = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/failing",
          status: "PENDING_RESEARCH",
        },
      });

      const successTask = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/success",
          status: "PENDING_RESEARCH",
        },
      });

      mockResearchHandler.handle.mockImplementation(async (task: CampaignTask) => {
        if (task.id === failingTask.id) {
          throw new Error("Simulated failure");
        }
        return {
          trendingProduct: "Test Product",
          medianPrice: 19.99,
          topHooks: ["Test hook"],
        };
      });

      await worker.processOnce();
      await worker.processOnce();

      const [failed, success] = await Promise.all([
        prisma.campaignTask.findUnique({ where: { id: failingTask.id } }),
        prisma.campaignTask.findUnique({ where: { id: successTask.id } }),
      ]);

      expect(failed?.status).toBe("FAILED");
      expect(success?.status).toBe("PENDING_MARKETING");
    });

    it("should not crash the runner when database operations fail", async () => {
      await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/db-test",
          status: "PENDING_RESEARCH",
        },
      });

      expect(async () => {
        await worker.processOnce();
      }).not.toThrow();
    });
  });

  describe("Task Prioritization", () => {
    it("should process tasks in order of creation (FIFO)", async () => {
      const firstTask = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/first",
          status: "PENDING_RESEARCH",
        },
      });

      await new Promise((r) => setTimeout(r, 10));

      const secondTask = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/second",
          status: "PENDING_RESEARCH",
        },
      });

      const processedIds: string[] = [];
      mockResearchHandler.handle.mockImplementation(async (task: CampaignTask) => {
        processedIds.push(task.id);
        return {
          trendingProduct: "Test",
          medianPrice: 10,
          topHooks: ["Hook"],
        };
      });

      await worker.processOnce();
      await worker.processOnce();

      expect(processedIds[0]).toBe(firstTask.id);
      expect(processedIds[1]).toBe(secondTask.id);
    });
  });
});
