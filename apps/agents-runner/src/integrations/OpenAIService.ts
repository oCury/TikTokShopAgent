import { APIError, RateLimitError, TimeoutError } from "./types.js";

export class OpenAIError extends APIError {
  constructor(
    message: string,
    public readonly openaiCode?: string,
    statusCode?: number
  ) {
    super(message, statusCode);
    this.name = "OpenAIError";
  }
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  response_format?: { type: "json_object" | "text" };
}

export interface ChatCompletionResponse {
  id: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface IOpenAIService {
  createChatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse>;
  generateMarketingScript(researchData: {
    trendingProduct: string;
    medianPrice: number;
    topHooks: string[];
  }): Promise<string>;
}

export class OpenAIService implements IOpenAIService {
  private apiKey: string;
  private baseUrl: string;
  private timeoutMs: number;
  private defaultModel: string;

  constructor(options?: {
    apiKey?: string;
    baseUrl?: string;
    timeoutMs?: number;
    defaultModel?: string;
  }) {
    this.apiKey = options?.apiKey || process.env.OPENAI_API_KEY || "";
    this.baseUrl = options?.baseUrl || "https://api.openai.com/v1";
    this.timeoutMs = options?.timeoutMs || 60000;
    this.defaultModel = options?.defaultModel || "gpt-4o";

    if (!this.apiKey) {
      console.warn("OpenAIService: No OPENAI_API_KEY configured");
    }
  }

  async createChatCompletion(request: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: request.model || this.defaultModel,
          messages: request.messages,
          temperature: request.temperature ?? 0.7,
          max_tokens: request.max_tokens,
          response_format: request.response_format,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 429) {
        const retryAfter = response.headers.get("Retry-After");
        throw new RateLimitError(
          `OpenAI rate limit exceeded${retryAfter ? `. Retry after ${retryAfter}s` : ""}`
        );
      }

      if (!response.ok) {
        await this.handleErrorResponse(response);
      }

      const data = await response.json();
      return data as ChatCompletionResponse;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof OpenAIError || error instanceof RateLimitError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new TimeoutError(`OpenAI request timed out after ${this.timeoutMs}ms`);
      }

      throw new OpenAIError(
        error instanceof Error ? error.message : "Unknown OpenAI error"
      );
    }
  }

  async generateMarketingScript(researchData: {
    trendingProduct: string;
    medianPrice: number;
    topHooks: string[];
  }): Promise<string> {
    const systemPrompt = `You are a TikTok Shop viral marketing expert who has studied thousands of top-performing affiliate videos.
Your task is to generate 3-act video scripts optimized for TikTok Shop conversions.

CRITICAL RULES - Follow these EXACTLY for maximum sales conversion:

**RULE 1 - INSTANT VISUAL CLARITY (Act 1 - POV Hook):**
The hook MUST visually explain the product's core value proposition within the FIRST 3 SECONDS.
No slow intros, no "hey guys", no build-up. Start with the visual payoff immediately.
Format: "POV: You [relatable scenario] and then [product transforms the situation]"
The viewer must understand what problem this solves before they can scroll away.

**RULE 2 - DAILY ANNOYANCE RESOLUTION:**
The script MUST position the product as a direct solution to a common, daily frustration that the target audience experiences.
Think: "I was so tired of [annoying thing] until I found this..."
Connect emotionally to real pain points, not generic benefits.

**RULE 3 - AFFILIATE-FRIENDLY UGC DEMONSTRATION (Act 2 - Visual Transition):**
The visual transition MUST describe a scene that looks like authentic User-Generated Content (UGC).
It should be easily demonstratable in a normal home environment (kitchen, bedroom, bathroom, living room).
NO polished studio commercials. NO professional lighting descriptions. Think: filmed on iPhone, natural lighting, real person using the product.

**RULE 4 - ORANGE CART SCARCITY CTA (Act 3):**
The call-to-action MUST mimic high-converting TikTok Shop affiliate behavior.
Always reference the TikTok Shop cart icon: "Check the orange cart below to see if the flash sale is still active" or "Tap the orange cart before it sells out again."
Create urgency around limited stock or time-limited pricing.

Always respond with valid JSON only, no additional text or markdown.`;

    const userPrompt = `Create a viral TikTok Shop video script for this product:

Product: ${researchData.trendingProduct}
Price: $${researchData.medianPrice}
Key Selling Points: ${researchData.topHooks.join(", ")}

Generate a 3-act script following ALL the rules above. Use this exact JSON format:
{
  "script": {
    "act1": {
      "type": "POV_HOOK",
      "content": "<POV statement with instant visual clarity - must show value in 3 seconds>",
      "duration": "3s"
    },
    "act2": {
      "type": "VISUAL_TRANSITION",
      "content": "<UGC-style demonstration in a home setting - describe the authentic scene>",
      "duration": "5s"
    },
    "act3": {
      "type": "SCARCITY_CTA",
      "content": "<Orange cart reference + flash sale urgency - mimic affiliate behavior>",
      "duration": "3s"
    }
  },
  "hashtags": ["#TikTokShop", "#TikTokMadeMeBuyIt", "#viral", "<2-3 product-specific hashtags>"],
  "estimatedEngagement": "high"
}

Remember: This script will be used to generate AI video content, so the visual descriptions must be specific and filmable.`;

    const response = await this.createChatCompletion({
      model: this.defaultModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.7,
      response_format: { type: "json_object" },
    });

    const content = response.choices[0]?.message?.content;

    if (!content) {
      throw new OpenAIError("OpenAI returned empty response");
    }

    return content;
  }

  private async handleErrorResponse(response: Response): Promise<never> {
    let errorBody: Record<string, unknown> = {};

    try {
      errorBody = await response.json();
    } catch {
      errorBody = { message: response.statusText };
    }

    const error = errorBody.error as Record<string, unknown> | undefined;
    const message = (error?.message as string) || response.statusText;
    const code = (error?.code as string) || response.status.toString();

    if (response.status === 401) {
      throw new OpenAIError("Invalid API key", code, response.status);
    }

    if (response.status === 403) {
      throw new OpenAIError("Access denied", code, response.status);
    }

    if (response.status === 429) {
      throw new RateLimitError(message);
    }

    if (response.status >= 500) {
      throw new OpenAIError(`OpenAI server error: ${message}`, code, response.status);
    }

    throw new OpenAIError(`OpenAI API error: ${message}`, code, response.status);
  }
}
