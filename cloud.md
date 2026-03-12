# Task: MonoRepo Setup with Turborepo
Initialize a Turborepo project using npm/pnpm workspaces.
1. Create an `apps/web` directory for a Next.js (App Router) application. This will be the UI dashboard to monitor the agents.
2. Create an `apps/agents-runner` directory for a Node.js background worker application. This will host the 5 agents.
3. Create a `packages/database` directory to hold the shared Prisma schema and generated Prisma Client.
4. Create a `packages/types` directory containing shared Zod schemas to ensure strict typing between the UI and the agents.
# Task: Database Schema for Agent Orchestration
Update the Prisma schema in `packages/database` to act as a State Machine and Message Queue.
1. Create a `CampaignTask` model. This table MUST include a `status` enum field (e.g., PENDING_RESEARCH, PENDING_MARKETING, PENDING_DESIGN, PENDING_PUBLISH, COMPLETED, FAILED).
2. Create an `Asset` model to store references to images/videos. ALL media must be related to a `CampaignTask` via programmatic UUIDs. The system must natively handle media relations in the database without requiring manual filename matching or renaming.
3. Create a `PerformanceData` model linked to the `CampaignTask` to store metrics for the Analytics Agent.
4. Expose repository functions to cleanly create, update status, and fetch pending tasks for each agent type.
# Task: Agent Runner Implementation
In the `apps/agents-runner` package, build a polling mechanism to process tasks from the database.
1. Create an `AgentWorker` class that polls the `CampaignTask` table every X seconds for tasks matching specific statuses.
2. Implement 5 isolated handlers: `ResearchHandler`, `MarketingHandler`, `DesignHandler`, `PublishingHandler`, and `AnalyticsHandler`.
3. When `ResearchHandler` finishes, it must update the task status to `PENDING_MARKETING` and save the payload to the database.
4. Ensure strict error handling. If an agent fails (e.g., an API timeout), the task status should be marked as `FAILED` with a logged error message, preventing the entire runner from crashing.

# Phase 5: Agent Runner & Mocked Nodes (TDD Approach)
You are acting as a Senior Backend Engineer. We are now building the core engine in `apps/agents-runner`. Do NOT write the implementation code before the tests.

# Step 1: Write Tests for the Polling Orchestrator
Create integration tests for an `AgentWorker` class.
1. Mock a database scenario where a `CampaignTask` exists with status `PENDING_RESEARCH`.
2. Write a test asserting that the `AgentWorker` correctly fetches this task, passes it to the `ResearchHandler`, and subsequently updates the status to `PENDING_MARKETING`.
3. Write a test ensuring that if a handler throws an error, the task status is updated to `FAILED` and the error is logged in `errorMessage`, preventing the runner from crashing.

# Step 2: Write Tests for Research and Marketing Handlers
1. **ResearchHandler Test**: Mock an external API (simulating Kalodata/TikTok trends). Assert that the handler extracts a JSON payload containing `trendingProduct`, `medianPrice`, and `topHooks`, saving it to the `researchPayload` field in the database.
2. **MarketingHandler Test**: Mock the OpenAI API. Assert that the handler reads the `researchPayload` and outputs a strict JSON containing a 3-act script (Act 1: POV hook, Act 2: Visual transition, Act 3: Scarcity CTA), saving it to the `marketingPayload` field.

# Step 3: Implement the Runner and Handlers
Only after the tests are written and failing, implement the actual logic to make them pass:
1. Create the `AgentWorker` polling mechanism using `setInterval` or a robust queue if preferred.
2. Implement `ResearchHandler` and `MarketingHandler` using the exact mocked logic defined in the tests.

# Step 4: Execute and Verify
1. Run the test suite for `apps/agents-runner` within the Dockerized test environment.
2. Output the test execution results. Stop and wait for my instructions. Do not proceed to the Design/Video generation agents yet.

# Phase 6: Design and Publishing Agents (TDD Approach)
You are acting as a Senior Backend Engineer. We are implementing the content generation and publishing nodes in `apps/agents-runner`. Do NOT write the implementation code before the tests.

