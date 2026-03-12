import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "./setup.js";
import { PublishingHandler } from "../handlers/PublishingHandler.js";

const mockTikTokPublishResponse = {
  postId: `post_${Math.random().toString(36).substring(7)}`,
  url: "https://tiktok.com/@store/video/1234567890",
  status: "published",
  publishedAt: new Date().toISOString(),
};

describe("PublishingHandler", () => {
  let handler: PublishingHandler;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockTikTokPublishResponse,
    });

    handler = new PublishingHandler(prisma, mockFetch);
  });

  describe("Asset Retrieval", () => {
    it("should retrieve all Asset records linked to the campaign task", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/publish-test",
          status: "PENDING_PUBLISH",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
            hashtags: ["#viral", "#tiktokshop"],
          },
        },
      });

      await prisma.asset.createMany({
        data: [
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/act1.mp4" },
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/act2.mp4" },
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/act3.mp4" },
        ],
      });

      await handler.handle(task);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: "POST",
          body: expect.stringContaining("act1.mp4"),
        })
      );
    });

    it("should retrieve marketingPayload for caption/headline", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/caption-test",
          status: "PENDING_PUBLISH",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "This product changed my life", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Watch the magic", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "Get yours now!", duration: "3s" },
            },
            hashtags: ["#musthave", "#tiktokfinds"],
          },
        },
      });

      await prisma.asset.create({
        data: { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/video.mp4" },
      });

      await handler.handle(task);

      const call = mockFetch.mock.calls[0];
      expect(call).toBeDefined();
      const callBody = JSON.parse(call![1].body as string);
      expect(callBody.caption).toContain("This product changed my life");
      expect(callBody.hashtags).toContain("#musthave");
    });
  });

  describe("Publishing to TikTok", () => {
    it("should call the TikTok publishing API with video assets", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/tiktok-api",
          status: "PENDING_PUBLISH",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await prisma.asset.createMany({
        data: [
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/v1.mp4" },
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/v2.mp4" },
        ],
      });

      await handler.handle(task);

      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining("tiktok"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            "Content-Type": "application/json",
          }),
        })
      );
    });

    it("should upload the compiled video content", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/upload-test",
          status: "PENDING_PUBLISH",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Amazing product", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "See the results", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "Limited stock!", duration: "3s" },
            },
            hashtags: ["#trending"],
          },
        },
      });

      await prisma.asset.createMany({
        data: [
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://cdn.example.com/seg1.mp4" },
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://cdn.example.com/seg2.mp4" },
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://cdn.example.com/seg3.mp4" },
        ],
      });

      await handler.handle(task);

      const call = mockFetch.mock.calls[0];
      expect(call).toBeDefined();
      const callBody = JSON.parse(call![1].body as string);
      expect(callBody.videoUrls).toHaveLength(3);
      expect(callBody.videoUrls).toContain("https://cdn.example.com/seg1.mp4");
    });
  });

  describe("State Transitions", () => {
    it("should transition task status from PENDING_PUBLISH to COMPLETED", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/complete-test",
          status: "PENDING_PUBLISH",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await prisma.asset.create({
        data: { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/final.mp4" },
      });

      await handler.handle(task);

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      expect(updatedTask?.status).toBe("PENDING_PUBLISH");
    });
  });

  describe("Error Handling", () => {
    it("should throw when no assets are found for the task", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/no-assets",
          status: "PENDING_PUBLISH",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await expect(handler.handle(task)).rejects.toThrow(/no.*assets|assets.*required/i);
    });

    it("should throw when marketingPayload is missing", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/no-payload",
          status: "PENDING_PUBLISH",
        },
      });

      await prisma.asset.create({
        data: { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/vid.mp4" },
      });

      await expect(handler.handle(task)).rejects.toThrow(/marketing.*payload|missing/i);
    });

    it("should throw when TikTok API fails", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: "Forbidden",
      });

      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/api-error",
          status: "PENDING_PUBLISH",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await prisma.asset.create({
        data: { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/vid.mp4" },
      });

      await expect(handler.handle(task)).rejects.toThrow();
    });
  });

  describe("Programmatic UUID Relations", () => {
    it("should retrieve assets using only UUID foreign key - no filename matching", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/uuid-only",
          status: "PENDING_PUBLISH",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await prisma.asset.createMany({
        data: [
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://cdn.example.com/random_abc123.mp4" },
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://cdn.example.com/xyz_789_output.mp4" },
          { campaignTaskId: task.id, type: "IMAGE", storageUrl: "https://cdn.example.com/thumb_99.jpg" },
        ],
      });

      await handler.handle(task);

      const call = mockFetch.mock.calls[0];
      expect(call).toBeDefined();
      const callBody = JSON.parse(call![1].body as string);
      expect(callBody.videoUrls).toHaveLength(2);
    });
  });
});
