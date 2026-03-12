import { TikTokAuthClient, TikTokAuthError } from "./TikTokAuthClient.js";
import { APIError, RateLimitError, TimeoutError } from "./types.js";

export class TikTokAPIError extends APIError {
  constructor(
    message: string,
    public readonly tiktokCode?: string,
    public readonly tiktokMessage?: string,
    statusCode?: number
  ) {
    super(message, statusCode);
    this.name = "TikTokAPIError";
  }
}

export interface PublishVideoRequest {
  videoUrl: string;
  caption: string;
  productUrl?: string;
  coverImageUrl?: string;
}

export interface PublishVideoResult {
  postId: string;
  url: string;
  publishedAt: string;
  status: "published" | "pending" | "processing";
}

export interface ITikTokPublishingService {
  publishVideoToTikTok(request: PublishVideoRequest): Promise<PublishVideoResult>;
}

export class TikTokPublishingService implements ITikTokPublishingService {
  private authClient: TikTokAuthClient;
  private baseUrl: string;
  private timeoutMs: number;
  private maxRetries: number;

  constructor(options?: {
    authClient?: TikTokAuthClient;
    baseUrl?: string;
    timeoutMs?: number;
    maxRetries?: number;
  }) {
    this.authClient = options?.authClient || new TikTokAuthClient();
    this.baseUrl = options?.baseUrl || "https://open-api.tiktokglobalshop.com";
    this.timeoutMs = options?.timeoutMs || 120000;
    this.maxRetries = options?.maxRetries || 3;
  }

  async publishVideoToTikTok(request: PublishVideoRequest): Promise<PublishVideoResult> {
    const { videoUrl, caption, productUrl, coverImageUrl } = request;

    const uploadResult = await this.uploadVideo(videoUrl);

    const publishResult = await this.createPost({
      videoId: uploadResult.videoId,
      caption,
      productUrl,
      coverImageUrl,
    });

    return publishResult;
  }

  private async uploadVideo(videoUrl: string): Promise<{ videoId: string }> {
    const shopId = this.authClient.getShopId();
    const accessToken = this.authClient.getAccessToken();
    const appKey = this.authClient.getAppKey();

    if (!accessToken) {
      throw new TikTokAuthError("No access token available", "NO_TOKEN");
    }

    const timestamp = Math.floor(Date.now() / 1000);
    const endpoint = "/api/products/upload_video";

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = `${this.baseUrl}${endpoint}?app_key=${appKey}&timestamp=${timestamp}&shop_id=${shopId}&access_token=${accessToken}`;

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.authClient.getAuthHeaders(),
        },
        body: JSON.stringify({
          video_url: videoUrl,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 429) {
        throw new RateLimitError("TikTok API rate limit exceeded");
      }

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = await response.json();

      if (data.code !== 0) {
        throw new TikTokAPIError(
          data.message || "Video upload failed",
          data.code?.toString(),
          data.message,
          response.status
        );
      }

      return {
        videoId: data.data.video_id,
      };
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof TikTokAPIError || error instanceof RateLimitError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new TimeoutError(`Video upload timed out after ${this.timeoutMs}ms`);
      }

      throw new TikTokAPIError(
        error instanceof Error ? error.message : "Unknown error during video upload"
      );
    }
  }

  private async createPost(params: {
    videoId: string;
    caption: string;
    productUrl?: string;
    coverImageUrl?: string;
  }): Promise<PublishVideoResult> {
    const { videoId, caption, productUrl, coverImageUrl } = params;

    const shopId = this.authClient.getShopId();
    const accessToken = this.authClient.getAccessToken();
    const appKey = this.authClient.getAppKey();

    const timestamp = Math.floor(Date.now() / 1000);
    const endpoint = "/api/video/post";

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = `${this.baseUrl}${endpoint}?app_key=${appKey}&timestamp=${timestamp}&shop_id=${shopId}&access_token=${accessToken}`;

      const requestBody: Record<string, unknown> = {
        video_id: videoId,
        post_info: {
          title: caption.substring(0, 150),
          description: caption,
          privacy_level: "PUBLIC_TO_EVERYONE",
        },
      };

      if (productUrl) {
        requestBody.product_link = {
          product_url: productUrl,
          anchor_text: "Shop Now",
        };
      }

      if (coverImageUrl) {
        requestBody.post_info = {
          ...(requestBody.post_info as Record<string, unknown>),
          cover_image_url: coverImageUrl,
        };
      }

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...this.authClient.getAuthHeaders(),
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 429) {
        throw new RateLimitError("TikTok API rate limit exceeded");
      }

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = await response.json();

      if (data.code !== 0) {
        throw new TikTokAPIError(
          data.message || "Post creation failed",
          data.code?.toString(),
          data.message,
          response.status
        );
      }

      return {
        postId: data.data.post_id || data.data.publish_id,
        url: data.data.share_url || `https://www.tiktok.com/@shop/video/${data.data.post_id}`,
        publishedAt: new Date().toISOString(),
        status: data.data.status === "PUBLISHED" ? "published" : "processing",
      };
    } catch (error) {
      clearTimeout(timeoutId);

      if (
        error instanceof TikTokAPIError ||
        error instanceof RateLimitError ||
        error instanceof TimeoutError
      ) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new TimeoutError(`Post creation timed out after ${this.timeoutMs}ms`);
      }

      throw new TikTokAPIError(
        error instanceof Error ? error.message : "Unknown error during post creation"
      );
    }
  }

  private async handleErrorResponse(response: Response): Promise<never> {
    let errorBody: Record<string, unknown> = {};

    try {
      errorBody = await response.json();
    } catch {
      errorBody = { message: response.statusText };
    }

    const message = (errorBody.message as string) || response.statusText;
    const code = (errorBody.code as string) || response.status.toString();

    if (response.status === 401 || response.status === 403) {
      throw new TikTokAuthError(
        `Authentication failed: ${message}`,
        code,
        response.status
      );
    }

    if (response.status === 429) {
      throw new RateLimitError(`Rate limit exceeded: ${message}`);
    }

    if (response.status >= 500) {
      throw new TikTokAPIError(
        `TikTok server error: ${message}`,
        code,
        message,
        response.status
      );
    }

    throw new TikTokAPIError(
      `TikTok API error: ${message}`,
      code,
      message,
      response.status
    );
  }

  async checkPostStatus(postId: string): Promise<{ status: string; url?: string }> {
    const shopId = this.authClient.getShopId();
    const accessToken = this.authClient.getAccessToken();
    const appKey = this.authClient.getAppKey();

    const timestamp = Math.floor(Date.now() / 1000);
    const endpoint = "/api/video/status";

    const url = `${this.baseUrl}${endpoint}?app_key=${appKey}&timestamp=${timestamp}&shop_id=${shopId}&access_token=${accessToken}&post_id=${postId}`;

    const response = await fetch(url, {
      method: "GET",
      headers: this.authClient.getAuthHeaders(),
    });

    if (!response.ok) {
      throw new TikTokAPIError(
        `Failed to check post status: ${response.statusText}`,
        undefined,
        undefined,
        response.status
      );
    }

    const data = await response.json();

    return {
      status: data.data?.status || "unknown",
      url: data.data?.share_url,
    };
  }
}
