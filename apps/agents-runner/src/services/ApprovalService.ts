import type { PrismaClient, CampaignTask } from "@prisma/client";

export interface ApprovalResult {
  success: boolean;
  taskId: string;
  productUrl: string | null;
  newStatus: "PENDING_PUBLISH" | "FAILED";
  message: string;
}

export class ApprovalService {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async processApproval(
    campaignTaskId: string,
    approved: boolean,
    feedback?: string,
    approvedBy?: string
  ): Promise<ApprovalResult> {
    const task = await this.prisma.campaignTask.findUnique({
      where: { id: campaignTaskId },
    });

    if (!task) {
      throw new Error(`Task not found: ${campaignTaskId}`);
    }

    if (task.status !== "PENDING_APPROVAL") {
      throw new Error(
        `Task is not in PENDING_APPROVAL status. Current status: ${task.status}`
      );
    }

    if (approved) {
      return this.approveTask(task, approvedBy);
    } else {
      return this.rejectTask(task, feedback, approvedBy);
    }
  }

  private async approveTask(
    task: CampaignTask,
    approvedBy?: string
  ): Promise<ApprovalResult> {
    const designPayload = (task.designPayload as Record<string, unknown>) || {};

    await this.prisma.campaignTask.update({
      where: { id: task.id },
      data: {
        status: "PENDING_PUBLISH",
        designPayload: {
          ...designPayload,
          approved: true,
          approvedAt: new Date().toISOString(),
          approvedBy: approvedBy || null,
        },
      },
    });

    return {
      success: true,
      taskId: task.id,
      productUrl: task.productUrl,
      newStatus: "PENDING_PUBLISH",
      message: "Task approved and moved to publishing queue",
    };
  }

  private async rejectTask(
    task: CampaignTask,
    feedback?: string,
    rejectedBy?: string
  ): Promise<ApprovalResult> {
    const designPayload = (task.designPayload as Record<string, unknown>) || {};
    const errorMessage = feedback
      ? `Approval Rejected: ${feedback}`
      : "Approval Rejected";

    await this.prisma.campaignTask.update({
      where: { id: task.id },
      data: {
        status: "FAILED",
        designPayload: {
          ...designPayload,
          error: true,
          errorMessage,
          rejectedAt: new Date().toISOString(),
          rejectedBy: rejectedBy || null,
        },
      },
    });

    return {
      success: true,
      taskId: task.id,
      productUrl: task.productUrl,
      newStatus: "FAILED",
      message: errorMessage,
    };
  }

  async getTasksPendingApproval(): Promise<CampaignTask[]> {
    return this.prisma.campaignTask.findMany({
      where: { status: "PENDING_APPROVAL" },
      orderBy: { createdAt: "asc" },
      include: {
        assets: true,
      },
    });
  }

  async getTaskWithAssets(campaignTaskId: string): Promise<CampaignTask | null> {
    return this.prisma.campaignTask.findUnique({
      where: { id: campaignTaskId },
      include: {
        assets: true,
      },
    });
  }
}
