import type { PrismaClient, CampaignTask } from "@prisma/client";
import type { ResearchPayload } from "./ResearchHandler.js";
import type { IOpenAIService } from "../integrations/OpenAIService.js";
import { OpenAIService, OpenAIError } from "../integrations/OpenAIService.js";
import { RateLimitError, TimeoutError } from "../integrations/types.js";

export interface ScriptAct {
  type: "POV_HOOK" | "VISUAL_TRANSITION" | "SCARCITY_CTA";
  content: string;
  duration: string;
}

export interface MarketingPayload {
  script: {
    act1: ScriptAct;
    act2: ScriptAct;
    act3: ScriptAct;
  };
  hashtags?: string[];
  estimatedEngagement?: string;
}

type FetchFn = typeof fetch;

export interface MarketingHandlerOptions {
  openaiService?: IOpenAIService;
  fetchFn?: FetchFn;
  apiUrl?: string;
}

export class MarketingHandler {
  private prisma: PrismaClient;
  private fetchFn: FetchFn | null;
  private apiUrl: string;
  private openaiService: IOpenAIService | null;

  constructor(
    prisma: PrismaClient,
    fetchFnOrOptions?: FetchFn | MarketingHandlerOptions,
    apiUrl?: string
  ) {
    this.prisma = prisma;

    if (typeof fetchFnOrOptions === "function") {
      this.fetchFn = fetchFnOrOptions;
      this.apiUrl = apiUrl || process.env.OPENAI_API_URL || "https://api.openai.com/v1/chat/completions";
      this.openaiService = null;
    } else if (fetchFnOrOptions) {
      this.openaiService = fetchFnOrOptions.openaiService || null;
      this.fetchFn = fetchFnOrOptions.fetchFn || null;
      this.apiUrl = fetchFnOrOptions.apiUrl || process.env.OPENAI_API_URL || "https://api.openai.com/v1/chat/completions";

      if (!this.openaiService && !this.fetchFn) {
        this.openaiService = new OpenAIService();
      }
    } else {
      this.fetchFn = null;
      this.apiUrl = process.env.OPENAI_API_URL || "https://api.openai.com/v1/chat/completions";
      this.openaiService = new OpenAIService();
    }
  }

  async handle(task: CampaignTask): Promise<MarketingPayload> {
    if (!task.researchPayload) {
      throw new Error("Missing research payload: cannot generate marketing script");
    }

    const researchData = task.researchPayload as unknown as ResearchPayload;

    let payload: MarketingPayload;

    if (this.openaiService) {
      payload = await this.generateWithService(researchData);
    } else {
      payload = await this.generateWithFetch(researchData);
    }

    this.validatePayload(payload);

    await this.prisma.campaignTask.update({
      where: { id: task.id },
      data: {
        marketingPayload: payload as unknown as Parameters<typeof this.prisma.campaignTask.update>[0]["data"]["marketingPayload"],
      },
    });

    return payload;
  }

  private async generateWithService(researchData: ResearchPayload): Promise<MarketingPayload> {
    try {
      const content = await this.openaiService!.generateMarketingScript({
        trendingProduct: researchData.trendingProduct,
        medianPrice: researchData.medianPrice,
        topHooks: researchData.topHooks,
      });

      return JSON.parse(content);
    } catch (error) {
      if (error instanceof RateLimitError) {
        throw new Error(`OpenAI rate limit exceeded: ${error.message}`);
      }
      if (error instanceof TimeoutError) {
        throw new Error(`OpenAI timeout: ${error.message}`);
      }
      if (error instanceof OpenAIError) {
        throw new Error(`OpenAI API error: ${error.message}`);
      }
      if (error instanceof SyntaxError) {
        throw new Error("OpenAI returned invalid JSON");
      }
      throw error;
    }
  }

  private async generateWithFetch(researchData: ResearchPayload): Promise<MarketingPayload> {
    if (!this.fetchFn) {
      throw new Error("No marketing generation method configured");
    }

    const prompt = this.buildPrompt(researchData);

    const response = await this.fetchFn(this.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY || ""}`,
      },
      body: JSON.stringify({
        model: "gpt-4o",
        messages: [
          {
            role: "system",
            content:
              "You are a TikTok marketing expert. Generate viral video scripts in strict JSON format.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.7,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      throw new Error(
        `OpenAI API error: ${response.status} ${response.statusText}`
      );
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      throw new Error("OpenAI API returned empty content");
    }

    try {
      return JSON.parse(content);
    } catch {
      throw new Error("OpenAI API returned invalid JSON");
    }
  }

  private buildPrompt(research: ResearchPayload): string {
    return `
Create a TikTok video script for the following product:

Product: ${research.trendingProduct}
Price Point: $${research.medianPrice}
Top Hooks from Research: ${research.topHooks.join(", ")}

Generate a 3-act script in this exact JSON format:
{
  "script": {
    "act1": {
      "type": "POV_HOOK",
      "content": "<attention-grabbing POV statement>",
      "duration": "3s"
    },
    "act2": {
      "type": "VISUAL_TRANSITION",
      "content": "<visual transformation description>",
      "duration": "5s"
    },
    "act3": {
      "type": "SCARCITY_CTA",
      "content": "<urgency-driven call to action with limited stock mention>",
      "duration": "3s"
    }
  },
  "hashtags": ["<relevant hashtags>"],
  "estimatedEngagement": "high|medium|low"
}

Return ONLY the JSON, no additional text.
    `.trim();
  }

  private validatePayload(data: unknown): asserts data is MarketingPayload {
    if (!data || typeof data !== "object") {
      throw new Error("Invalid marketing response: not an object");
    }

    const payload = data as Record<string, unknown>;

    if (!payload.script || typeof payload.script !== "object") {
      throw new Error("Invalid marketing response: missing script");
    }

    const script = payload.script as Record<string, unknown>;

    if (!script.act1 || typeof script.act1 !== "object") {
      throw new Error("Invalid marketing response: missing act1");
    }

    if (!script.act2 || typeof script.act2 !== "object") {
      throw new Error("Invalid marketing response: missing act2");
    }

    if (!script.act3 || typeof script.act3 !== "object") {
      throw new Error("Invalid marketing response: missing act3");
    }

    const act1 = script.act1 as Record<string, unknown>;
    const act2 = script.act2 as Record<string, unknown>;
    const act3 = script.act3 as Record<string, unknown>;

    if (act1.type !== "POV_HOOK") {
      throw new Error("Invalid marketing response: act1 must be POV_HOOK");
    }

    if (act2.type !== "VISUAL_TRANSITION") {
      throw new Error("Invalid marketing response: act2 must be VISUAL_TRANSITION");
    }

    if (act3.type !== "SCARCITY_CTA") {
      throw new Error("Invalid marketing response: act3 must be SCARCITY_CTA");
    }
  }
}
