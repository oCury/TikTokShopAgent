import type { PrismaClient, CampaignTask, TaskStatus } from "@prisma/client";
import { ResearchHandler } from "../handlers/ResearchHandler.js";
import { MarketingHandler } from "../handlers/MarketingHandler.js";
import { DesignHandler, QuotaExceededError } from "../handlers/DesignHandler.js";
import { PublishingHandler } from "../handlers/PublishingHandler.js";
import { AnalyticsHandler } from "../handlers/AnalyticsHandler.js";

export interface BaseHandler {
  handle(task: CampaignTask): Promise<unknown>;
}

type PayloadField = "researchPayload" | "marketingPayload" | "designPayload" | "publishingPayload" | "analyticsPayload";

type HandlerConfig = {
  status: TaskStatus;
  nextStatus: TaskStatus | null;
  handler: BaseHandler;
  payloadField: PayloadField;
  skipIfProcessed?: boolean;
};

export interface AgentWorkerOptions {
  researchHandler?: BaseHandler;
  marketingHandler?: BaseHandler;
  designHandler?: BaseHandler;
  publishingHandler?: BaseHandler;
  analyticsHandler?: BaseHandler;
}

export class AgentWorker {
  private prisma: PrismaClient;
  private handlers: HandlerConfig[];
  private intervalId: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(prisma: PrismaClient, options: AgentWorkerOptions = {}) {
    this.prisma = prisma;

    this.handlers = [
      {
        status: "PENDING_RESEARCH",
        nextStatus: "PENDING_MARKETING",
        handler: options.researchHandler || new ResearchHandler(prisma),
        payloadField: "researchPayload",
      },
      {
        status: "PENDING_MARKETING",
        nextStatus: "PENDING_DESIGN",
        handler: options.marketingHandler || new MarketingHandler(prisma),
        payloadField: "marketingPayload",
      },
      {
        status: "PENDING_DESIGN",
        nextStatus: "PENDING_APPROVAL",
        handler: options.designHandler || new DesignHandler(prisma),
        payloadField: "designPayload",
      },
      {
        status: "PENDING_PUBLISH",
        nextStatus: "COMPLETED",
        handler: options.publishingHandler || new PublishingHandler(prisma),
        payloadField: "publishingPayload",
      },
      {
        status: "COMPLETED",
        nextStatus: null,
        handler: options.analyticsHandler || new AnalyticsHandler(prisma),
        payloadField: "analyticsPayload",
        skipIfProcessed: true,
      },
    ];
  }

  async start(intervalMs: number = 5000): Promise<void> {
    console.log(`AgentWorker starting with ${intervalMs}ms polling interval`);

    this.intervalId = setInterval(async () => {
      if (!this.isProcessing) {
        await this.processOnce();
      }
    }, intervalMs);

    await this.processOnce();
  }

  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    console.log("AgentWorker stopped");
  }

  async processOnce(): Promise<void> {
    this.isProcessing = true;

    try {
      for (const handlerConfig of this.handlers) {
        const processed = await this.processTasksForStatus(handlerConfig);
        if (processed) {
          break;
        }
      }
    } finally {
      this.isProcessing = false;
    }
  }

  private async processTasksForStatus(config: HandlerConfig): Promise<boolean> {
    const whereClause: Record<string, unknown> = { status: config.status };

    if (config.skipIfProcessed) {
      whereClause.performanceMetrics = { is: null };
    }

    const task = await this.prisma.campaignTask.findFirst({
      where: whereClause,
      orderBy: { createdAt: "asc" },
    });

    if (!task) {
      return false;
    }

    console.log(`Processing task ${task.id} with status ${task.status}`);

    try {
      const handlerResult = await config.handler.handle(task);

      if (config.nextStatus) {
        await this.prisma.campaignTask.update({
          where: { id: task.id },
          data: { 
            status: config.nextStatus,
            [config.payloadField]: handlerResult,
          },
        });
        console.log(`Task ${task.id} transitioned to ${config.nextStatus}`);
      } else {
        await this.prisma.campaignTask.update({
          where: { id: task.id },
          data: { 
            [config.payloadField]: handlerResult,
          },
        });
        console.log(`Task ${task.id} analytics processed (no status change)`);
      }

      return true;
    } catch (error) {
      if (error instanceof QuotaExceededError) {
        console.warn(
          `⚠️ Task ${task.id} deferred: ${error.message}. Will retry when quota resets.`
        );
        return false;
      }

      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";

      console.error(`Task ${task.id} failed: ${errorMessage}`);

      await this.prisma.campaignTask.update({
        where: { id: task.id },
        data: {
          status: "FAILED",
          [config.payloadField]: {
            error: true,
            errorMessage,
            failedAt: new Date().toISOString(),
          },
        },
      });
      return true;
    }
  }
}