# CRITICAL ARCHITECTURAL RULE: Media Relations
When handling generated media, the system MUST relate assets programmatically using strict database foreign keys (`campaignTaskId` UUID). Do NOT use filename parsing, string matching, or require specific filename formats to associate a video/image with a campaign.

# Step 1: Write Tests for Design and Publishing Handlers
1. **DesignHandler Test**:
   - Mock external Video AI APIs (e.g., Luma, Runway, or Flow).
   - Assert that the handler reads the `marketingPayload` (the 3-act script: POV, Transition, CTA).
   - Assert that it "generates" the 3 video segments and saves them as 3 distinct `Asset` records (type `VIDEO`) in the database, correctly linked via `campaignTaskId`.
   - Assert that the task status transitions from `PENDING_DESIGN` to `PENDING_PUBLISH`.

2. **PublishingHandler Test**:
   - Mock the external TikTok Shop / Social Media Publishing API.
   - Assert that the handler retrieves the `Asset` records and the `marketingPayload` (for the caption/headline).
   - Assert that it "uploads" the content and transitions the task status from `PENDING_PUBLISH` to `COMPLETED`.

# Step 2: Implement the Handlers
Only after the tests are written and failing, implement the logic:
1. `DesignHandler`: Extract the 3 acts from the marketing JSON, call the mocked video generation for each, and use Prisma to create the `Asset` rows with the returned mock URLs.
2. `PublishingHandler`: Gather the compiled video assets and caption, simulate the upload, and mark as completed.

# Step 3: Execute and Verify
1. Run the test suite for `apps/agents-runner` within the Dockerized test environment.
2. Output the test execution results. Stop and wait for my instructions. Do not proceed to the Analytics agent yet.

# Phase 7: Analytics Agent & Feedback Loop (TDD Approach)
You are acting as a Senior Backend Engineer. We are implementing the final node: the Analytics Agent. Do NOT write the implementation code before the tests.

# Step 1: Write Tests for the Analytics Handler
1. **AnalyticsHandler Test**:
   - Mock an external metrics API (e.g., TikTok Shop Seller Center / Kalodata).
   - Create a test scenario where a `CampaignTask` is `COMPLETED`.
   - Assert that the handler fetches the campaign, reads the mocked performance data (Views, CTR, GMV, ROAS), and saves it to the `PerformanceMetrics` model via the strict `campaignTaskId` UUID.
   - Assert the feedback loop: Write a test ensuring that if a campaign has a ROAS > 2.0 (profitable), the handler extracts the `POV_HOOK` and `VISUAL_TRANSITION` from the `marketingPayload` and saves it to a new `WinningPatterns` database model.

# Step 2: Update Schema & Implement the Handler
Only after the tests are written and failing, implement the logic:
1. Update `schema.prisma` to include a `WinningPatterns` model (id, hookText, visualStyle, averageRoas). Run the migration in the test DB.
2. Implement the `AnalyticsHandler` to poll for `COMPLETED` tasks, fetch metrics, update `PerformanceMetrics`, and populate `WinningPatterns` if successful.

# Step 3: Execute and Verify
1. Run the complete test suite for `apps/agents-runner` and `packages/database` within the Dockerized test environment.
2. Output the test execution results.
3. If all tests pass, output a Mermaid.js diagram (`mermaid` code block) visualizing the complete State Machine, showing the 5 agents (Research -> Marketing -> Design -> Publish -> Analytics) and their interaction with the PostgreSQL database.

# Phase 8: Human-in-the-Loop & Real API Preparation
You are acting as a Senior Backend Engineer. We are now preparing to transition from mocked APIs to real integrations, starting with a safety mechanism.

