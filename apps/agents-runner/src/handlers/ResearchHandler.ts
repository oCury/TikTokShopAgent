import type { PrismaClient, CampaignTask } from "@prisma/client";

export interface ResearchInput {
  productName: string;
  sellingPoints: string[];
  targetPrice?: number;
  targetAudience?: string;
}

export interface ResearchPayload {
  trendingProduct: string;
  medianPrice: number;
  topHooks: string[];
  competitors?: Array<{ name: string; price: number }>;
  targetAudience?: string;
  manualInput?: boolean;
}

type FetchFn = typeof fetch;

export class ResearchHandler {
  private prisma: PrismaClient;
  private fetchFn: FetchFn;
  private apiUrl: string;

  constructor(
    prisma: PrismaClient,
    fetchFn: FetchFn = fetch,
    apiUrl: string = process.env.RESEARCH_API_URL || "https://api.kalodata.com/research"
  ) {
    this.prisma = prisma;
    this.fetchFn = fetchFn;
    this.apiUrl = apiUrl;
  }

  async handle(task: CampaignTask): Promise<ResearchPayload> {
    const existingPayload = task.researchPayload as ResearchPayload | ResearchInput | null;

    let payload: ResearchPayload;

    if (existingPayload && this.isManualInput(existingPayload)) {
      payload = this.processManualInput(existingPayload as ResearchInput);
    } else if (existingPayload && this.isValidResearchPayload(existingPayload)) {
      payload = existingPayload as ResearchPayload;
    } else {
      payload = await this.fetchFromAPI(task);
    }

    await this.prisma.campaignTask.update({
      where: { id: task.id },
      data: {
        researchPayload: payload as unknown as Parameters<typeof this.prisma.campaignTask.update>[0]["data"]["researchPayload"],
      },
    });

    return payload;
  }

  private isManualInput(data: unknown): data is ResearchInput {
    if (!data || typeof data !== "object") return false;
    const input = data as Record<string, unknown>;
    return (
      typeof input.productName === "string" &&
      Array.isArray(input.sellingPoints) &&
      input.sellingPoints.length > 0
    );
  }

  private isValidResearchPayload(data: unknown): data is ResearchPayload {
    if (!data || typeof data !== "object") return false;
    const payload = data as Record<string, unknown>;
    return (
      typeof payload.trendingProduct === "string" &&
      typeof payload.medianPrice === "number" &&
      Array.isArray(payload.topHooks)
    );
  }

  private processManualInput(input: ResearchInput): ResearchPayload {
    const payload: ResearchPayload = {
      trendingProduct: input.productName,
      medianPrice: input.targetPrice || 29.99,
      topHooks: input.sellingPoints,
      targetAudience: input.targetAudience,
      manualInput: true,
    };

    this.validatePayload(payload);
    return payload;
  }

  private async fetchFromAPI(task: CampaignTask): Promise<ResearchPayload> {
    const response = await this.fetchFn(this.apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        productUrl: task.productUrl,
        taskId: task.id,
      }),
    });

    if (!response.ok) {
      throw new Error(
        `Research API error: ${response.status} ${response.statusText}`
      );
    }

    const data = await response.json();
    this.validatePayload(data);

    return {
      trendingProduct: data.trendingProduct,
      medianPrice: data.medianPrice,
      topHooks: data.topHooks,
      competitors: data.competitors,
      targetAudience: data.targetAudience,
    };
  }

  private validatePayload(data: unknown): asserts data is ResearchPayload {
    if (!data || typeof data !== "object") {
      throw new Error("Invalid research response: not an object");
    }

    const payload = data as Record<string, unknown>;

    if (typeof payload.trendingProduct !== "string") {
      throw new Error("Invalid research response: missing trendingProduct");
    }

    if (typeof payload.medianPrice !== "number") {
      throw new Error("Invalid research response: missing medianPrice");
    }

    if (payload.medianPrice < 0) {
      throw new Error("Invalid research response: medianPrice must be positive");
    }

    if (!Array.isArray(payload.topHooks)) {
      throw new Error("Invalid research response: missing topHooks array");
    }

    if (payload.topHooks.length === 0) {
      throw new Error("Invalid research response: topHooks cannot be empty");
    }
  }
}
