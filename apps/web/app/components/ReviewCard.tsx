"use client";

import { useState, useTransition } from "react";
import {
  submitApproval,
  type PendingApprovalTask,
  type MarketingPayload,
} from "../../src/actions/approval";

interface ReviewCardProps {
  task: PendingApprovalTask;
}

export function ReviewCard({ task }: ReviewCardProps) {
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState("");
  const [showFeedbackInput, setShowFeedbackInput] = useState(false);
  const [actionResult, setActionResult] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const marketingPayload = task.marketingPayload as MarketingPayload | null;
  const videoAssets = task.assets.filter((asset) => asset.type === "VIDEO");

  const handleApprove = () => {
    startTransition(async () => {
      const result = await submitApproval(task.id, true);
      if (result.success) {
        setActionResult({ type: "success", message: result.message });
      } else {
        setActionResult({ type: "error", message: result.error || result.message });
      }
    });
  };

  const handleReject = () => {
    if (!showFeedbackInput) {
      setShowFeedbackInput(true);
      return;
    }

    startTransition(async () => {
      const result = await submitApproval(task.id, false, feedback || undefined);
      if (result.success) {
        setActionResult({ type: "success", message: result.message });
      } else {
        setActionResult({ type: "error", message: result.error || result.message });
      }
    });
  };

  const cancelReject = () => {
    setShowFeedbackInput(false);
    setFeedback("");
  };

  if (actionResult?.type === "success") {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-6">
        <div className="flex items-center justify-center h-40">
          <div className="text-center">
            <div className="text-green-500 dark:text-green-400 text-4xl mb-2">
              ✓
            </div>
            <p className="text-gray-600 dark:text-gray-400">
              {actionResult.message}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      {videoAssets.length > 0 && videoAssets[0] && (
        <div className="aspect-video bg-black">
          <video
            className="w-full h-full object-contain"
            controls
            playsInline
            preload="metadata"
          >
            <source src={videoAssets[0].storageUrl} type="video/mp4" />
            Your browser does not support the video tag.
          </video>
        </div>
      )}

      {videoAssets.length === 0 && (
        <div className="aspect-video bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
          <span className="text-gray-400 dark:text-gray-500">
            No video available
          </span>
        </div>
      )}

      <div className="p-4 space-y-4">
        <div>
          <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
            Product
          </h3>
          <p className="text-gray-900 dark:text-white truncate">
            {task.productUrl || "No product URL"}
          </p>
        </div>

        {marketingPayload?.script && (
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-medium text-blue-600 dark:text-blue-400">
                Hook (Act 1)
              </h4>
              <p className="text-sm text-gray-700 dark:text-gray-300">
                {marketingPayload.script.act1?.content || "N/A"}
              </p>
            </div>

            <div>
              <h4 className="text-sm font-medium text-purple-600 dark:text-purple-400">
                Visual (Act 2)
              </h4>
              <p className="text-sm text-gray-700 dark:text-gray-300">
                {marketingPayload.script.act2?.content || "N/A"}
              </p>
            </div>

            <div>
              <h4 className="text-sm font-medium text-orange-600 dark:text-orange-400">
                CTA (Act 3)
              </h4>
              <p className="text-sm text-gray-700 dark:text-gray-300">
                {marketingPayload.script.act3?.content || "N/A"}
              </p>
            </div>
          </div>
        )}

        {marketingPayload?.caption && (
          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-1">
              Caption
            </h3>
            <p className="text-sm text-gray-700 dark:text-gray-300">
              {marketingPayload.caption}
            </p>
          </div>
        )}

        {videoAssets.length > 1 && (
          <div>
            <h3 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-2">
              Video Segments ({videoAssets.length})
            </h3>
            <div className="flex gap-2 overflow-x-auto">
              {videoAssets.map((asset, index) => (
                <div
                  key={asset.id}
                  className="flex-shrink-0 w-20 h-20 bg-gray-100 dark:bg-gray-700 rounded flex items-center justify-center"
                >
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Seg {index + 1}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {showFeedbackInput && (
          <div className="space-y-2">
            <label
              htmlFor={`feedback-${task.id}`}
              className="block text-sm font-medium text-gray-700 dark:text-gray-300"
            >
              Rejection Reason (optional)
            </label>
            <textarea
              id={`feedback-${task.id}`}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Enter feedback for regeneration..."
              className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-transparent"
              rows={2}
              disabled={isPending}
            />
          </div>
        )}

        {actionResult?.type === "error" && (
          <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-md">
            <p className="text-sm text-red-600 dark:text-red-400">
              {actionResult.message}
            </p>
          </div>
        )}

        <div className="flex gap-3 pt-2">
          {showFeedbackInput ? (
            <>
              <button
                onClick={cancelReject}
                disabled={isPending}
                className="flex-1 px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 rounded-md hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={isPending}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isPending ? (
                  <>
                    <LoadingSpinner />
                    Processing...
                  </>
                ) : (
                  "Confirm Reject"
                )}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={handleReject}
                disabled={isPending}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-md hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Reject & Regenerate
              </button>
              <button
                onClick={handleApprove}
                disabled={isPending}
                className="flex-1 px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-md hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isPending ? (
                  <>
                    <LoadingSpinner />
                    Processing...
                  </>
                ) : (
                  "Approve & Publish"
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function LoadingSpinner() {
  return (
    <svg
      className="animate-spin h-4 w-4"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}