# Step 1: Update the State Machine (TDD First)
1. In `packages/database`, update the `TaskStatus` enum in `schema.prisma` to include a new state: `PENDING_APPROVAL`. Run the migration.
2. Update the `DesignHandler` tests: It must now transition the task from `PENDING_DESIGN` to `PENDING_APPROVAL` (instead of `PENDING_PUBLISH`) after creating the video assets.
3. Write a new test for an `ApprovalService` (or a dedicated endpoint in `apps/web`) that accepts a `campaignTaskId` and a boolean `approved`. 
   - If true, transition to `PENDING_PUBLISH`. 
   - If false, transition to `FAILED` with an "Approval Rejected" log.
4. Update the `PublishingHandler` tests to only poll for tasks with `PENDING_PUBLISH`.

# Step 2: Implement Real Integration Stubs for the Design Agent
1. In `apps/agents-runner`, create an `integrations` folder.
2. Build an `ImageGeneratorService` and a `VideoGeneratorService` interface. 
3. Implement the actual API calling logic for the Design Agent (e.g., using fetch or official SDKs for OpenAI/Nano Banana/Luma). 
   - *Constraint:* Use environment variables (`process.env.IMAGE_API_KEY`, `process.env.VIDEO_API_KEY`) for all authentication.
   - *Constraint:* Add robust error handling (try/catch) that specifically catches API rate limits or timeout errors and throws them back to the Orchestrator to mark the task as `FAILED`.
4. Swap the mocked generation in the `DesignHandler` implementation with these new services, ensuring the UUID relation logic remains strictly intact.

# Step 3: Verify and Commit
1. Run the entire test suite to ensure the new `PENDING_APPROVAL` state doesn't break the existing flow.
2. Output the test results. Wait for my instructions before executing the Publishing API integration.

# Phase 9: The Human-in-the-Loop Dashboard (Next.js UI)
You are acting as a Senior Frontend Engineer. We are now building the UI in `apps/web` (Next.js App Router with Tailwind CSS) to allow human review of the generated AI videos.

# Step 1: Server Actions for Data Fetching
1. In `apps/web/src/actions/approval.ts`, create a Server Action `getPendingApprovals()`.
   - It must query the shared `@repo/database` (Prisma) for all `CampaignTask` records where `status === 'PENDING_APPROVAL'`.
   - **CRITICAL:** Include the related `Asset` records (to get the video URLs) and the `marketingPayload` (to display the generated script/caption).
2. Create a Server Action `submitApproval(taskId: string, approved: boolean, feedback?: string)` that wraps the `ApprovalService.processApproval` logic we built in Phase 8. It must revalidate the Next.js path after execution to update the UI.

# Step 2: The Approval Dashboard UI
1. Create a route at `apps/web/app/dashboard/approvals/page.tsx`.
2. Fetch the pending tasks using the Server Action from Step 1.
3. Build a clean, Tailwind-styled grid layout displaying each pending task as a "Review Card".
   - Each card must contain an HTML5 `<video>` player securely loading the asset `storageUrl`.
   - Display the hook and caption text extracted from the `marketingPayload`.
   - Include two primary action buttons: a green "Approve & Publish" button and a red "Reject & Regenerate" button.
   - Implement client-side state (e.g., using `useTransition` or `useFormStatus`) to show loading spinners on the buttons while the Server Action processes the decision.

# Step 3: Type Safety & Architecture Verification
1. Ensure all data passed between the Server Actions and Client Components is strictly typed using the generated Prisma Client types from `packages/database`.
2. Do not implement complex authentication yet. Focus solely on the core loop: Fetching the pending tasks -> Displaying the video -> Submitting the approval -> Updating the DB state.

Execute these steps and implement the UI. Once completed, output a summary of the created components and any required steps to run the Next.js dev server.

# Phase 10: Real TikTok Shop API Integration
You are acting as a Senior Backend Engineer. We are now replacing the mocked publishing logic with the real TikTok API integration in `apps/agents-runner`.

# Step 1: Environment & Authentication Setup
1. Define the necessary environment variables in `.env` for TikTok API authentication:
   - `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET`, `TIKTOK_ACCESS_TOKEN`, `TIKTOK_SHOP_ID`.
2. Create a utility class `TikTokAuthClient` to handle access token validation and refresh logic if necessary.

