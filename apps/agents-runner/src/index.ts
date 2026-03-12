import { config } from "dotenv";
import { PrismaClient } from "@prisma/client";
import { AgentWorker } from "./worker/index.js";
import { ResearchHandler } from "./handlers/ResearchHandler.js";
import { MarketingHandler } from "./handlers/MarketingHandler.js";
import { DesignHandler } from "./handlers/DesignHandler.js";
import { PublishingHandler } from "./handlers/PublishingHandler.js";
import { AnalyticsHandler } from "./handlers/AnalyticsHandler.js";
import { OpenAIService } from "./integrations/OpenAIService.js";
import { LumaVideoService } from "./integrations/LumaVideoService.js";
import { TikTokShopService } from "./integrations/TikTokShopService.js";

config();

const prisma = new PrismaClient();

function validateEnvironment(): void {
  const requiredVars = [
    "DATABASE_URL",
  ];

  const optionalVars = [
    "OPENAI_API_KEY",
    "LUMA_API_KEY", 
    "TIKTOK_APP_KEY",
    "TIKTOK_APP_SECRET",
    "TIKTOK_ACCESS_TOKEN",
    "TIKTOK_SHOP_ID",
  ];

  const missing = requiredVars.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  const missingOptional = optionalVars.filter((key) => !process.env[key]);
  if (missingOptional.length > 0) {
    console.warn(`Warning: Missing optional API keys: ${missingOptional.join(", ")}`);
    console.warn("Some agents may fail without proper API credentials.\n");
  }
}

function initializeServices() {
  console.log("Initializing services...\n");

  const openaiService = new OpenAIService({
    apiKey: process.env.OPENAI_API_KEY,
  });
  console.log("  ✓ OpenAIService initialized");

  const lumaService = new LumaVideoService({
    apiKey: process.env.LUMA_API_KEY,
    pollIntervalMs: parseInt(process.env.LUMA_POLL_INTERVAL_MS || "10000", 10),
    maxPollAttempts: parseInt(process.env.LUMA_MAX_POLL_ATTEMPTS || "60", 10),
  });
  console.log("  ✓ LumaVideoService initialized");

  const tiktokService = new TikTokShopService({
    appKey: process.env.TIKTOK_APP_KEY,
    appSecret: process.env.TIKTOK_APP_SECRET,
    accessToken: process.env.TIKTOK_ACCESS_TOKEN,
    shopId: process.env.TIKTOK_SHOP_ID,
  });
  console.log("  ✓ TikTokShopService initialized\n");

  return { openaiService, lumaService, tiktokService };
}

function initializeHandlers(
  prisma: PrismaClient,
  services: ReturnType<typeof initializeServices>
) {
  console.log("Initializing handlers...\n");

  const researchHandler = new ResearchHandler(prisma);
  console.log("  ✓ ResearchHandler initialized");

  const marketingHandler = new MarketingHandler(prisma, {
    openaiService: services.openaiService,
  });
  console.log("  ✓ MarketingHandler initialized (OpenAI)");

  const designHandler = new DesignHandler(prisma, {
    lumaService: services.lumaService,
  });
  console.log("  ✓ DesignHandler initialized (Luma Labs)");

  const publishingHandler = new PublishingHandler(prisma, {
    shopService: services.tiktokService,
  });
  console.log("  ✓ PublishingHandler initialized (TikTok Shop)");

  const analyticsHandler = new AnalyticsHandler(prisma);
  console.log("  ✓ AnalyticsHandler initialized\n");

  return {
    researchHandler,
    marketingHandler,
    designHandler,
    publishingHandler,
    analyticsHandler,
  };
}

async function main() {
  console.log("\n╔════════════════════════════════════════════════════════════╗");
  console.log("║         TikTok Shop AI Agent - Pipeline Runner             ║");
  console.log("╚════════════════════════════════════════════════════════════╝\n");

  validateEnvironment();

  await prisma.$connect();
  console.log("Database connected successfully.\n");

  const services = initializeServices();
  const handlers = initializeHandlers(prisma, services);

  const worker = new AgentWorker(prisma, {
    researchHandler: handlers.researchHandler,
    marketingHandler: handlers.marketingHandler,
    designHandler: handlers.designHandler,
    publishingHandler: handlers.publishingHandler,
    analyticsHandler: handlers.analyticsHandler,
  });

  const shutdown = async (signal: string) => {
    console.log(`\nReceived ${signal}, gracefully shutting down...`);
    worker.stop();
    await prisma.$disconnect();
    console.log("Shutdown complete.");
    process.exit(0);
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  const pollInterval = parseInt(process.env.POLL_INTERVAL_MS || "10000", 10);
  
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`Starting worker with ${pollInterval}ms polling interval...`);
  console.log("Press Ctrl+C to stop.\n");
  
  await worker.start(pollInterval);
}

main().catch(async (error) => {
  console.error("\n❌ Fatal error:", error);
  await prisma.$disconnect();
  process.exit(1);
});
