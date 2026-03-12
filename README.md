# TikTok Shop AI Agent

An autonomous, state-machine-driven pipeline for researching, generating, and publishing TikTok Shop video content. Built with a Human-in-the-Loop approval system to ensure quality control before publishing.

## Architecture Overview

This project is organized as a **Turborepo monorepo** with the following structure:

```
├── apps/
│   ├── web/              # Next.js 15 Dashboard (App Router + Tailwind CSS)
│   └── agents-runner/    # Node.js Background Workers
├── packages/
│   ├── database/         # Shared Prisma ORM + PostgreSQL
│   └── types/            # Shared Zod Schemas
├── docker-compose.yml        # Development/Test environment
└── docker-compose.prod.yml   # Production environment
```

### Key Components

- **Next.js Dashboard** (`apps/web`): Human review interface for approving AI-generated content
- **Agent Workers** (`apps/agents-runner`): Autonomous agents processing the content pipeline
- **PostgreSQL Database**: Acts as both state machine and message queue via Prisma ORM

## The Pipeline

The content generation pipeline consists of 5 sequential agents:

```mermaid
stateDiagram-v2
    [*] --> PENDING_RESEARCH: New Campaign Created
    
    PENDING_RESEARCH --> PENDING_MARKETING: Research Agent
    note right of PENDING_RESEARCH: Analyzes TikTok trends,<br/>extracts product data
    
    PENDING_MARKETING --> PENDING_DESIGN: Marketing Agent
    note right of PENDING_MARKETING: Generates 3-act script<br/>(Hook, Visual, CTA)
    
    PENDING_DESIGN --> PENDING_APPROVAL: Design Agent
    note right of PENDING_DESIGN: Creates video segments<br/>via AI generation APIs
    
    PENDING_APPROVAL --> PENDING_PUBLISH: Human Approval ✓
    PENDING_APPROVAL --> FAILED: Human Rejection ✗
    note right of PENDING_APPROVAL: Human reviews video<br/>in Dashboard UI
    
    PENDING_PUBLISH --> COMPLETED: Publishing Agent
    note right of PENDING_PUBLISH: Uploads to TikTok Shop<br/>with product link
    
    COMPLETED --> [*]: Analytics Agent
    note right of COMPLETED: Tracks ROAS, saves<br/>winning patterns
    
    FAILED --> [*]: Error Logged
```

### Agent Descriptions

| Agent | Status | Description |
|-------|--------|-------------|
| **Research** | `PENDING_RESEARCH` → `PENDING_MARKETING` | Analyzes TikTok trends, extracts trending products, median prices, and viral hooks |
| **Marketing** | `PENDING_MARKETING` → `PENDING_DESIGN` | Generates a 3-act video script: POV Hook, Visual Transition, Scarcity CTA |
| **Design** | `PENDING_DESIGN` → `PENDING_APPROVAL` | Creates video segments using AI video generation APIs |
| **Publishing** | `PENDING_PUBLISH` → `COMPLETED` | Uploads video to TikTok Shop with product anchor links |
| **Analytics** | Monitors `COMPLETED` | Fetches performance metrics (Views, CTR, GMV, ROAS), saves winning patterns |

## Getting Started

### Prerequisites

- Node.js 20+
- Docker & Docker Compose
- npm or pnpm

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd TikTokShopAgent
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the test database**
   ```bash
   docker-compose up -d
   ```

4. **Push the Prisma schema**
   ```bash
   npm run db:push --workspace=@repo/database
   ```

5. **Generate the Prisma Client**
   ```bash
   npm run db:generate --workspace=@repo/database
   ```

6. **Build shared packages**
   ```bash
   npm run build --workspace=@repo/database
   ```

### Development

Run both the dashboard and agent worker in development mode:

```bash
# Terminal 1: Start the Next.js dashboard
npm run dev --workspace=@repo/web

# Terminal 2: Start the agent runner (if implemented)
npm run dev --workspace=@repo/agents-runner
```

Access the dashboard at: `http://localhost:3000`

### Running Tests

```bash
# Run all tests
npm run test

# Run database tests only
npm run test --workspace=@repo/database

# Run agent tests only
npm run test --workspace=@repo/agents-runner
```

## Production Deployment

### 1. Configure Environment Variables

Copy the example environment file and fill in your credentials:

```bash
cp .env.prod.example .env.prod
```

Required variables:
- `POSTGRES_PASSWORD` - Database password (required)
- `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET`, `TIKTOK_ACCESS_TOKEN` - TikTok Shop API credentials
- `OPENAI_API_KEY` - OpenAI API key for content generation
- `VIDEO_API_KEY` - Video generation API key (Luma, Runway, etc.)

### 2. Build Docker Images

```bash
docker-compose -f docker-compose.prod.yml build
```

### 3. Deploy

```bash
docker-compose -f docker-compose.prod.yml --env-file .env.prod up -d
```

### 4. Run Database Migrations

```bash
docker-compose -f docker-compose.prod.yml exec agents-runner npx prisma migrate deploy --schema=/app/packages/database/prisma/schema.prisma
```

### Checking Logs

```bash
# All services
docker-compose -f docker-compose.prod.yml logs -f

# Specific service
docker-compose -f docker-compose.prod.yml logs -f agents-runner
```

## API Credentials

### TikTok Shop API

1. Register as a TikTok Shop seller
2. Go to TikTok Shop Seller Center → Developer Portal
3. Create an application and obtain:
   - App Key
   - App Secret
4. Complete OAuth flow to get Access Token and Refresh Token

### Video Generation APIs

The Design Agent supports multiple video generation providers:
- **Luma AI Dream Machine** - Set `VIDEO_API_KEY`
- **Runway Gen-3** - Set `VIDEO_API_KEY`
- **OpenAI** - Set `OPENAI_API_KEY` for DALL-E image generation

## Project Structure

```
apps/
├── web/
│   ├── app/
│   │   ├── dashboard/
│   │   │   ├── approvals/    # Human review interface
│   │   │   └── page.tsx      # Dashboard home
│   │   └── components/       # Shared React components
│   └── src/
│       └── actions/          # Server Actions
│
├── agents-runner/
│   └── src/
│       ├── handlers/         # Agent handlers (Research, Marketing, etc.)
│       ├── integrations/     # External API clients (TikTok, Video AI)
│       ├── services/         # Business logic (ApprovalService)
│       └── worker/           # AgentWorker orchestrator

packages/
├── database/
│   ├── prisma/
│   │   └── schema.prisma     # Database schema
│   └── src/
│       └── client.ts         # Prisma client singleton
│
└── types/                    # Shared Zod schemas
```

## License

MIT
