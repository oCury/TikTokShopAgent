import { getPendingApprovals } from "../../../src/actions/approval";
import { ReviewCard } from "../../components/ReviewCard";

export const dynamic = "force-dynamic";

export default async function ApprovalsPage() {
  const pendingTasks = await getPendingApprovals();

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Content Approvals
        </h1>
        <p className="mt-1 text-gray-600 dark:text-gray-400">
          Review AI-generated video content before publishing to TikTok Shop
        </p>
      </div>

      {pendingTasks.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-gray-400 dark:text-gray-500 text-5xl mb-4">
            ✓
          </div>
          <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
            All caught up!
          </h2>
          <p className="text-gray-600 dark:text-gray-400">
            No content pending approval at the moment.
          </p>
        </div>
      ) : (
        <>
          <div className="mb-4">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200">
              {pendingTasks.length} pending review{pendingTasks.length !== 1 ? "s" : ""}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {pendingTasks.map((task) => (
              <ReviewCard key={task.id} task={task} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
