import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { PrismaClient } from "@prisma/client";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://testuser:testpassword@localhost:5433/tiktokshop_test?schema=public";

describe("Campaign Task State Machine", () => {
  let prisma: PrismaClient;

  beforeAll(async () => {
    prisma = new PrismaClient({
      datasources: {
        db: {
          url: DATABASE_URL,
        },
      },
    });
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  beforeEach(async () => {
    await prisma.asset.deleteMany();
    await prisma.performanceMetrics.deleteMany();
    await prisma.campaignTask.deleteMany();
  });

  describe("CampaignTask Creation", () => {
    it("should create a new campaign task with default status PENDING_RESEARCH", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/123",
        },
      });

      expect(task).toBeDefined();
      expect(task.id).toBeDefined();
      expect(task.status).toBe("PENDING_RESEARCH");
      expect(task.productUrl).toBe("https://example.com/product/123");
      expect(task.createdAt).toBeInstanceOf(Date);
      expect(task.updatedAt).toBeInstanceOf(Date);
    });

    it("should create a campaign task without productUrl (optional field)", async () => {
      const task = await prisma.campaignTask.create({
        data: {},
      });

      expect(task).toBeDefined();
      expect(task.id).toBeDefined();
      expect(task.status).toBe("PENDING_RESEARCH");
      expect(task.productUrl).toBeNull();
    });

    it("should generate a valid UUID for task id", async () => {
      const task = await prisma.campaignTask.create({
        data: {},
      });

      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      expect(task.id).toMatch(uuidRegex);
    });
  });

  describe("CampaignTask State Transitions", () => {
    it("should transition status from PENDING_RESEARCH to PENDING_MARKETING", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/456",
        },
      });

      expect(task.status).toBe("PENDING_RESEARCH");

      const updatedTask = await prisma.campaignTask.update({
        where: { id: task.id },
        data: {
          status: "PENDING_MARKETING",
          researchPayload: {
            competitors: ["competitor1", "competitor2"],
            targetAudience: "18-35 females",
            keywords: ["fashion", "trendy", "affordable"],
          },
        },
      });

      expect(updatedTask.status).toBe("PENDING_MARKETING");
      expect(updatedTask.researchPayload).toBeDefined();
      expect(
        (updatedTask.researchPayload as { competitors: string[] }).competitors
      ).toHaveLength(2);
    });

    it("should transition through full workflow pipeline", async () => {
      const task = await prisma.campaignTask.create({
        data: { productUrl: "https://example.com/product/789" },
      });

      expect(task.status).toBe("PENDING_RESEARCH");

      const afterResearch = await prisma.campaignTask.update({
        where: { id: task.id },
        data: { status: "PENDING_MARKETING" },
      });
      expect(afterResearch.status).toBe("PENDING_MARKETING");

      const afterMarketing = await prisma.campaignTask.update({
        where: { id: task.id },
        data: { status: "PENDING_DESIGN" },
      });
      expect(afterMarketing.status).toBe("PENDING_DESIGN");

      const afterDesign = await prisma.campaignTask.update({
        where: { id: task.id },
        data: { status: "PENDING_PUBLISH" },
      });
      expect(afterDesign.status).toBe("PENDING_PUBLISH");

      const afterPublish = await prisma.campaignTask.update({
        where: { id: task.id },
        data: { status: "COMPLETED" },
      });
      expect(afterPublish.status).toBe("COMPLETED");
    });

    it("should allow marking a task as FAILED", async () => {
      const task = await prisma.campaignTask.create({
        data: { productUrl: "https://example.com/product/fail" },
      });

      const failedTask = await prisma.campaignTask.update({
        where: { id: task.id },
        data: { status: "FAILED" },
      });

      expect(failedTask.status).toBe("FAILED");
    });
  });

  describe("Asset Relations via UUID Foreign Keys", () => {
    it("should create multiple assets linked to a campaign task using UUID", async () => {
      const task = await prisma.campaignTask.create({
        data: { productUrl: "https://example.com/product/media" },
      });

      const imageAsset = await prisma.asset.create({
        data: {
          campaignTaskId: task.id,
          type: "IMAGE",
          storageUrl: "https://storage.example.com/images/abc123.jpg",
        },
      });

      const videoAsset = await prisma.asset.create({
        data: {
          campaignTaskId: task.id,
          type: "VIDEO",
          storageUrl: "https://storage.example.com/videos/xyz789.mp4",
        },
      });

      expect(imageAsset.campaignTaskId).toBe(task.id);
      expect(videoAsset.campaignTaskId).toBe(task.id);
      expect(imageAsset.type).toBe("IMAGE");
      expect(videoAsset.type).toBe("VIDEO");
    });

    it("should retrieve campaign task with all related assets using programmatic UUID relation", async () => {
      const task = await prisma.campaignTask.create({
        data: { productUrl: "https://example.com/product/with-assets" },
      });

      await prisma.asset.createMany({
        data: [
          {
            campaignTaskId: task.id,
            type: "IMAGE",
            storageUrl: "https://storage.example.com/img1.jpg",
          },
          {
            campaignTaskId: task.id,
            type: "IMAGE",
            storageUrl: "https://storage.example.com/img2.jpg",
          },
          {
            campaignTaskId: task.id,
            type: "VIDEO",
            storageUrl: "https://storage.example.com/vid1.mp4",
          },
        ],
      });

      const taskWithAssets = await prisma.campaignTask.findUnique({
        where: { id: task.id },
        include: { assets: true },
      });

      expect(taskWithAssets).toBeDefined();
      expect(taskWithAssets!.assets).toHaveLength(3);
      expect(taskWithAssets!.assets.filter((a) => a.type === "IMAGE")).toHaveLength(2);
      expect(taskWithAssets!.assets.filter((a) => a.type === "VIDEO")).toHaveLength(1);
    });

    it("should enforce referential integrity - asset must reference valid task UUID", async () => {
      const fakeUuid = "00000000-0000-0000-0000-000000000000";

      await expect(
        prisma.asset.create({
          data: {
            campaignTaskId: fakeUuid,
            type: "IMAGE",
            storageUrl: "https://storage.example.com/orphan.jpg",
          },
        })
      ).rejects.toThrow();
    });

    it("should support AUDIO asset type", async () => {
      const task = await prisma.campaignTask.create({
        data: {},
      });

      const audioAsset = await prisma.asset.create({
        data: {
          campaignTaskId: task.id,
          type: "AUDIO",
          storageUrl: "https://storage.example.com/audio/background.mp3",
        },
      });

      expect(audioAsset.type).toBe("AUDIO");
    });
  });

  describe("PerformanceMetrics Relations", () => {
    it("should create performance metrics linked to a campaign task", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://example.com/product/metrics",
          status: "COMPLETED",
        },
      });

      const metrics = await prisma.performanceMetrics.create({
        data: {
          campaignTaskId: task.id,
          views: 15000,
          ctr: 3.5,
          gmv: 2500.75,
          roas: 4.2,
        },
      });

      expect(metrics.campaignTaskId).toBe(task.id);
      expect(metrics.views).toBe(15000);
      expect(metrics.ctr).toBe(3.5);
      expect(metrics.gmv).toBe(2500.75);
      expect(metrics.roas).toBe(4.2);
    });

    it("should retrieve campaign task with performance metrics", async () => {
      const task = await prisma.campaignTask.create({
        data: { status: "COMPLETED" },
      });

      await prisma.performanceMetrics.create({
        data: {
          campaignTaskId: task.id,
          views: 50000,
          ctr: 5.2,
          gmv: 10000.0,
          roas: 6.8,
        },
      });

      const taskWithMetrics = await prisma.campaignTask.findUnique({
        where: { id: task.id },
        include: { performanceMetrics: true },
      });

      expect(taskWithMetrics).toBeDefined();
      expect(taskWithMetrics!.performanceMetrics).toBeDefined();
      expect(taskWithMetrics!.performanceMetrics!.views).toBe(50000);
    });
  });
});
