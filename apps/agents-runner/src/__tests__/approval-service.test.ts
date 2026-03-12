import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "./setup.js";
import { ApprovalService } from "../services/ApprovalService.js";

describe("ApprovalService", () => {
  let service: ApprovalService;

  beforeEach(() => {
    service = new ApprovalService(prisma);
  });

  describe("Approval Workflow", () => {
    it("should transition task from PENDING_APPROVAL to PENDING_PUBLISH when approved", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/approval-test",
          status: "PENDING_APPROVAL",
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
          { campaignTaskId: task.id, type: "VIDEO", storageUrl: "https://storage.example.com/v3.mp4" },
        ],
      });

      const result = await service.processApproval(task.id, true);

      expect(result.success).toBe(true);
      expect(result.newStatus).toBe("PENDING_PUBLISH");

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      expect(updatedTask?.status).toBe("PENDING_PUBLISH");
    });

    it("should transition task from PENDING_APPROVAL to FAILED when rejected", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/rejection-test",
          status: "PENDING_APPROVAL",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      const result = await service.processApproval(task.id, false);

      expect(result.success).toBe(true);
      expect(result.newStatus).toBe("FAILED");

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      expect(updatedTask?.status).toBe("FAILED");
    });

    it("should log 'Approval Rejected' message when rejected", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/rejection-log",
          status: "PENDING_APPROVAL",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await service.processApproval(task.id, false);

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      const designPayload = updatedTask?.designPayload as Record<string, unknown>;
      expect(designPayload?.error).toBe(true);
      expect(designPayload?.errorMessage).toContain("Approval Rejected");
    });
  });

  describe("Error Handling", () => {
    it("should throw error when task does not exist", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";

      await expect(service.processApproval(fakeId, true)).rejects.toThrow(/not found/i);
    });

    it("should throw error when task is not in PENDING_APPROVAL status", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/wrong-status",
          status: "PENDING_RESEARCH",
        },
      });

      await expect(service.processApproval(task.id, true)).rejects.toThrow(/not.*pending.*approval/i);
    });

    it("should throw error when task is already COMPLETED", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/completed",
          status: "COMPLETED",
        },
      });

      await expect(service.processApproval(task.id, true)).rejects.toThrow(/not.*pending.*approval/i);
    });
  });

  describe("Approval with Feedback", () => {
    it("should accept optional feedback message on rejection", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/feedback",
          status: "PENDING_APPROVAL",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await service.processApproval(task.id, false, "Video quality too low");

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      const designPayload = updatedTask?.designPayload as Record<string, unknown>;
      expect(designPayload?.errorMessage).toContain("Video quality too low");
    });

    it("should record approver information when provided", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/approver",
          status: "PENDING_APPROVAL",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      await service.processApproval(task.id, true, undefined, "user@example.com");

      const updatedTask = await prisma.campaignTask.findUnique({
        where: { id: task.id },
      });

      const designPayload = updatedTask?.designPayload as Record<string, unknown>;
      expect(designPayload?.approvedBy).toBe("user@example.com");
    });
  });

  describe("Task Retrieval", () => {
    it("should return task details along with approval result", async () => {
      const task = await prisma.campaignTask.create({
        data: {
          productUrl: "https://tiktokshop.com/product/details",
          status: "PENDING_APPROVAL",
          marketingPayload: {
            script: {
              act1: { type: "POV_HOOK", content: "Hook", duration: "3s" },
              act2: { type: "VISUAL_TRANSITION", content: "Trans", duration: "5s" },
              act3: { type: "SCARCITY_CTA", content: "CTA", duration: "3s" },
            },
          },
        },
      });

      const result = await service.processApproval(task.id, true);

      expect(result.taskId).toBe(task.id);
      expect(result.productUrl).toBe("https://tiktokshop.com/product/details");
    });

    it("should be able to fetch tasks pending approval", async () => {
      await prisma.campaignTask.createMany({
        data: [
          { productUrl: "https://tiktokshop.com/product/pending1", status: "PENDING_APPROVAL" },
          { productUrl: "https://tiktokshop.com/product/pending2", status: "PENDING_APPROVAL" },
          { productUrl: "https://tiktokshop.com/product/other", status: "PENDING_RESEARCH" },
        ],
      });

      const pendingTasks = await service.getTasksPendingApproval();

      expect(pendingTasks).toHaveLength(2);
      expect(pendingTasks.every((t) => t.status === "PENDING_APPROVAL")).toBe(true);
    });
  });
});
