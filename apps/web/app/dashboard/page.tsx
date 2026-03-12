import Link from "next/link";
import { getAllCampaigns } from "@/actions/campaign";
import { getAnalyticsSummary } from "@/actions/analytics";
import { CampaignTable } from "../components/CampaignTable";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [campaigns, summary] = await Promise.all([
    getAllCampaigns(),
    getAnalyticsSummary(),
  ]);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
          Command Center
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          Monitor your AI-powered TikTok Shop content pipeline
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <StatCard
          title="Total Campaigns"
          value={summary.totalCampaigns}
          color="blue"
        />
        <StatCard
          title="Completed"
          value={summary.completedCampaigns}
          color="green"
        />
        <StatCard
          title="Pending"
          value={summary.pendingCampaigns}
          color="yellow"
        />
        <StatCard
          title="Failed"
          value={summary.failedCampaigns}
          color="red"
        />
      </div>

      {/* Performance Metrics */}
      {summary.completedCampaigns > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <MetricCard
            title="Average ROAS"
            value={summary.averageRoas.toFixed(2)}
            suffix="x"
            icon="📈"
          />
          <MetricCard
            title="Total Views"
            value={formatNumber(summary.totalViews)}
            icon="👁️"
          />
          <MetricCard
            title="Total GMV"
            value={`$${formatNumber(summary.totalGmv)}`}
            icon="💰"
          />
        </div>
      )}

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <Link
          href="/dashboard/new"
          className="flex items-center gap-3 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800 hover:border-blue-400 transition-colors"
        >
          <span className="text-2xl">➕</span>
          <div>
            <h3 className="font-semibold text-blue-900 dark:text-blue-100">New Campaign</h3>
            <p className="text-sm text-blue-700 dark:text-blue-300">Start a new content pipeline</p>
          </div>
        </Link>
        <Link
          href="/dashboard/approvals"
          className="flex items-center gap-3 p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-800 hover:border-yellow-400 transition-colors"
        >
          <span className="text-2xl">✅</span>
          <div>
            <h3 className="font-semibold text-yellow-900 dark:text-yellow-100">Approvals</h3>
            <p className="text-sm text-yellow-700 dark:text-yellow-300">Review pending content</p>
          </div>
        </Link>
        <Link
          href="/dashboard/analytics"
          className="flex items-center gap-3 p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800 hover:border-purple-400 transition-colors"
        >
          <span className="text-2xl">📊</span>
          <div>
            <h3 className="font-semibold text-purple-900 dark:text-purple-100">Analytics</h3>
            <p className="text-sm text-purple-700 dark:text-purple-300">View winning patterns</p>
          </div>
        </Link>
      </div>

      {/* Campaign Table */}
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
        <div className="p-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            All Campaigns
          </h2>
        </div>
        <CampaignTable campaigns={campaigns} />
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  color,
}: {
  title: string;
  value: number;
  color: "blue" | "green" | "yellow" | "red";
}) {
  const colorClasses = {
    blue: "bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800",
    green: "bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800",
    yellow: "bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800",
    red: "bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800",
  };

  const textColors = {
    blue: "text-blue-900 dark:text-blue-100",
    green: "text-green-900 dark:text-green-100",
    yellow: "text-yellow-900 dark:text-yellow-100",
    red: "text-red-900 dark:text-red-100",
  };

  return (
    <div className={`p-4 rounded-lg border ${colorClasses[color]}`}>
      <p className="text-sm text-gray-600 dark:text-gray-400">{title}</p>
      <p className={`text-3xl font-bold ${textColors[color]}`}>{value}</p>
    </div>
  );
}

function MetricCard({
  title,
  value,
  suffix,
  icon,
}: {
  title: string;
  value: string;
  suffix?: string;
  icon: string;
}) {
  return (
    <div className="p-4 bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-xl">{icon}</span>
        <p className="text-sm text-gray-600 dark:text-gray-400">{title}</p>
      </div>
      <p className="text-2xl font-bold text-gray-900 dark:text-white">
        {value}
        {suffix && <span className="text-lg text-gray-500">{suffix}</span>}
      </p>
    </div>
  );
}

function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + "M";
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + "K";
  }
  return num.toString();
}