# Step 2: Implement the TikTokPublishingService
1. In `apps/agents-runner/src/integrations/`, create `TikTokPublishingService.ts`.
2. Implement an async function `publishVideoToTikTok(videoUrl: string, caption: string, productUrl?: string)`.
   - **Video Upload:** The API usually requires pulling the video from the `storageUrl` (our `Asset` record) and uploading it to TikTok's servers (often via a multipart form or direct URL upload depending on the specific API version).
   - **Product Link:** If `productUrl` exists in the `CampaignTask`, the API call MUST attach the product anchor to the video post so the TikTok Shop cart icon appears.
   - **Error Handling:** Implement strict `try/catch` blocks for network timeouts, invalid tokens, or media format rejections. Throw specific custom errors (e.g., `TikTokAPIError`).

# Step 3: Update the PublishingHandler
1. Open the existing `PublishingHandler` that currently uses the mock.
2. Replace the mock with the newly created `TikTokPublishingService.publishVideoToTikTok`.
3. Ensure the handler properly pulls the related `Asset` (where `type === 'VIDEO'`), the caption from `publishingPayload`, and the `productUrl` from the `CampaignTask`.
4. If the real API call succeeds, transition the task to `COMPLETED`.
5. If the API call fails, catch the error, log the exact API response in `publishingPayload.errorDetails`, and transition the task to `FAILED`.

# Step 4: Verification
1. Run the test suite to ensure the handler still correctly processes the state machine logic (mocking the new `TikTokPublishingService` in the tests).
2. Output a summary of the implemented integration and any steps required to obtain the real TikTok Developer credentials.

# Phase 11: Production Readiness & Documentation
You are acting as a Senior DevOps and Full-Stack Engineer. We are now preparing the Turborepo for a production deployment.

# Step 1: Production Docker Compose
Create a `docker-compose.prod.yml` at the root of the workspace. This file must orchestrate the production environment:
1. **db**: PostgreSQL 16 container with persistent volume mapping.
2. **web**: The Next.js dashboard. It must depend on the `db`. Build context should target `apps/web`.
3. **agents-runner**: The Node.js background worker. It must depend on the `db`. Build context should target `apps/agents-runner`.
4. Ensure environment variables (Database URLs, API Keys for OpenAI/TikTok/VideoGeneration) are passed cleanly using an `.env.prod` file.

# Step 2: The README.md
Create a highly professional `README.md` at the root of the repository. It must include:
1. **Project Title & Description**: "TikTok Shop AI Agent" - An autonomous, state-machine-driven pipeline for researching, generating, and publishing TikTok Shop video content.
2. **Architecture Overview**: Briefly explain the Turborepo structure (Next.js UI, Node.js Workers, Shared Prisma Database). Mention the "Human-in-the-Loop" approval flow.
3. **The Pipeline**: Detail the 5 stages (Research -> Marketing -> Design -> Publish -> Analytics).
4. **Getting Started**: Clear instructions on how to install dependencies (`npm install` or `pnpm install`), run the Dockerized test database, push the Prisma schema, and start the development servers.
5. **Production Deployment**: Instructions on how to run `docker-compose -f docker-compose.prod.yml up -d`.

# Step 3: Execution
1. Generate these two files.
2. Output a brief summary of the steps needed to build the Docker images for the `web` and `agents-runner` apps.

# Phase 12: Real API Integrations & Polling Engine
You are acting as a Senior Backend Engineer strictly following TDD and the "Akita Way". We are now replacing the mock integrations in `apps/agents-runner` with real API SDKs/HTTP calls using the documentation provided in the chat context. 

Read the provided docs for OpenAI, Luma Labs, and TikTok Shop Open API before implementing.

# Step 1: Human-Input Research Adaptation
1. Modify the `CampaignTask` creation flow (and its validation schemas in `packages/types`) to accept a manual `researchPayload` input (e.g., a simple string containing the product URL and key selling points).
2. Update the `ResearchHandler` to simply validate this manual input and transition the state to `PENDING_MARKETING` without calling any external scraping APIs. Update the respective tests.

