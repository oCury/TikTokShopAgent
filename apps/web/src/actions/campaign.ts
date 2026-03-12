"use server";

import { prisma } from "@repo/database";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export interface CreateCampaignPayload {
  productName: string;
  sellingPoints: string;
  targetPrice: string;
  productUrl: string;
}

export interface CreateCampaignResult {
  success: boolean;
  taskId?: string;
  error?: string;
}

export async function createCampaign(
  payload: CreateCampaignPayload
): Promise<CreateCampaignResult> {
  try {
    if (!payload.productName || payload.productName.trim().length === 0) {
      return { success: false, error: "Product name is required" };
    }

    if (!payload.sellingPoints || payload.sellingPoints.trim().length === 0) {
      return { success: false, error: "Selling points are required" };
    }

    const price = parseFloat(payload.targetPrice);
    if (isNaN(price) || price <= 0) {
      return { success: false, error: "Invalid target price" };
    }

    const sellingPointsArray = payload.sellingPoints
      .split("\n")
      .map((point) => point.trim())
      .filter((point) => point.length > 0);

    if (sellingPointsArray.length === 0) {
      return { success: false, error: "At least one selling point is required" };
    }

    const researchPayload = {
      trendingProduct: payload.productName.trim(),
      medianPrice: price,
      topHooks: sellingPointsArray,
      targetAudience: "TikTok Shop users",
      manualInput: true,
    };

    const task = await prisma.campaignTask.create({
      data: {
        productUrl: payload.productUrl.trim() || null,
        status: "PENDING_MARKETING",
        researchPayload: researchPayload,
      },
    });

    revalidatePath("/dashboard/approvals");
    revalidatePath("/dashboard");

    return { success: true, taskId: task.id };
  } catch (error) {
    console.error("Failed to create campaign:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to create campaign",
    };
  }
}

export async function createCampaignAndRedirect(
  formData: FormData
): Promise<void> {
  const payload: CreateCampaignPayload = {
    productName: formData.get("productName") as string,
    sellingPoints: formData.get("sellingPoints") as string,
    targetPrice: formData.get("targetPrice") as string,
    productUrl: formData.get("productUrl") as string,
  };

  const result = await createCampaign(payload);

  if (result.success) {
    redirect("/dashboard/approvals");
  }

  throw new Error(result.error || "Failed to create campaign");
}

export async function getCampaigns() {
  const campaigns = await prisma.campaignTask.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      assets: true,
      performanceMetrics: true,
    },
  });

  return campaigns;
}

export async function getAllCampaigns() {
  const campaigns = await prisma.campaignTask.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      assets: true,
      performanceMetrics: true,
    },
  });

  return campaigns;
}

export async function getCampaignById(id: string) {
  const campaign = await prisma.campaignTask.findUnique({
    where: { id },
    include: {
      assets: true,
      performanceMetrics: true,
    },
  });

  return campaign;
}

export interface RetryCampaignResult {
  success: boolean;
  newStatus?: string;
  error?: string;
}

export async function retryCampaign(taskId: string): Promise<RetryCampaignResult> {
  try {
    const task = await prisma.campaignTask.findUnique({
      where: { id: taskId },
    });

    if (!task) {
      return { success: false, error: "Campaign not found" };
    }

    if (task.status !== "FAILED") {
      return { success: false, error: "Only failed campaigns can be retried" };
    }

    const previousStatus = determinePreviousStatus(task);

    const updateData: Record<string, unknown> = {
      status: previousStatus,
    };

    if (hasError(task.designPayload)) {
      updateData.designPayload = null;
    }
    if (hasError(task.publishingPayload)) {
      updateData.publishingPayload = null;
    }

    await prisma.campaignTask.update({
      where: { id: taskId },
      data: updateData as Parameters<typeof prisma.campaignTask.update>[0]["data"],
    });

    revalidatePath("/dashboard");
    revalidatePath("/dashboard/approvals");

    return { success: true, newStatus: previousStatus };
  } catch (error) {
    console.error("Failed to retry campaign:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to retry campaign",
    };
  }
}

function determinePreviousStatus(task: {
  researchPayload: unknown;
  marketingPayload: unknown;
  designPayload: unknown;
}): "PENDING_RESEARCH" | "PENDING_MARKETING" | "PENDING_DESIGN" | "PENDING_APPROVAL" | "PENDING_PUBLISH" {
  if (!task.researchPayload) {
    return "PENDING_RESEARCH";
  }
  if (!task.marketingPayload) {
    return "PENDING_MARKETING";
  }
  if (!task.designPayload || hasError(task.designPayload)) {
    return "PENDING_DESIGN";
  }
  return "PENDING_PUBLISH";
}

function hasError(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  return (payload as Record<string, unknown>).error === true;
}
