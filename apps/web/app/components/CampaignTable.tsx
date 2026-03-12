"use client";

import { useState, useTransition } from "react";
import { retryCampaign } from "@/actions/campaign";
import type { CampaignTask, Asset, PerformanceMetrics } from "@prisma/client";

type CampaignWithRelations = CampaignTask & {
  assets: Asset[];
  performanceMetrics: PerformanceMetrics | null;
};

interface CampaignTableProps {
  campaigns: CampaignWithRelations[];
}

export function CampaignTable({ campaigns }: CampaignTableProps) {
  if (campaigns.length === 0) {
    return (
      <div className="p-8 text-center text-gray-500 dark:text-gray-400">
        No campaigns yet. Create your first campaign to get started.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead className="bg-gray-50 dark:bg-gray-700/50">
          <tr>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Product
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Status
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Assets
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Performance
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Created
            </th>
            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
          {campaigns.map((campaign) => (
            <CampaignRow key={campaign.id} campaign={campaign} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CampaignRow({ campaign }: { campaign: CampaignWithRelations }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleRetry = () => {
    setError(null);
    startTransition(async () => {
      const result = await retryCampaign(campaign.id);
      if (!result.success) {
        setError(result.error || "Failed to retry");
      }
    });
  };

  const researchPayload = campaign.researchPayload as Record<string, unknown> | null;
  const productName = researchPayload?.trendingProduct as string || "Unknown Product";
  
  const errorPayload = getErrorFromPayloads(campaign);

  return (
    <tr className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
      <td className="px-4 py-4">
        <div className="max-w-xs">
          <p className="font-medium text-gray-900 dark:text-white truncate">
            {productName}
          </p>
          {campaign.productUrl && (
            <a
              href={campaign.productUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline truncate block"
            >
              {campaign.productUrl}
            </a>
          )}
        </div>
      </td>
      <td className="px-4 py-4">
        <StatusBadge status={campaign.status} />
        {campaign.status === "FAILED" && errorPayload && (
          <div className="mt-2 max-w-xs">
            <p className="text-xs text-red-600 dark:text-red-400 truncate" title={errorPayload}>
              {errorPayload}
            </p>
          </div>
        )}
        {error && (
          <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>
        )}
      </td>
      <td className="px-4 py-4">
        <div className="flex items-center gap-1">
          <span className="text-sm text-gray-600 dark:text-gray-400">
            {campaign.assets.filter(a => a.type === "VIDEO").length} videos
          </span>
        </div>
      </td>
      <td className="px-4 py-4">
        {campaign.performanceMetrics ? (
          <div className="text-sm">
            <p className="text-gray-900 dark:text-white">
              ROAS: <span className="font-medium">{campaign.performanceMetrics.roas.toFixed(2)}x</span>
            </p>
            <p className="text-gray-500 dark:text-gray-400 text-xs">
              {campaign.performanceMetrics.views.toLocaleString()} views
            </p>
          </div>
        ) : (
          <span className="text-sm text-gray-400 dark:text-gray-500">—</span>
        )}
      </td>
      <td className="px-4 py-4">
        <p className="text-sm text-gray-600 dark:text-gray-400">
          {formatDate(campaign.createdAt)}
        </p>
      </td>
      <td className="px-4 py-4">
        {campaign.status === "FAILED" && (
          <button
            onClick={handleRetry}
            disabled={isPending}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-medium text-white bg-orange-500 hover:bg-orange-600 disabled:bg-orange-300 rounded-lg transition-colors"
          >
            {isPending ? (
              <>
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                    fill="none"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  />
                </svg>
                Retrying...
              </>
            ) : (
              <>
                <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z"
                    clipRule="evenodd"
                  />
                </svg>
                Retry
              </>
            )}
          </button>
        )}
      </td>
    </tr>
  );
}

function StatusBadge({ status }: { status: string }) {
  const statusConfig: Record<string, { bg: string; text: string; label: string }> = {
    PENDING_RESEARCH: {
      bg: "bg-gray-100 dark:bg-gray-700",
      text: "text-gray-700 dark:text-gray-300",
      label: "Research",
    },
    PENDING_MARKETING: {
      bg: "bg-blue-100 dark:bg-blue-900/30",
      text: "text-blue-700 dark:text-blue-300",
      label: "Marketing",
    },
    PENDING_DESIGN: {
      bg: "bg-indigo-100 dark:bg-indigo-900/30",
      text: "text-indigo-700 dark:text-indigo-300",
      label: "Design",
    },
    PENDING_APPROVAL: {
      bg: "bg-yellow-100 dark:bg-yellow-900/30",
      text: "text-yellow-700 dark:text-yellow-300",
      label: "Approval",
    },
    PENDING_PUBLISH: {
      bg: "bg-purple-100 dark:bg-purple-900/30",
      text: "text-purple-700 dark:text-purple-300",
      label: "Publishing",
    },
    COMPLETED: {
      bg: "bg-green-100 dark:bg-green-900/30",
      text: "text-green-700 dark:text-green-300",
      label: "Completed",
    },
    FAILED: {
      bg: "bg-red-100 dark:bg-red-900/30",
      text: "text-red-700 dark:text-red-300",
      label: "Failed",
    },
  };

  const defaultConfig = {
    bg: "bg-gray-100 dark:bg-gray-700",
    text: "text-gray-700 dark:text-gray-300",
    label: "Unknown",
  };

  const config = statusConfig[status] ?? defaultConfig;

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${config.bg} ${config.text}`}
    >
      {config.label}
    </span>
  );
}

function getErrorFromPayloads(campaign: CampaignWithRelations): string | null {
  const payloads = [
    campaign.marketingPayload,
    campaign.designPayload,
    campaign.publishingPayload,
  ];

  for (const payload of payloads) {
    if (payload && typeof payload === "object") {
      const p = payload as Record<string, unknown>;
      if (p.error === true && p.errorMessage) {
        return p.errorMessage as string;
      }
    }
  }

  return null;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}