# Step 2: Marketing Agent (OpenAI API)
1. Implement `OpenAIService.ts` using the official OpenAI API reference.
2. It must accept the manual `researchPayload` and return a strict JSON object matching our 3-act script schema (Hook, Visual Transition, CTA).
3. Update `MarketingHandler.ts` to use this service.
4. **TDD Constraint:** Write tests mocking the `fetch` or `openai` SDK call to simulate a successful GPT-4o response before implementing the actual service.

# Step 3: Design Agent (Luma Labs API with Polling)
1. Implement `LumaVideoService.ts` based on `docs.lumalabs.ai`.
2. **Architecture Critical:** Video generation is highly asynchronous. The service MUST:
   - Call the Luma API to start the generation (passing the visual prompt from the OpenAI script).
   - Implement a robust polling mechanism (e.g., checking the generation status every 10 seconds).
   - Once the Luma status is `completed`, download or store the returned video URL.
3. Update `DesignHandler.ts` to use this service for all necessary video acts. Ensure the returned video URL is saved strictly via the `Asset` database model with the `campaignTaskId` UUID.
4. Transition state to `PENDING_APPROVAL`.
5. **TDD Constraint:** Write tests that simulate the polling cycle (mocking a "pending" response followed by a "completed" response) to ensure the orchestrator handles long-running tasks without timing out or crashing.

# Step 4: Publishing Agent (TikTok Shop Open API)
1. Implement `TikTokShopService.ts` referencing the provided Postman workspace and docv2 URLs.
2. It must authenticate using the app credentials (App Key, App Secret, Access Token) from `.env.prod`.
3. Implement the video upload and product linking endpoints.
4. Update `PublishingHandler.ts` to retrieve the approved `Asset` URL, the caption, and publish it via this service. Transition to `COMPLETED` on success.
5. **TDD Constraint:** Write tests mocking the TikTok API HTTP responses, especially covering the error scenarios (e.g., invalid token, media rejection) to ensure the task gracefully falls back to `FAILED` with clear error logs.

# Step 5: Execution
1. Update `.env.test` with dummy keys to ensure tests pass.
2. Run the full test suite (`packages/database` and `apps/agents-runner`).
3. Output the test results and summarize the required `.env.prod` variables needed to go live.

# Phase 13: End-to-End UI Wiring & Worker Bootstrapping
You are acting as a Senior Full-Stack Engineer. The core architecture is complete. We are now wiring the Next.js UI to initiate the pipeline and bootstrapping the Node.js worker to process real API calls.

# Step 1: Campaign Creation Form (Next.js UI)
1. In `apps/web/src/actions/campaign.ts`, create a strictly typed Server Action `createCampaign(payload: { productName: string, sellingPoints: string, targetPrice: string, productUrl: string })`.
2. This action MUST create a new `CampaignTask` in the Prisma database with the status set to `PENDING_MARKETING` (bypassing the automated research phase) and store the form data in the `researchPayload` JSON field.
3. Create a new route and UI component at `apps/web/app/dashboard/new/page.tsx`. Build a clean, Tailwind-styled form capturing these 4 fields.
4. On successful submission using the Server Action, use `redirect()` to send the user to `/dashboard/approvals`.

# Step 2: Bootstrapping the Agent Runner
1. In `apps/agents-runner/src/index.ts` (or `server.ts`), create the main entry point for the background worker.
2. Initialize `dotenv` to load environment variables.
3. Instantiate the real services (`OpenAIService`, `LumaVideoService`, `TikTokShopService`) pulling the exact keys from `process.env`.
4. Instantiate the `AgentWorker` and inject these real services into the respective handlers.
5. Add graceful shutdown handling (`process.on('SIGINT', ...)`).
6. Start the worker polling loop (e.g., `worker.start(10000)` to poll the database every 10 seconds).

