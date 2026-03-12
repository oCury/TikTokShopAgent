import { z } from "zod";

export { z };

export const ResearchInputSchema = z.object({
  productUrl: z.string().url().optional(),
  productName: z.string().min(1, "Product name is required"),
  sellingPoints: z.array(z.string()).min(1, "At least one selling point required"),
  targetPrice: z.number().positive().optional(),
  targetAudience: z.string().optional(),
});

export type ResearchInput = z.infer<typeof ResearchInputSchema>;

export const ResearchPayloadSchema = z.object({
  trendingProduct: z.string(),
  medianPrice: z.number().positive(),
  topHooks: z.array(z.string()).min(1),
  competitors: z.array(z.object({
    name: z.string(),
    price: z.number(),
  })).optional(),
  targetAudience: z.string().optional(),
  manualInput: z.boolean().default(true),
});

export type ResearchPayload = z.infer<typeof ResearchPayloadSchema>;

export const ScriptActSchema = z.object({
  type: z.enum(["POV_HOOK", "VISUAL_TRANSITION", "SCARCITY_CTA"]),
  content: z.string().min(1),
  duration: z.string(),
});

export type ScriptAct = z.infer<typeof ScriptActSchema>;

export const MarketingPayloadSchema = z.object({
  script: z.object({
    act1: ScriptActSchema,
    act2: ScriptActSchema,
    act3: ScriptActSchema,
  }),
  hashtags: z.array(z.string()).optional(),
  estimatedEngagement: z.enum(["high", "medium", "low"]).optional(),
});

export type MarketingPayload = z.infer<typeof MarketingPayloadSchema>;

export const CampaignTaskInputSchema = z.object({
  productUrl: z.string().url().optional(),
  researchInput: ResearchInputSchema.optional(),
});

export type CampaignTaskInput = z.infer<typeof CampaignTaskInputSchema>;
