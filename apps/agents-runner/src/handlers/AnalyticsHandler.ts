import type { PrismaClient, CampaignTask } from "@prisma/client";
import type { MarketingPayload } from "./MarketingHandler.js";

export interface MetricsData {
  views: number;
  clicks?: number;
  ctr: number;
  conversions?: number;
  gmv: number;
  adSpend?: number;
  roas: number;
}

export interface AnalyticsPayload {
  metrics: MetricsData;
  fetchedAt: string;
  isWinner: boolean;
}

type FetchFn = typeof fetch;

const WINNING_ROAS_THRESHOLD = 2.0;

export class AnalyticsHandler {
  private prisma: PrismaClient;
  private fetchFn: FetchFn;
  private apiUrl: string;

  constructor(
    prisma: PrismaClient,
    fetchFn: FetchFn = fetch,
    apiUrl: string = process.env.METRICS_API_URL || "https://api.kalodata.com/metrics"
  ) {
    this.prisma = prisma;
    this.fetchFn = fetchFn;
    this.apiUrl = apiUrl;
  }

  async handle(task: CampaignTask): Promise<AnalyticsPayload> {
    if (!task.marketingPayload) {
      throw new Error("Missing marketing payload: cannot analyze campaign without content data");
    }

    const marketingData = task.marketingPayload as unknown as MarketingPayload;

    const metricsResponse = await this.fetchMetrics(task);

    await this.prisma.performanceMetrics.upsert({
      where: { campaignTaskId: task.id },
      create: {
        campaignTaskId: task.id,
        views: metricsResponse.metrics.views,
        ctr: metricsResponse.metrics.ctr,
        gmv: metricsResponse.metrics.gmv,
        roas: metricsResponse.metrics.roas,
      },
      update: {
        views: metricsResponse.metrics.views,
        ctr: metricsResponse.metrics.ctr,
        gmv: metricsResponse.metrics.gmv,
        roas: metricsResponse.metrics.roas,
      },
    });

    const isWinner = metricsResponse.metrics.roas > WINNING_ROAS_THRESHOLD;

    if (isWinner) {
      await this.saveWinningPattern(task.id, marketingData, metricsResponse.metrics.roas);
    }

    const payload: AnalyticsPayload = {
      metrics: metricsResponse.metrics,
      fetchedAt: new Date().toISOString(),
      isWinner,
    };

    return payload;
  }

  private async fetchMetrics(
    task: CampaignTask
  ): Promise<{ metrics: MetricsData }> {
    const response = await this.fetchFn(this.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.METRICS_API_KEY || ""}`,
      },
      body: JSON.stringify({
        campaignTaskId: task.id,
        productUrl: task.productUrl,
      }),
    });

    if (!response.ok) {
      throw new Error(`Metrics API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    return {
      metrics: {
        views: data.metrics.views,
        clicks: data.metrics.clicks,
        ctr: data.metrics.ctr,
        conversions: data.metrics.conversions,
        gmv: data.metrics.gmv,
        adSpend: data.metrics.adSpend,
        roas: data.metrics.roas,
      },
    };
  }

  private async saveWinningPattern(
    campaignTaskId: string,
    marketing: MarketingPayload,
    roas: number
  ): Promise<void> {
    const hookText = marketing.script?.act1?.content || "";
    const visualStyle = marketing.script?.act2?.content || "";

    await this.prisma.winningPatterns.upsert({
      where: { campaignTaskId },
      create: {
        campaignTaskId,
        hookText,
        visualStyle,
        averageRoas: roas,
      },
      update: {
        hookText,
        visualStyle,
        averageRoas: roas,
      },
    });
  }
}
