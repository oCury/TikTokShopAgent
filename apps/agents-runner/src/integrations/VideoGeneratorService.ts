import type {
  IVideoGeneratorService,
  GenerationRequest,
  GenerationResult,
} from "./types.js";
import { APIError, RateLimitError, TimeoutError } from "./types.js";

export class VideoGeneratorService implements IVideoGeneratorService {
  private apiKey: string;
  private apiUrl: string;
  private timeoutMs: number;
  private pollIntervalMs: number;
  private maxPollAttempts: number;

  constructor(options?: {
    apiKey?: string;
    apiUrl?: string;
    timeoutMs?: number;
    pollIntervalMs?: number;
    maxPollAttempts?: number;
  }) {
    this.apiKey = options?.apiKey || process.env.VIDEO_API_KEY || "";
    this.apiUrl =
      options?.apiUrl ||
      process.env.VIDEO_API_URL ||
      "https://api.lumalabs.ai/dream-machine/v1/generations";
    this.timeoutMs = options?.timeoutMs || 300000;
    this.pollIntervalMs = options?.pollIntervalMs || 5000;
    this.maxPollAttempts = options?.maxPollAttempts || 60;

    if (!this.apiKey) {
      console.warn("VideoGeneratorService: No API key configured");
    }
  }

  async generateVideo(request: GenerationRequest): Promise<GenerationResult> {
    const generationId = await this.startGeneration(request);
    return this.pollForCompletion(generationId, request);
  }

  private async startGeneration(request: GenerationRequest): Promise<string> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(this.apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          prompt: request.prompt,
          aspect_ratio: "9:16",
          loop: false,
          keyframes: {
            frame0: {
              type: "generation",
              prompt: request.prompt,
            },
          },
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = await response.json();
      return data.id;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof APIError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new TimeoutError("Video generation request timed out");
      }

      throw new APIError(
        `Video generation failed to start: ${error instanceof Error ? error.message : "Unknown error"}`,
        500
      );
    }
  }

  private async pollForCompletion(
    generationId: string,
    request: GenerationRequest
  ): Promise<GenerationResult> {
    const startTime = Date.now();
    let attempts = 0;

    while (attempts < this.maxPollAttempts) {
      if (Date.now() - startTime > this.timeoutMs) {
        throw new TimeoutError(
          `Video generation timed out after ${this.timeoutMs}ms`
        );
      }

      attempts++;

      try {
        const response = await fetch(`${this.apiUrl}/${generationId}`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${this.apiKey}`,
          },
        });

        if (!response.ok) {
          await this.handleErrorResponse(response);
        }

        const data = await response.json();

        if (data.state === "completed") {
          return {
            id: generationId,
            url: data.assets?.video || data.video?.url || "",
            type: "video",
            duration: this.parseDuration(request.duration),
            metadata: {
              taskId: request.taskId,
              actType: request.actType,
              prompt: request.prompt,
              generatedAt: new Date().toISOString(),
            },
          };
        }

        if (data.state === "failed") {
          throw new APIError(
            `Video generation failed: ${data.failure_reason || "Unknown reason"}`,
            500
          );
        }

        await this.sleep(this.pollIntervalMs);
      } catch (error) {
        if (error instanceof APIError) {
          throw error;
        }

        throw new APIError(
          `Video polling failed: ${error instanceof Error ? error.message : "Unknown error"}`,
          500
        );
      }
    }

    throw new TimeoutError(
      `Video generation exceeded max poll attempts (${this.maxPollAttempts})`
    );
  }

  private async handleErrorResponse(response: Response): Promise<never> {
    const errorBody = await response.text();

    if (response.status === 429) {
      throw new RateLimitError(`Video API rate limit exceeded: ${errorBody}`);
    }

    if (response.status === 408 || response.status === 504) {
      throw new TimeoutError(`Video API timeout: ${errorBody}`);
    }

    throw new APIError(
      `Video API error: ${response.status} ${response.statusText} - ${errorBody}`,
      response.status
    );
  }

  private parseDuration(duration?: string): number {
    if (!duration) return 3;
    const match = duration.match(/(\d+)/);
    return match && match[1] ? parseInt(match[1], 10) : 3;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
