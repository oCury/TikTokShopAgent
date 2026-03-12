import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "./setup.js";
import { ResearchHandler } from "../handlers/ResearchHandler.js";

const mockKalodataResponse = {
  trendingProduct: "LED Strip Lights",
  medianPrice: 15.99,
  topHooks: [
    "POV: Your room finally has the vibe",
    "Wait until you see this transformation",
    "The algorithm made me buy this",
  ],
  competitors: [
    { name: "BrandA", price: 12.99 },
    { name: "BrandB", price: 18.99 },
  ],
  targetAudience: "18-34 Gen Z homeowners",
};

describe("ResearchHandler", () => {
  let handler: ResearchHandler;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockKalodataResponse,
    });

    handler = new ResearchHandler(prisma, mockFetch);
  });

  describe("External API Integration (Mocked)", () => {
    it("should call the external research API with the product URL", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/led-lights-123",
          status: "PENDING_RESEARCH",
        },
      });

      await handler.handle(task);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("research"),
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining(task.productUrl!),
        })
      );
    });

    it("should extract and return JSON payload with trendingProduct, medianPrice, and topHooks", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/trending-item",
          status: "PENDING_RESEARCH",
        },
      });

      const result = await handler.handle(task);

      expect(result).toMatchObject({
        trendingProduct: expect.any(String),
        medianPrice: expect.any(Number),
        topHooks: expect.any(Array),
      });

      expect(result.trendingProduct).toBe("LED Strip Lights");
      expect(result.medianPrice).toBe(15.99);
      expect(result.topHooks).toHaveLength(3);
    });

    it("should save the research payload to the database", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/save-test",
          status: "PENDING_RESEARCH",
        },
      });

      await handler.handle(task);

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      expect(updatedTask?.researchPayload).toMatchObject({
        trendingProduct: "LED Strip Lights",
        medianPrice: 15.99,
        topHooks: expect.any(Array),
      });
    });
  });

  describe("Error Handling", () => {
    it("should throw an error when API returns non-OK response", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: "Internal Server Error",
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/api-error",
          status: "PENDING_RESEARCH",
        },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });

    it("should throw an error when API times out", async () => {
      mockFetch.mockRejectedValueOnce(new Error("API timeout"));

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/timeout",
          status: "PENDING_RESEARCH",
        },
      });

      await expect(handler.handle(task)).rejects.toThrow("API timeout");
    });

    it("should throw an error when response is missing required fields", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          trendingProduct: "Incomplete Data",
        }),
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/incomplete",
          status: "PENDING_RESEARCH",
        },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });
  });

  describe("Data Validation", () => {
    it("should validate that medianPrice is a positive number", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          trendingProduct: "Test Product",
          medianPrice: -5.99,
          topHooks: ["Hook"],
        }),
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/negative-price",
          status: "PENDING_RESEARCH",
        },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });

    it("should validate that topHooks is a non-empty array", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          trendingProduct: "Test Product",
          medianPrice: 19.99,
          topHooks: [],
        }),
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/empty-hooks",
          status: "PENDING_RESEARCH",
        },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });
  });
});
