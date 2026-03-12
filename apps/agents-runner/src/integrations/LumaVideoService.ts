import { APIError, RateLimitError, TimeoutError } from "./types.js";

export class LumaAPIError extends APIError {
  constructor(
    message: string,
    public readonly lumaCode?: string,
    statusCode?: number
  ) {
    super(message, statusCode);
    this.name = "LumaAPIError";
  }
}

export type LumaGenerationStatus = "pending" | "processing" | "completed" | "failed";

export interface LumaGenerationRequest {
  prompt: string;
  aspectRatio?: "16:9" | "9:16" | "1:1" | "4:3" | "3:4";
  loop?: boolean;
  keyframes?: {
    frame0?: { type: "image"; url: string };
    frame1?: { type: "image"; url: string };
  };
}

export interface LumaGenerationResponse {
  id: string;
  state: LumaGenerationStatus;
  created_at: string;
  video?: {
    url: string;
    width: number;
    height: number;
    thumbnail?: string;
  };
  failure_reason?: string;
}

export interface LumaVideoResult {
  id: string;
  url: string;
  status: LumaGenerationStatus;
  duration?: number;
}

export interface ILumaVideoService {
  generateVideo(prompt: string, options?: Partial<LumaGenerationRequest>): Promise<LumaVideoResult>;
  checkStatus(generationId: string): Promise<LumaGenerationResponse>;
}

export class LumaVideoService implements ILumaVideoService {
  private apiKey: string;
  private baseUrl: string;
  private pollIntervalMs: number;
  private maxPollAttempts: number;
  private timeoutMs: number;

  constructor(options?: {
    apiKey?: string;
    baseUrl?: string;
    pollIntervalMs?: number;
    maxPollAttempts?: number;
    timeoutMs?: number;
  }) {
    this.apiKey = options?.apiKey || process.env.LUMA_API_KEY || "";
    this.baseUrl = options?.baseUrl || "https://api.lumalabs.ai/dream-machine/v1";
    this.pollIntervalMs = options?.pollIntervalMs || 10000;
    this.maxPollAttempts = options?.maxPollAttempts || 60;
    this.timeoutMs = options?.timeoutMs || 600000;

    if (!this.apiKey) {
      console.warn("LumaVideoService: No LUMA_API_KEY configured");
    }
  }

  async generateVideo(
    prompt: string,
    options?: Partial<LumaGenerationRequest>
  ): Promise<LumaVideoResult> {
    const generationId = await this.startGeneration(prompt, options);
    return this.pollForCompletion(generationId);
  }

  private async startGeneration(
    prompt: string,
    options?: Partial<LumaGenerationRequest>
  ): Promise<string> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch(`${this.baseUrl}/generations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          prompt,
          aspect_ratio: options?.aspectRatio || "9:16",
          loop: options?.loop ?? false,
          keyframes: options?.keyframes,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 429) {
        throw new RateLimitError("Luma API rate limit exceeded");
      }

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = await response.json();

      if (!data.id) {
        throw new LumaAPIError("Luma API did not return generation ID");
      }

      return data.id;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof LumaAPIError || error instanceof RateLimitError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new TimeoutError("Luma generation request timed out");
      }

      throw new LumaAPIError(
        error instanceof Error ? error.message : "Unknown error starting Luma generation"
      );
    }
  }

  private async pollForCompletion(generationId: string): Promise<LumaVideoResult> {
    const startTime = Date.now();
    let attempts = 0;

    while (attempts < this.maxPollAttempts) {
      if (Date.now() - startTime > this.timeoutMs) {
        throw new TimeoutError(`Luma generation timed out after ${this.timeoutMs}ms`);
      }

      const status = await this.checkStatus(generationId);

      if (status.state === "completed" && status.video?.url) {
        return {
          id: status.id,
          url: status.video.url,
          status: "completed",
          duration: 5,
        };
      }

      if (status.state === "failed") {
        throw new LumaAPIError(
          status.failure_reason || "Luma video generation failed",
          "GENERATION_FAILED"
        );
      }

      await this.sleep(this.pollIntervalMs);
      attempts++;
    }

    throw new TimeoutError(`Luma generation did not complete after ${this.maxPollAttempts} polling attempts`);
  }

  async checkStatus(generationId: string): Promise<LumaGenerationResponse> {
    const response = await fetch(`${this.baseUrl}/generations/${generationId}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
    });

    if (response.status === 429) {
      throw new RateLimitError("Luma API rate limit exceeded during status check");
    }

    if (!response.ok) {
      await this.handleErrorResponse(response);
    }

    return response.json();
  }

  private async handleErrorResponse(response: Response): Promise<never> {
    let errorBody: Record<string, unknown> = {};

    try {
      errorBody = await response.json();
    } catch {
      errorBody = { message: response.statusText };
    }

    const message = (errorBody.detail as string) || 
                    (errorBody.message as string) || 
                    response.statusText;

    if (response.status === 401) {
      throw new LumaAPIError("Invalid Luma API key", "UNAUTHORIZED", response.status);
    }

    if (response.status === 403) {
      throw new LumaAPIError("Luma API access denied", "FORBIDDEN", response.status);
    }

    if (response.status === 429) {
      throw new RateLimitError(`Luma rate limit: ${message}`);
    }

    if (response.status >= 500) {
      throw new LumaAPIError(`Luma server error: ${message}`, "SERVER_ERROR", response.status);
    }

    throw new LumaAPIError(`Luma API error: ${message}`, undefined, response.status);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
