import type { PrismaClient, CampaignTask } from "@prisma/client";
import type { MarketingPayload } from "./MarketingHandler.js";
import type { ITikTokPublishingService } from "../integrations/TikTokPublishingService.js";
import type { ITikTokShopService } from "../integrations/TikTokShopService.js";
import { TikTokAPIError } from "../integrations/TikTokPublishingService.js";
import { TikTokShopService, TikTokShopError } from "../integrations/TikTokShopService.js";
import { RateLimitError, TimeoutError } from "../integrations/types.js";

export interface PublishResult {
  postId: string;
  url: string;
  publishedAt: string;
}

export interface PublishingPayload {
  postId: string;
  postUrl: string;
  publishedAt: string;
  videoCount: number;
  status?: string;
  errorDetails?: {
    code?: string;
    message: string;
    timestamp: string;
  };
}

type FetchFn = typeof fetch;

export interface PublishingHandlerOptions {
  publishingService?: ITikTokPublishingService;
  shopService?: ITikTokShopService;
  fetchFn?: FetchFn;
  apiUrl?: string;
}

export class PublishingHandler {
  private prisma: PrismaClient;
  private fetchFn: FetchFn | null;
  private apiUrl: string;
  private publishingService: ITikTokPublishingService | null;
  private shopService: ITikTokShopService | null;

  constructor(
    prisma: PrismaClient,
    fetchFnOrOptions?: FetchFn | PublishingHandlerOptions,
    apiUrl?: string
  ) {
    this.prisma = prisma;

    if (typeof fetchFnOrOptions === "function") {
      this.fetchFn = fetchFnOrOptions;
      this.apiUrl = apiUrl || process.env.TIKTOK_API_URL || "https://open-api.tiktokglobalshop.com";
      this.publishingService = null;
      this.shopService = null;
    } else if (fetchFnOrOptions) {
      this.publishingService = fetchFnOrOptions.publishingService || null;
      this.shopService = fetchFnOrOptions.shopService || null;
      this.fetchFn = fetchFnOrOptions.fetchFn || null;
      this.apiUrl = fetchFnOrOptions.apiUrl || process.env.TIKTOK_API_URL || "https://open-api.tiktokglobalshop.com";

      if (!this.publishingService && !this.shopService && !this.fetchFn) {
        this.shopService = new TikTokShopService();
      }
    } else {
      this.fetchFn = null;
      this.apiUrl = process.env.TIKTOK_API_URL || "https://open-api.tiktokglobalshop.com";
      this.publishingService = null;
      this.shopService = new TikTokShopService();
    }
  }

  async handle(task: CampaignTask): Promise<PublishingPayload> {
    if (!task.marketingPayload) {
      throw new Error("Missing marketing payload: cannot publish without caption data");
    }

    const marketingData = task.marketingPayload as unknown as MarketingPayload;

    const assets = await this.prisma.asset.findMany({
      where: {
        campaignTaskId: task.id,
        type: "VIDEO",
      },
      orderBy: { createdAt: "asc" },
    });

    if (assets.length === 0 || !assets[0]) {
      throw new Error("No assets found: video assets are required for publishing");
    }

    const caption = this.buildCaption(marketingData);
    const primaryVideoUrl = assets[0].storageUrl;

    if (this.shopService) {
      return this.publishWithShopService(primaryVideoUrl, caption, marketingData, task.productUrl, assets.length);
    }

    if (this.publishingService) {
      return this.publishWithService(primaryVideoUrl, caption, task.productUrl, assets.length);
    }

    return this.publishWithFetch(assets.map((a) => a.storageUrl), caption, marketingData, task.productUrl);
  }

