"use server";

import { prisma } from "@repo/database";

export interface WinningPattern {
  id: string;
  campaignTaskId: string;
  hookText: string;
  visualStyle: string;
  averageRoas: number;
  createdAt: Date;
}

export async function getWinningPatterns(): Promise<WinningPattern[]> {
  const patterns = await prisma.winningPatterns.findMany({
    orderBy: { averageRoas: "desc" },
  });

  return patterns;
}

export interface AnalyticsSummary {
  totalCampaigns: number;
  completedCampaigns: number;
  failedCampaigns: number;
  pendingCampaigns: number;
  averageRoas: number;
  totalViews: number;
  totalGmv: number;
  winningPatternsCount: number;
}

export async function getAnalyticsSummary(): Promise<AnalyticsSummary> {
  const [
    totalCampaigns,
    completedCampaigns,
    failedCampaigns,
    pendingCampaigns,
    metricsAgg,
    winningPatternsCount,
  ] = await Promise.all([
    prisma.campaignTask.count(),
    prisma.campaignTask.count({ where: { status: "COMPLETED" } }),
    prisma.campaignTask.count({ where: { status: "FAILED" } }),
    prisma.campaignTask.count({
      where: {
        status: {
          in: [
            "PENDING_RESEARCH",
            "PENDING_MARKETING",
            "PENDING_DESIGN",
            "PENDING_APPROVAL",
            "PENDING_PUBLISH",
          ],
        },
      },
    }),
    prisma.performanceMetrics.aggregate({
      _avg: { roas: true },
      _sum: { views: true, gmv: true },
    }),
    prisma.winningPatterns.count(),
  ]);

  return {
    totalCampaigns,
    completedCampaigns,
    failedCampaigns,
    pendingCampaigns,
    averageRoas: metricsAgg._avg.roas || 0,
    totalViews: metricsAgg._sum.views || 0,
    totalGmv: metricsAgg._sum.gmv || 0,
    winningPatternsCount,
  };
}

export async function getTopPerformingCampaigns(limit: number = 10) {
  const campaigns = await prisma.campaignTask.findMany({
    where: {
      status: "COMPLETED",
      performanceMetrics: {
        isNot: null,
      },
    },
    include: {
      performanceMetrics: true,
    },
    orderBy: {
      performanceMetrics: {
        roas: "desc",
      },
    },
    take: limit,
  });

  return campaigns;
}
