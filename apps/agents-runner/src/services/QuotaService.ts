import type { PrismaClient } from "@prisma/client";

export class QuotaExceededError extends Error {
  constructor(
    public readonly currentCount: number,
    public readonly limit: number
  ) {
    super(
      `Daily video quota exceeded: ${currentCount}/${limit} videos generated today. Try again tomorrow.`
    );
    this.name = "QuotaExceededError";
  }
}

export interface IQuotaService {
  checkDailyVideoQuota(): Promise<boolean>;
  getDailyVideoCount(): Promise<number>;
  getDailyVideoLimit(): Promise<number>;
}

export class QuotaService implements IQuotaService {
  private prisma: PrismaClient;
  private defaultLimit: number;

  constructor(prisma: PrismaClient, defaultLimit: number = 10) {
    this.prisma = prisma;
    this.defaultLimit = defaultLimit;
  }

  async checkDailyVideoQuota(): Promise<boolean> {
    const [count, limit] = await Promise.all([
      this.getDailyVideoCount(),
      this.getDailyVideoLimit(),
    ]);

    return count < limit;
  }

  async getDailyVideoCount(): Promise<number> {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const count = await this.prisma.asset.count({
      where: {
        type: "VIDEO",
        createdAt: {
          gte: startOfDay,
        },
      },
    });

    return count;
  }

  async getDailyVideoLimit(): Promise<number> {
    const config = await this.prisma.systemConfig.findUnique({
      where: { key: "DAILY_VIDEO_LIMIT" },
    });

    return config?.value ?? this.defaultLimit;
  }

  async assertQuotaAvailable(): Promise<void> {
    const [count, limit] = await Promise.all([
      this.getDailyVideoCount(),
      this.getDailyVideoLimit(),
    ]);

    if (count >= limit) {
      throw new QuotaExceededError(count, limit);
    }
  }
}