# Step 3: Turborepo Execution Workflow
1. Ensure `apps/agents-runner/package.json` has a working `dev` script (e.g., `tsx watch src/index.ts` or `ts-node-dev`).
2. Verify the root `package.json` has the standard `turbo run dev` command to boot both the Next.js UI and the Agent Runner simultaneously.
3. Output a summary of the UI route created and the exact terminal commands required to boot the entire stack (Docker DB + Next.js + Worker).

# Phase 14: Marketing Agent Intelligence Upgrade (Based on TikTok Shop Winning Metrics)
You are acting as a Senior AI Engineer. We are upgrading the prompt engineering inside our `OpenAIService.ts` (Marketing Agent) to reflect proven TikTok Shop sales strategies.

# Step 1: Prompt Refinement in OpenAIService
1. Locate the `OpenAIService.ts` where we generate the 3-act script.
2. Update the system instructions sent to the LLM (GPT-4o) to strictly enforce these 3 rules for the script generation:
   - **Rule 1 (Instant Visual Clarity):** The "POV Hook" (Act 1) MUST visually explain the product's value proposition within the first 3 seconds. No slow intros.
   - **Rule 2 (Daily Annoyance Resolution):** The script must position the product as a direct solution to a common, relatable frustration.
   - **Rule 3 (Affiliate-Friendly Demonstration):** The "Visual Transition" (Act 2) must describe a scene that looks like authentic User-Generated Content (UGC), easily demonstratable in a normal home environment, not a polished studio commercial.
3. Update the LLM instructions for the "Scarcity CTA" (Act 3) to mimic high-converting affiliate behavior: Tell the viewer to "Check the orange cart to see if the flash sale is still active."

# Step 2: Validation
1. Ensure the JSON schema output expectation remains identical so it does not break the downstream `DesignHandler` or `PublishingHandler`.
2. Run the `marketing-handler.test.ts` to ensure the upgraded prompts still successfully return the valid JSON payload.

# Phase 15: Central Command Dashboard & Observability
You are acting as a Senior Full-Stack Engineer. We are now building the main observability interfaces in `apps/web` to monitor the background workers, handle failures, and visualize the feedback loop.

# Step 1: Server Actions for Tracking & Recovery
1. In `apps/web/src/actions/campaign.ts`, add:
   - `getAllCampaigns()`: Fetches all `CampaignTask` records ordered by `createdAt` descending.
   - `retryCampaign(taskId: string)`: A recovery action that resets a `FAILED` campaign's status back to `PENDING_MARKETING` (or the appropriate previous state) and clears the `errorMessage` field. Revalidate the path afterwards.
2. In `apps/web/src/actions/analytics.ts`, create:
   - `getWinningPatterns()`: Fetches all records from the `WinningPatterns` model ordered by `averageRoas` descending.

# Step 2: Main Dashboard View (Campaign Tracking)
1. Update `apps/web/app/dashboard/page.tsx` (the root dashboard).
2. Fetch `getAllCampaigns()` and display them in a modern, Tailwind-styled Data Table or Kanban Board.
3. **Status Badges:** Color-code the `TaskStatus` enum (e.g., Gray for PENDING_RESEARCH, Blue for PENDING_DESIGN, Yellow for PENDING_APPROVAL, Green for COMPLETED, Red for FAILED).
4. **Error Surface:** If a task is `FAILED`, prominently display the `errorMessage` (e.g., "Luma API Timeout", "OpenAI Rate Limit").
5. Include a "Retry" button on failed tasks that triggers the `retryCampaign` Server Action using `useTransition`.

# Step 3: The Analytics & Feedback Loop UI
1. Create a new route: `apps/web/app/dashboard/analytics/page.tsx`.
2. Fetch `getWinningPatterns()`.
3. Display a leaderboard of the most profitable hooks and visual styles (extracted by the Analytics Agent). This UI proves the system is learning what works best for TikTok Shop.
4. Add navigation links to this new page in the dashboard sidebar/header (`apps/web/app/dashboard/layout.tsx`).

# Step 4: Verification
1. Ensure all new components use strict Prisma typings.
2. Run `npm run dev --workspace=apps/web` to verify the UI builds without type errors.
3. Output a summary of the new routes and features implemented.