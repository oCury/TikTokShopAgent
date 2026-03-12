import crypto from "crypto";

export interface TikTokCredentials {
  appKey: string;
  appSecret: string;
  accessToken: string;
  refreshToken?: string;
  shopId: string;
}

export interface TokenRefreshResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export class TikTokAuthError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = "TikTokAuthError";
  }
}

export class TikTokAuthClient {
  private credentials: TikTokCredentials;
  private baseUrl: string;

  constructor(options?: {
    appKey?: string;
    appSecret?: string;
    accessToken?: string;
    refreshToken?: string;
    shopId?: string;
    baseUrl?: string;
  }) {
    this.credentials = {
      appKey: options?.appKey || process.env.TIKTOK_APP_KEY || "",
      appSecret: options?.appSecret || process.env.TIKTOK_APP_SECRET || "",
      accessToken: options?.accessToken || process.env.TIKTOK_ACCESS_TOKEN || "",
      refreshToken: options?.refreshToken || process.env.TIKTOK_REFRESH_TOKEN,
      shopId: options?.shopId || process.env.TIKTOK_SHOP_ID || "",
    };

    this.baseUrl = options?.baseUrl || "https://open-api.tiktokglobalshop.com";

    if (!this.credentials.appKey) {
      console.warn("TikTokAuthClient: No TIKTOK_APP_KEY configured");
    }
  }

  getAccessToken(): string {
    return this.credentials.accessToken;
  }

  getShopId(): string {
    return this.credentials.shopId;
  }

  getAppKey(): string {
    return this.credentials.appKey;
  }

  async validateToken(): Promise<boolean> {
    if (!this.credentials.accessToken) {
      return false;
    }

    try {
      const timestamp = Math.floor(Date.now() / 1000);
      const signature = this.generateSignature("/api/shop/get_authorized_shop", timestamp);

      const response = await fetch(
        `${this.baseUrl}/api/shop/get_authorized_shop?app_key=${this.credentials.appKey}&timestamp=${timestamp}&sign=${signature}&access_token=${this.credentials.accessToken}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        return false;
      }

      const data = await response.json();
      return data.code === 0;
    } catch {
      return false;
    }
  }

  async refreshAccessToken(): Promise<TokenRefreshResult> {
    if (!this.credentials.refreshToken) {
      throw new TikTokAuthError("No refresh token available", "NO_REFRESH_TOKEN");
    }

    try {
      const response = await fetch(
        `${this.baseUrl}/api/token/refresh?app_key=${this.credentials.appKey}&app_secret=${this.credentials.appSecret}&refresh_token=${this.credentials.refreshToken}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        throw new TikTokAuthError(
          `Token refresh failed: ${response.status}`,
          "REFRESH_FAILED",
          response.status
        );
      }

      const data = await response.json();

      if (data.code !== 0) {
        throw new TikTokAuthError(
          data.message || "Token refresh failed",
          data.code?.toString(),
          response.status
        );
      }

      this.credentials.accessToken = data.data.access_token;
      this.credentials.refreshToken = data.data.refresh_token;

      return {
        accessToken: data.data.access_token,
        refreshToken: data.data.refresh_token,
        expiresIn: data.data.expires_in,
      };
    } catch (error) {
      if (error instanceof TikTokAuthError) {
        throw error;
      }
      throw new TikTokAuthError(
        error instanceof Error ? error.message : "Unknown error during token refresh",
        "UNKNOWN_ERROR"
      );
    }
  }

  generateSignature(path: string, timestamp: number, params: Record<string, string> = {}): string {
    const sortedParams = Object.keys(params)
      .sort()
      .map((key) => `${key}${params[key]}`)
      .join("");

    const signString = `${this.credentials.appSecret}${path}${sortedParams}${this.credentials.appSecret}`;
    
    return this.hmacSha256(signString);
  }

  private hmacSha256(data: string): string {
    return crypto
      .createHmac("sha256", this.credentials.appSecret)
      .update(data)
      .digest("hex");
  }

  getAuthHeaders(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      "x-tts-access-token": this.credentials.accessToken,
    };
  }
}
