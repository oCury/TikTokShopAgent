import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "./setup.js";
import { MarketingHandler } from "../handlers/MarketingHandler.js";

const mockOpenAIResponse = {
  choices: [
    {
      message: {
        content: JSON.stringify({
          script: {
            act1: {
              type: "POV_HOOK",
              content: "POV: You just found the secret to glowing skin",
              duration: "3s",
            },
            act2: {
              type: "VISUAL_TRANSITION",
              content: "Watch this transformation in real-time",
              duration: "5s",
            },
            act3: {
              type: "SCARCITY_CTA",
              content: "Only 47 left in stock - link in bio before it's gone!",
              duration: "3s",
            },
          },
          hashtags: ["#tiktokmademebuyit", "#skincare", "#glowup"],
          estimatedEngagement: "high",
        }),
      },
    },
  ],
};

describe("MarketingHandler", () => {
  let handler: MarketingHandler;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockOpenAIResponse,
    });

    handler = new MarketingHandler(prisma, mockFetch);
  });

  describe("OpenAI API Integration (Mocked)", () => {
    it("should call OpenAI API with the research payload context", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/skincare",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Vitamin C Serum",
            medianPrice: 24.99,
            topHooks: ["POV: Your skin after one week"],
          },
        },
      });

      await handler.handle(task);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("openai"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "Content-Type": "application/json",
          }),
          body: expect.stringContaining("Vitamin C Serum"),
        })
      );
    });

    it("should read researchPayload and generate a 3-act script", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/test-script",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Face Mask",
            medianPrice: 12.99,
            topHooks: ["This mask changed everything"],
          },
        },
      });

      const result = await handler.handle(task);

      expect(result).toHaveProperty("script");
      expect(result.script).toHaveProperty("act1");
      expect(result.script).toHaveProperty("act2");
      expect(result.script).toHaveProperty("act3");
    });

    it("should generate Act 1 as POV hook", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/act1-test",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "LED Mirror",
            medianPrice: 34.99,
            topHooks: ["Wait until you see this"],
          },
        },
      });

      const result = await handler.handle(task);

      expect(result.script.act1.type).toBe("POV_HOOK");
      expect(result.script.act1.content).toBeDefined();
      expect(result.script.act1.duration).toBeDefined();
    });

    it("should generate Act 2 as visual transition", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/act2-test",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Room Decor",
            medianPrice: 19.99,
            topHooks: ["Room transformation"],
          },
        },
      });

      const result = await handler.handle(task);

      expect(result.script.act2.type).toBe("VISUAL_TRANSITION");
      expect(result.script.act2.content).toBeDefined();
    });

    it("should generate Act 3 as scarcity CTA", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/act3-test",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Wireless Charger",
            medianPrice: 14.99,
            topHooks: ["Why didn't I get this sooner"],
          },
        },
      });

      const result = await handler.handle(task);

      expect(result.script.act3.type).toBe("SCARCITY_CTA");
      expect(result.script.act3.content).toMatch(/stock|limited|bio|now/i);
    });

    it("should save marketingPayload to the database", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/save-marketing",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Phone Stand",
            medianPrice: 9.99,
            topHooks: ["Best purchase this year"],
          },
        },
      });

      await handler.handle(task);

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      expect(updatedTask?.marketingPayload).toMatchObject({
        script: expect.objectContaining({
          act1: expect.any(Object),
          act2: expect.any(Object),
          act3: expect.any(Object),
        }),
      });
    });
  });

  describe("Error Handling", () => {
    it("should throw when researchPayload is missing", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/no-research",
          status: "PENDING_MARKETING",
        },
      });

      await expect(handler.handle(task)).rejects.toThrow(
        /research.*payload|missing/i
      );
    });

    it("should throw when OpenAI API fails", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: "Too Many Requests",
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/api-limit",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Test",
            medianPrice: 10,
            topHooks: ["Hook"],
          },
        },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });

    it("should throw when OpenAI response is malformed", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: "This is not valid JSON",
              },
            },
          ],
        }),
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/bad-response",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Test",
            medianPrice: 10,
            topHooks: ["Hook"],
          },
        },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });
  });

  describe("Script Validation", () => {
    it("should validate that all 3 acts are present in the script", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  script: {
                    act1: { type: "POV_HOOK", content: "Test", duration: "3s" },
                  },
                }),
              },
            },
          ],
        }),
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/missing-acts",
          status: "PENDING_MARKETING",
          researchPayload: {
            trendingProduct: "Test",
            medianPrice: 10,
            topHooks: ["Hook"],
          },
        },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });
  });
});
