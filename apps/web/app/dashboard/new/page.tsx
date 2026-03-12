"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createCampaign, type CreateCampaignPayload } from "@/actions/campaign";

export default function NewCampaignPage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState<CreateCampaignPayload>({
    productName: "",
    sellingPoints: "",
    targetPrice: "",
    productUrl: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const result = await createCampaign(formData);

      if (result.success) {
        router.push("/dashboard/approvals");
      } else {
        setError(result.error || "Failed to create campaign");
      }
    });
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev: CreateCampaignPayload) => ({ ...prev, [name]: value }));
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Create New Campaign
        </h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Enter your product details to start generating TikTok content
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
            <p className="text-red-700 dark:text-red-400">{error}</p>
          </div>
        )}

        <div>
          <label
            htmlFor="productName"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
          >
            Product Name *
          </label>
          <input
            type="text"
            id="productName"
            name="productName"
            value={formData.productName}
            onChange={handleChange}
            required
            placeholder="e.g., Wireless Earbuds Pro"
            className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors"
          />
        </div>

        <div>
          <label
            htmlFor="sellingPoints"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
          >
            Selling Points * (one per line)
          </label>
          <textarea
            id="sellingPoints"
            name="sellingPoints"
            value={formData.sellingPoints}
            onChange={handleChange}
            required
            rows={5}
            placeholder={"Active noise cancellation\n40-hour battery life\nPremium sound quality\nCompact charging case"}
            className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors resize-none"
          />
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            These will be used to generate your TikTok script hooks
          </p>
        </div>

        <div>
          <label
            htmlFor="targetPrice"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
          >
            Target Price ($) *
          </label>
          <input
            type="number"
            id="targetPrice"
            name="targetPrice"
            value={formData.targetPrice}
            onChange={handleChange}
            required
            min="0.01"
            step="0.01"
            placeholder="29.99"
            className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors"
          />
        </div>

        <div>
          <label
            htmlFor="productUrl"
            className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
          >
            TikTok Shop Product URL (optional)
          </label>
          <input
            type="url"
            id="productUrl"
            name="productUrl"
            value={formData.productUrl}
            onChange={handleChange}
            placeholder="https://shop.tiktok.com/product/123456"
            className="w-full px-4 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors"
          />
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            If provided, the product will be linked in the published video
          </p>
        </div>

        <div className="pt-4">
          <button
            type="submit"
            disabled={isPending}
            className="w-full py-3 px-6 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold transition-colors flex items-center justify-center gap-2"
          >
            {isPending ? (
              <>
                <svg
                  className="animate-spin h-5 w-5"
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
                Creating Campaign...
              </>
            ) : (
              <>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z"
                    clipRule="evenodd"
                  />
                </svg>
                Start Campaign Pipeline
              </>
            )}
          </button>
        </div>

        <div className="bg-gray-50 dark:bg-gray-800/50 rounded-lg p-4 mt-6">
          <h3 className="font-medium text-gray-900 dark:text-white mb-2">
            What happens next?
          </h3>
          <ol className="list-decimal list-inside space-y-1 text-sm text-gray-600 dark:text-gray-400">
            <li>AI generates a viral 3-act video script using GPT-4o</li>
            <li>Luma Labs creates engaging video segments</li>
            <li>You review and approve the content</li>
            <li>Video is published to your TikTok Shop</li>
            <li>Analytics tracks performance metrics</li>
          </ol>
        </div>
      </form>
    </div>
  );
}
