"use server";

import { prisma } from "@repo/database";
import { revalidatePath } from "next/cache";
import type { CampaignTask, Asset } from "@prisma/client";

export interface PendingApprovalTask extends CampaignTask {
  assets: Asset[];
}

export interface MarketingPayload {
  script: {
    act1: { type: string; content: string; duration: string };
    act2: { type: string; content: string; duration: string };
    act3: { type: string; content: string; duration: string };
  };
  caption?: string;
  hashtags?: string[];
}

export interface ApprovalActionResult {
  success: boolean;
  taskId: string;
  newStatus: "PENDING_PUBLISH" | "FAILED";
  message: string;
  error?: string;
}

export async function getPendingApprovals(): Promise<PendingApprovalTask[]> {
  try {
    const tasks = await prisma.campaignTask.findMany({
      where: { status: "PENDING_APPROVAL" },
      orderBy: { createdAt: "asc" },
      include: {
        assets: true,
      },
    });

    return tasks;
  } catch (error) {
    console.error("Failed to fetch pending approvals:", error);
    return [];
  }
}

export async function submitApproval(
  taskId: string,
  approved: boolean,
  feedback?: string
): Promise<ApprovalActionResult> {
  try {
    const task = await prisma.campaignTask.findUnique({
      where: { id: taskId },
    });

    if (!task) {
      return {
        success: false,
        taskId,
        newStatus: "FAILED",
        message: "Task not found",
        error: `Task with ID ${taskId} does not exist`,
      };
    }

    if (task.status !== "PENDING_APPROVAL") {
      return {
        success: false,
        taskId,
        newStatus: "FAILED",
        message: "Invalid task status",
        error: `Task is not in PENDING_APPROVAL status. Current status: ${task.status}`,
      };
    }

    const designPayload = (task.designPayload as Record<string, unknown>) || {};

    if (approved) {
      await prisma.campaignTask.update({
        where: { id: taskId },
        data: {
          status: "PENDING_PUBLISH",
          designPayload: {
            ...designPayload,
            approved: true,
            approvedAt: new Date().toISOString(),
          },
        },
      });

      revalidatePath("/dashboard/approvals");

      return {
        success: true,
        taskId,
        newStatus: "PENDING_PUBLISH",
        message: "Task approved and moved to publishing queue",
      };
    } else {
      const errorMessage = feedback
        ? `Approval Rejected: ${feedback}`
        : "Approval Rejected";

      await prisma.campaignTask.update({
        where: { id: taskId },
        data: {
          status: "FAILED",
          designPayload: {
            ...designPayload,
            error: true,
            errorMessage,
            rejectedAt: new Date().toISOString(),
          },
        },
      });

      revalidatePath("/dashboard/approvals");

      return {
        success: true,
        taskId,
        newStatus: "FAILED",
        message: errorMessage,
      };
    }
  } catch (error) {
    console.error("Failed to process approval:", error);
    return {
      success: false,
      taskId,
      newStatus: "FAILED",
      message: "Failed to process approval",
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}
