import crypto from "crypto";
import { APIError, RateLimitError, TimeoutError } from "./types.js";

export class TikTokShopError extends APIError {
  constructor(
    message: string,
    public readonly tiktokCode?: string,
    public readonly tiktokSubCode?: string,
    statusCode?: number
  ) {
    super(message, statusCode);
    this.name = "TikTokShopError";
  }
}

export interface TikTokShopConfig {
  appKey: string;
  appSecret: string;
  accessToken: string;
  shopId: string;
  shopCipher?: string;
}

export interface UploadVideoRequest {
  videoUrl: string;
  title: string;
  description?: string;
}

export interface CreatePostRequest {
  videoId: string;
  title: string;
  productIds?: string[];
  hashtags?: string[];
}

export interface TikTokShopResponse<T = unknown> {
  code: number;
  message: string;
  data?: T;
  request_id?: string;
}

export interface VideoUploadResult {
  videoId: string;
  uploadStatus: string;
}

export interface PostPublishResult {
  postId: string;
  shareUrl: string;
  status: string;
}

export interface ITikTokShopService {
  uploadVideo(request: UploadVideoRequest): Promise<VideoUploadResult>;
  createPost(request: CreatePostRequest): Promise<PostPublishResult>;
  getProductIdFromUrl(productUrl: string): Promise<string | null>;
}

export class TikTokShopService implements ITikTokShopService {
  private config: TikTokShopConfig;
  private baseUrl: string;
  private timeoutMs: number;

  constructor(options?: {
    appKey?: string;
    appSecret?: string;
    accessToken?: string;
    shopId?: string;
    shopCipher?: string;
    baseUrl?: string;
    timeoutMs?: number;
  }) {
    this.config = {
      appKey: options?.appKey || process.env.TIKTOK_APP_KEY || "",
      appSecret: options?.appSecret || process.env.TIKTOK_APP_SECRET || "",
      accessToken: options?.accessToken || process.env.TIKTOK_ACCESS_TOKEN || "",
      shopId: options?.shopId || process.env.TIKTOK_SHOP_ID || "",
      shopCipher: options?.shopCipher || process.env.TIKTOK_SHOP_CIPHER,
    };
    this.baseUrl = options?.baseUrl || "https://open-api.tiktokglobalshop.com";
    this.timeoutMs = options?.timeoutMs || 120000;

    if (!this.config.appKey) {
      console.warn("TikTokShopService: No TIKTOK_APP_KEY configured");
    }
  }

  async uploadVideo(request: UploadVideoRequest): Promise<VideoUploadResult> {
    const endpoint = "/api/video/upload_by_url";
    const timestamp = Math.floor(Date.now() / 1000);

    const params: Record<string, string> = {
      app_key: this.config.appKey,
      timestamp: timestamp.toString(),
      shop_id: this.config.shopId,
    };

    const sign = this.generateSign(endpoint, params);
    params.sign = sign;

    const queryString = new URLSearchParams(params).toString();
    const url = `${this.baseUrl}${endpoint}?${queryString}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tts-access-token": this.config.accessToken,
        },
        body: JSON.stringify({
          video_url: request.videoUrl,
          video_title: request.title.substring(0, 100),
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 429) {
        throw new RateLimitError("TikTok Shop API rate limit exceeded");
      }

      const data: TikTokShopResponse<{ video_id: string; upload_status: string }> = 
        await response.json();

      if (data.code !== 0) {
        throw new TikTokShopError(
          data.message || "Video upload failed",
          data.code.toString(),
          undefined,
          response.status
        );
      }

      return {
        videoId: data.data!.video_id,
        uploadStatus: data.data!.upload_status,
      };
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof TikTokShopError || error instanceof RateLimitError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new TimeoutError(`Video upload timed out after ${this.timeoutMs}ms`);
      }

      throw new TikTokShopError(
        error instanceof Error ? error.message : "Unknown error during video upload"
      );
    }
  }

  async createPost(request: CreatePostRequest): Promise<PostPublishResult> {
    const endpoint = "/api/video/create_post";
    const timestamp = Math.floor(Date.now() / 1000);

    const params: Record<string, string> = {
      app_key: this.config.appKey,
      timestamp: timestamp.toString(),
      shop_id: this.config.shopId,
    };

    const sign = this.generateSign(endpoint, params);
    params.sign = sign;

    const queryString = new URLSearchParams(params).toString();
    const url = `${this.baseUrl}${endpoint}?${queryString}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const requestBody: Record<string, unknown> = {
        video_id: request.videoId,
        post_info: {
          title: request.title.substring(0, 150),
          privacy_level: "PUBLIC_TO_EVERYONE",
        },
      };

      if (request.productIds && request.productIds.length > 0) {
        requestBody.product_ids = request.productIds;
      }

      if (request.hashtags && request.hashtags.length > 0) {
        requestBody.post_info = {
          ...(requestBody.post_info as Record<string, unknown>),
          hashtags: request.hashtags.slice(0, 5),
        };
      }

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tts-access-token": this.config.accessToken,
        },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 429) {
        throw new RateLimitError("TikTok Shop API rate limit exceeded");
      }

      const data: TikTokShopResponse<{ post_id: string; share_url: string; status: string }> = 
        await response.json();

      if (data.code !== 0) {
        throw new TikTokShopError(
          data.message || "Post creation failed",
          data.code.toString(),
          undefined,
          response.status
        );
      }

      return {
        postId: data.data!.post_id,
        shareUrl: data.data!.share_url || `https://www.tiktok.com/@shop/video/${data.data!.post_id}`,
        status: data.data!.status || "published",
      };
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof TikTokShopError || error instanceof RateLimitError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new TimeoutError(`Post creation timed out after ${this.timeoutMs}ms`);
      }

      throw new TikTokShopError(
        error instanceof Error ? error.message : "Unknown error during post creation"
      );
    }
  }

  async getProductIdFromUrl(productUrl: string): Promise<string | null> {
    const match = productUrl.match(/product\/(\d+)/);
    if (match && match[1]) {
      return match[1];
    }

    const endpoint = "/api/products/search";
    const timestamp = Math.floor(Date.now() / 1000);

    const params: Record<string, string> = {
      app_key: this.config.appKey,
      timestamp: timestamp.toString(),
      shop_id: this.config.shopId,
    };

    const sign = this.generateSign(endpoint, params);
    params.sign = sign;

    const queryString = new URLSearchParams(params).toString();
    const url = `${this.baseUrl}${endpoint}?${queryString}`;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-tts-access-token": this.config.accessToken,
        },
        body: JSON.stringify({
          search_keyword: productUrl,
          page_size: 1,
        }),
      });

      const data: TikTokShopResponse<{ products: Array<{ id: string }> }> = 
        await response.json();

      if (data.code === 0 && data.data?.products?.length && data.data.products[0]) {
        return data.data.products[0].id;
      }

      return null;
    } catch {
      return null;
    }
  }

  private generateSign(path: string, params: Record<string, string>): string {
    const sortedKeys = Object.keys(params).sort();
    const paramString = sortedKeys
      .filter(key => key !== "sign" && key !== "access_token")
      .map(key => `${key}${params[key]}`)
      .join("");

    const signBase = `${this.config.appSecret}${path}${paramString}${this.config.appSecret}`;

    return crypto
      .createHmac("sha256", this.config.appSecret)
      .update(signBase)
      .digest("hex");
  }
}
