import type {
  IImageGeneratorService,
  GenerationRequest,
  GenerationResult,
} from "./types.js";
import { APIError, RateLimitError, TimeoutError } from "./types.js";

export class ImageGeneratorService implements IImageGeneratorService {
  private apiKey: string;
  private apiUrl: string;
  private timeoutMs: number;

  constructor(options?: { apiKey?: string; apiUrl?: string; timeoutMs?: number }) {
    this.apiKey = options?.apiKey || process.env.IMAGE_API_KEY || "";
    this.apiUrl =
      options?.apiUrl ||
      process.env.IMAGE_API_URL ||
      "https://api.openai.com/v1/images/generations";
    this.timeoutMs = options?.timeoutMs || 60000;

    if (!this.apiKey) {
      console.warn("ImageGeneratorService: No API key configured");
    }
  }

  async generateImage(request: GenerationRequest): Promise<GenerationResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(this.apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: "dall-e-3",
          prompt: request.prompt,
          n: 1,
          size: "1024x1024",
          quality: "standard",
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = await response.json();

      return {
        id: `img_${Date.now()}_${Math.random().toString(36).substring(7)}`,
        url: data.data?.[0]?.url || "",
        type: "image",
        metadata: {
          taskId: request.taskId,
          prompt: request.prompt,
          generatedAt: new Date().toISOString(),
        },
      };
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof APIError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new TimeoutError(`Image generation timed out after ${this.timeoutMs}ms`);
      }

      throw new APIError(
        `Image generation failed: ${error instanceof Error ? error.message : "Unknown error"}`,
        500
      );
    }
  }

  private async handleErrorResponse(response: Response): Promise<never> {
    const errorBody = await response.text();

    if (response.status === 429) {
      throw new RateLimitError(`Image API rate limit exceeded: ${errorBody}`);
    }

    if (response.status === 408 || response.status === 504) {
      throw new TimeoutError(`Image API timeout: ${errorBody}`);
    }

    throw new APIError(
      `Image API error: ${response.status} ${response.statusText} - ${errorBody}`,
      response.status
    );
  }
}
