import type { PrismaClient, CampaignTask } from "@prisma/client";
import type { MarketingPayload, ScriptAct } from "./MarketingHandler.js";
import type { IVideoGeneratorService } from "../integrations/types.js";
import type { ILumaVideoService } from "../integrations/LumaVideoService.js";
import type { IQuotaService } from "../services/QuotaService.js";
import { LumaVideoService, LumaAPIError } from "../integrations/LumaVideoService.js";
import { APIError, RateLimitError, TimeoutError } from "../integrations/types.js";
import { QuotaService, QuotaExceededError } from "../services/QuotaService.js";

export { QuotaExceededError };

export interface VideoGenerationResult {
  videoId: string;
  storageUrl: string;
  duration: number;
  status: string;
}

export interface DesignPayload {
  assets: Array<{
    actType: string;
    videoId: string;
    storageUrl: string;
  }>;
  generatedAt: string;
}

type FetchFn = typeof fetch;

export interface DesignHandlerOptions {
  videoService?: IVideoGeneratorService;
  lumaService?: ILumaVideoService;
  quotaService?: IQuotaService;
  fetchFn?: FetchFn;
  apiUrl?: string;
}

export class DesignHandler {
  private prisma: PrismaClient;
  private fetchFn: FetchFn | null;
  private apiUrl: string;
  private videoService: IVideoGeneratorService | null;
  private lumaService: ILumaVideoService | null;
  private quotaService: IQuotaService | null;

  constructor(prisma: PrismaClient, fetchFnOrOptions?: FetchFn | DesignHandlerOptions, apiUrl?: string) {
    this.prisma = prisma;

    if (typeof fetchFnOrOptions === "function") {
      this.fetchFn = fetchFnOrOptions;
      this.apiUrl = apiUrl || process.env.VIDEO_AI_API_URL || "https://api.lumalabs.ai/dream-machine/v1";
      this.videoService = null;
      this.lumaService = null;
      this.quotaService = null;
    } else if (fetchFnOrOptions && typeof fetchFnOrOptions === "object") {
      this.fetchFn = fetchFnOrOptions.fetchFn || null;
      this.apiUrl = fetchFnOrOptions.apiUrl || process.env.VIDEO_AI_API_URL || "https://api.lumalabs.ai/dream-machine/v1";
      this.videoService = fetchFnOrOptions.videoService || null;
      this.lumaService = fetchFnOrOptions.lumaService || null;
      this.quotaService = fetchFnOrOptions.quotaService || null;
    } else {
      this.fetchFn = null;
      this.apiUrl = process.env.VIDEO_AI_API_URL || "https://api.lumalabs.ai/dream-machine/v1";
      this.videoService = null;
      this.lumaService = new LumaVideoService();
      this.quotaService = new QuotaService(prisma);
    }
  }

  async handle(task: CampaignTask): Promise<DesignPayload> {
    if (this.quotaService) {
      await this.quotaService.assertQuotaAvailable();
    }

    if (!task.marketingPayload) {
      throw new Error("Missing marketing payload: cannot generate video content");
    }

    const marketingData = task.marketingPayload as unknown as MarketingPayload;

    this.validateMarketingPayload(marketingData);

    const acts: Array<{ key: "act1" | "act2" | "act3"; data: ScriptAct }> = [
      { key: "act1", data: marketingData.script.act1 },
      { key: "act2", data: marketingData.script.act2 },
      { key: "act3", data: marketingData.script.act3 },
    ];

    const generatedAssets: DesignPayload["assets"] = [];

    for (const act of acts) {
      if (this.quotaService) {
        const hasQuota = await this.quotaService.checkDailyVideoQuota();
        if (!hasQuota) {
          const count = await this.quotaService.getDailyVideoCount();
          const limit = await this.quotaService.getDailyVideoLimit();
          throw new QuotaExceededError(count, limit);
        }
      }

      const result = await this.generateVideo(act.data, task.id);

      await this.prisma.asset.create({
        data: {
          campaignTaskId: task.id,
          type: "VIDEO",
          storageUrl: result.storageUrl,
        },
      });

      generatedAssets.push({
        actType: act.data.type,
        videoId: result.videoId,
        storageUrl: result.storageUrl,
      });
    }

    const payload: DesignPayload = {
      assets: generatedAssets,
      generatedAt: new Date().toISOString(),
    };

    return payload;
  }

  private async generateVideo(act: ScriptAct, taskId: string): Promise<VideoGenerationResult> {
    if (this.lumaService) {
      return this.generateVideoWithLuma(act, taskId);
    }

    if (this.videoService) {
      return this.generateVideoWithService(act, taskId);
    }

    return this.generateVideoWithFetch(act, taskId);
  }

  private async generateVideoWithLuma(act: ScriptAct, _taskId: string): Promise<VideoGenerationResult> {
    try {
      const prompt = `TikTok video segment: ${act.content}. Style: Dynamic, engaging, mobile-optimized vertical video.`;
      
      const result = await this.lumaService!.generateVideo(prompt, {
        aspectRatio: "9:16",
      });

      return {
        videoId: result.id,
        storageUrl: result.url,
        duration: result.duration || this.parseDuration(act.duration),
        status: "completed",
      };
    } catch (error) {
      if (error instanceof RateLimitError) {
        throw new Error(`Luma rate limit exceeded: ${error.message}`);
      }
      if (error instanceof TimeoutError) {
        throw new Error(`Luma generation timeout: ${error.message}`);
      }
      if (error instanceof LumaAPIError) {
        throw new Error(`Luma API error: ${error.message}`);
      }
      throw error;
    }
  }

  private async generateVideoWithService(act: ScriptAct, taskId: string): Promise<VideoGenerationResult> {
    try {
      const result = await this.videoService!.generateVideo({
        prompt: act.content,
        taskId,
        actType: act.type,
        duration: act.duration,
      });

      return {
        videoId: result.id,
        storageUrl: result.url,
        duration: result.duration || this.parseDuration(act.duration),
        status: "completed",
      };
    } catch (error) {
      if (error instanceof RateLimitError) {
        throw new Error(`Video AI rate limit exceeded: ${error.message}`);
      }
      if (error instanceof TimeoutError) {
        throw new Error(`Video AI timeout: ${error.message}`);
      }
      if (error instanceof APIError) {
        throw new Error(`Video AI API error: ${error.message}`);
      }
      throw error;
    }
  }

  private async generateVideoWithFetch(act: ScriptAct, taskId: string): Promise<VideoGenerationResult> {
    if (!this.fetchFn) {
      throw new Error("No video generation method configured");
    }

    const response = await this.fetchFn(this.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.VIDEO_AI_API_KEY || ""}`,
      },
      body: JSON.stringify({
        taskId,
        actType: act.type,
        content: act.content,
        duration: act.duration,
      }),
    });

    if (!response.ok) {
      throw new Error(`Video AI API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();

    return {
      videoId: data.videoId,
      storageUrl: data.storageUrl,
      duration: data.duration,
      status: data.status,
    };
  }

  private parseDuration(duration?: string): number {
    if (!duration) return 3;
    const match = duration.match(/(\d+)/);
    return match && match[1] ? parseInt(match[1], 10) : 3;
  }

  private validateMarketingPayload(data: MarketingPayload): void {
    if (!data.script) {
      throw new Error("Invalid marketing payload: missing script");
    }

    if (!data.script.act1 || !data.script.act2 || !data.script.act3) {
      throw new Error("Invalid marketing payload: script must contain act1, act2, and act3");
    }
  }
}
