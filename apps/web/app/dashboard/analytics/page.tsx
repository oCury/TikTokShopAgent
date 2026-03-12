import { getWinningPatterns, getAnalyticsSummary, getTopPerformingCampaigns } from "@/actions/analytics";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const [patterns, summary, topCampaigns] = await Promise.all([
    getWinningPatterns(),
    getAnalyticsSummary(),
    getTopPerformingCampaigns(5),
  ]);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
          Analytics & Feedback Loop
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          AI-discovered winning patterns from your top-performing campaigns
        </p>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <StatCard
          title="Winning Patterns"
          value={summary.winningPatternsCount}
          icon="🏆"
        />
        <StatCard
          title="Avg ROAS"
          value={`${summary.averageRoas.toFixed(2)}x`}
          icon="📈"
        />
        <StatCard
          title="Total Views"
          value={formatNumber(summary.totalViews)}
          icon="👁️"
        />
        <StatCard
          title="Total GMV"
          value={`$${formatNumber(summary.totalGmv)}`}
          icon="💰"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Winning Patterns Leaderboard */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
          <div className="p-4 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <span>🎯</span>
              Winning Patterns Leaderboard
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Hooks and visual styles with ROAS &gt; 2.0x
            </p>
          </div>
          
          {patterns.length > 0 ? (
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {patterns.map((pattern, index) => (
                <div key={pattern.id} className="p-4">
                  <div className="flex items-start gap-4">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-yellow-400 to-orange-500 flex items-center justify-center text-white font-bold text-sm">
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300">
                          {pattern.averageRoas.toFixed(2)}x ROAS
                        </span>
                      </div>
                      <div className="mb-2">
                        <p className="text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                          Winning Hook
                        </p>
                        <p className="text-sm text-gray-900 dark:text-white">
                          &ldquo;{pattern.hookText}&rdquo;
                        </p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                          Visual Style
                        </p>
                        <p className="text-sm text-gray-600 dark:text-gray-300">
                          {pattern.visualStyle}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 text-center">
              <div className="text-4xl mb-3">🔍</div>
              <p className="text-gray-500 dark:text-gray-400">
                No winning patterns discovered yet.
              </p>
              <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">
                Patterns are extracted from campaigns with ROAS &gt; 2.0x
              </p>
            </div>
          )}
        </div>

        {/* Top Performing Campaigns */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
          <div className="p-4 border-b border-gray-200 dark:border-gray-700">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white flex items-center gap-2">
              <span>🚀</span>
              Top Performing Campaigns
            </h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              Your highest ROAS campaigns
            </p>
          </div>

          {topCampaigns.length > 0 ? (
            <div className="divide-y divide-gray-200 dark:divide-gray-700">
              {topCampaigns.map((campaign, index) => {
                const researchPayload = campaign.researchPayload as Record<string, unknown> | null;
                const productName = researchPayload?.trendingProduct as string || "Unknown Product";
                
                return (
                  <div key={campaign.id} className="p-4">
                    <div className="flex items-center gap-4">
                      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gradient-to-br from-purple-400 to-pink-500 flex items-center justify-center text-white font-bold text-sm">
                        {index + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-900 dark:text-white truncate">
                          {productName}
                        </p>
                        {campaign.performanceMetrics && (
                          <div className="flex items-center gap-4 mt-1 text-sm">
                            <span className="text-green-600 dark:text-green-400 font-medium">
                              {campaign.performanceMetrics.roas.toFixed(2)}x ROAS
                            </span>
                            <span className="text-gray-500 dark:text-gray-400">
                              {campaign.performanceMetrics.views.toLocaleString()} views
                            </span>
                            <span className="text-gray-500 dark:text-gray-400">
                              ${campaign.performanceMetrics.gmv.toFixed(2)} GMV
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-8 text-center">
              <div className="text-4xl mb-3">📊</div>
              <p className="text-gray-500 dark:text-gray-400">
                No completed campaigns with metrics yet.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Learning Insights */}
      {patterns.length > 0 && (
        <div className="mt-8 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-900/20 dark:to-purple-900/20 rounded-lg border border-blue-200 dark:border-blue-800 p-6">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
            <span>💡</span>
            AI Learning Insights
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Most Effective Hook Pattern
              </p>
              <p className="text-gray-900 dark:text-white bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700">
                &ldquo;{patterns[0]?.hookText || "N/A"}&rdquo;
              </p>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Best Visual Style
              </p>
              <p className="text-gray-900 dark:text-white bg-white dark:bg-gray-800 p-3 rounded-lg border border-gray-200 dark:border-gray-700">
                {patterns[0]?.visualStyle || "N/A"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: string | number;
  icon: string;
}) {
  return (
    <div className="bg-white dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
      <div className="flex items-center gap-2 mb-1">
        <span className="text-lg">{icon}</span>
        <p className="text-sm text-gray-600 dark:text-gray-400">{title}</p>
      </div>
      <p className="text-2xl font-bold text-gray-900 dark:text-white">{value}</p>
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