  private async publishWithShopService(
    videoUrl: string,
    caption: string,
    marketingData: MarketingPayload,
    productUrl: string | null,
    videoCount: number
  ): Promise<PublishingPayload> {
    try {
      const uploadResult = await this.shopService!.uploadVideo({
        videoUrl,
        title: caption.substring(0, 100),
        description: caption,
      });

      let productIds: string[] = [];
      if (productUrl) {
        const productId = await this.shopService!.getProductIdFromUrl(productUrl);
        if (productId) {
          productIds = [productId];
        }
      }

      const postResult = await this.shopService!.createPost({
        videoId: uploadResult.videoId,
        title: caption.substring(0, 150),
        productIds,
        hashtags: marketingData.hashtags,
      });

      return {
        postId: postResult.postId,
        postUrl: postResult.shareUrl,
        publishedAt: new Date().toISOString(),
        videoCount,
        status: postResult.status,
      };
    } catch (error) {
      if (error instanceof RateLimitError) {
        throw new Error(`TikTok Shop API rate limit exceeded: ${error.message}`);
      }

      if (error instanceof TimeoutError) {
        throw new Error(`TikTok Shop API timeout: ${error.message}`);
      }

      if (error instanceof TikTokShopError) {
        const errorPayload: PublishingPayload = {
          postId: "",
          postUrl: "",
          publishedAt: new Date().toISOString(),
          videoCount,
          errorDetails: {
            code: error.tiktokCode,
            message: error.message,
            timestamp: new Date().toISOString(),
          },
        };
        throw Object.assign(
          new Error(`TikTok Shop publishing failed: ${error.message}`),
          { payload: errorPayload }
        );
      }

      throw error;
    }
  }

  private async publishWithService(
    videoUrl: string,
    caption: string,
    productUrl: string | null,
    videoCount: number
  ): Promise<PublishingPayload> {
    try {
      const result = await this.publishingService!.publishVideoToTikTok({
        videoUrl,
        caption,
        productUrl: productUrl || undefined,
      });

      return {
        postId: result.postId,
        postUrl: result.url,
        publishedAt: result.publishedAt,
        videoCount,
        status: result.status,
      };
    } catch (error) {
      if (error instanceof RateLimitError) {
        throw new Error(`TikTok API rate limit exceeded: ${error.message}`);
      }

      if (error instanceof TimeoutError) {
        throw new Error(`TikTok API timeout: ${error.message}`);
      }

      if (error instanceof TikTokAPIError) {
        const errorPayload: PublishingPayload = {
          postId: "",
          postUrl: "",
          publishedAt: new Date().toISOString(),
          videoCount,
          errorDetails: {
            code: error.tiktokCode,
            message: error.message,
            timestamp: new Date().toISOString(),
          },
        };
        throw Object.assign(
          new Error(`TikTok publishing failed: ${error.message}`),
          { payload: errorPayload }
        );
      }

      throw error;
    }
  }

  private async publishWithFetch(
    videoUrls: string[],
    caption: string,
    marketingData: MarketingPayload,
    productUrl: string | null
  ): Promise<PublishingPayload> {
    if (!this.fetchFn) {
      throw new Error("No publishing method configured");
    }

    const response = await this.fetchFn(this.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.TIKTOK_ACCESS_TOKEN || ""}`,
      },
      body: JSON.stringify({
        videoUrls,
        caption,
        hashtags: marketingData.hashtags || [],
        productUrl,
      }),
    });

    if (!response.ok) {
      throw new Error(`TikTok API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    return {
      postId: data.postId,
      postUrl: data.url,
      publishedAt: data.publishedAt || new Date().toISOString(),
      videoCount: videoUrls.length,
    };
  }

  private buildCaption(marketing: MarketingPayload): string {
    const parts: string[] = [];

    if (marketing.script?.act1?.content) {
      parts.push(marketing.script.act1.content);
    }

    if (marketing.script?.act3?.content) {
      parts.push(marketing.script.act3.content);
    }

    if (marketing.hashtags && marketing.hashtags.length > 0) {
      parts.push(marketing.hashtags.join(" "));
    }

    return parts.join("\n\n");
  }
}
