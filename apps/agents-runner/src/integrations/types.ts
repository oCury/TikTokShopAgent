export interface GenerationRequest {
  prompt: string;
  taskId: string;
  actType?: string;
  duration?: string;
  style?: string;
}

export interface GenerationResult {
  id: string;
  url: string;
  type: "image" | "video";
  duration?: number;
  metadata?: Record<string, unknown>;
}

export interface IImageGeneratorService {
  generateImage(request: GenerationRequest): Promise<GenerationResult>;
}

export interface IVideoGeneratorService {
  generateVideo(request: GenerationRequest): Promise<GenerationResult>;
}

export class APIError extends Error {
  public statusCode?: number;
  public isRateLimit: boolean;
  public isTimeout: boolean;

  constructor(
    message: string,
    statusCode?: number,
    isRateLimit: boolean = false,
    isTimeout: boolean = false
  ) {
    super(message);
    this.name = "APIError";
    this.statusCode = statusCode;
    this.isRateLimit = isRateLimit;
    this.isTimeout = isTimeout;
  }
}

export class RateLimitError extends APIError {
  constructor(message: string = "API rate limit exceeded") {
    super(message, 429, true, false);
    this.name = "RateLimitError";
  }
}

export class TimeoutError extends APIError {
  constructor(message: string = "API request timed out") {
    super(message, 408, false, true);
    this.name = "TimeoutError";
  }
}
