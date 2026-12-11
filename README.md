# AI Customer Support Desk

A full-stack **AI Customer Support Desk** built with **Node.js, Express, MongoDB Atlas, Redis Cloud, Google Gemini, simple FAQ RAG, and React + Vite + Tailwind CSS**.

## Live Deployment

- **Frontend (Vercel)**: https://ai-customer-support-desk-puce.vercel.app/
- **Backend API & Health Check (Render)**: https://ai-customer-support-desk-0so2.onrender.com/api/health

## Features

- **Operations Dashboard**: Live metrics (Total, Open, In Progress, Resolved, Critical Priority tickets), status distribution, priority breakdown, and recent ticket feed.
- **Ticket Management**: Full CRUD (`POST`, `GET`, `PUT`, `DELETE`), search by Ticket ID, customer name, email, or subject, filter by status/priority, sort by date, assign agents, and track conversation history.
- **AI Customer Support Assistant**: Interactive chat backed by a lightweight keyword/TF-IDF RAG pipeline over product FAQs stored in MongoDB, grounded Gemini responses, displayed FAQ sources with match scores, and a safe fallback when no FAQ matches.
- **AI Ticket Reply Generator**: Inside Ticket Details, click **Generate AI Reply** to retrieve ticket context, conversation history, and relevant FAQs, draft a reply in an editable textarea, **Copy**, or **Add to Conversation** (never auto-sends without agent approval).
- **FAQ Knowledge Base**: Add, search, filter, edit, and delete product FAQs with automatic RAG cache invalidation.
- **Redis Cloud Caching**: Caches ticket lists, dashboard stats, and FAQ RAG retrieval results with TTL expiration, mutation-driven invalidation, and graceful degradation when Redis is unavailable.
- **Automated Testing & CI/CD**: Jest + Supertest suites, Dockerfile, and GitHub Actions workflow (`.github/workflows/ci.yml`).

## Project Structure

```text
ai-customer-support-desk/
├── .github/workflows/ci.yml
├── public/                 # React + Vite production build output
├── src/
│   ├── app.js              # Express app, middleware, API & static routes
│   ├── server.js           # Entrypoint connecting MongoDB, Redis & HTTP server
│   ├── db.js               # MongoDB Atlas connection, Mongoose models & seed data
│   ├── redis.js            # Redis Cloud client, TTL caching & invalidation
│   ├── tickets.js          # Ticket CRUD, Dashboard stats & Agent workload routes
│   ├── ai.js               # Google Gemini API service & AI endpoints
│   ├── rag.js              # Keyword/TF-IDF FAQ retrieval, caching & FAQ CRUD routes
│   ├── main.jsx            # React entrypoint
│   ├── App.jsx             # React + Tailwind SaaS UI
│   └── styles.css          # Tailwind CSS styles
├── tests/
│   ├── tickets.test.js     # Ticket API, Dashboard & Redis cache tests
│   ├── ai.test.js          # Gemini AI chat, reply suggestion & error tests
│   └── rag.test.js         # RAG retrieval, caching & FAQ CRUD tests
├── .dockerignore
├── .env.example
├── .gitignore
├── Dockerfile
├── index.html
├── package.json
├── vercel.json
├── vite.config.mjs
└── README.md
```

## System Architecture

```mermaid
flowchart LR
    U[Browser / Support Agent] -->|"React + Vite SPA (Vercel or Express public/)"| API[Node.js + Express API]
    API -->|Permanent Data| MDB[(MongoDB Atlas)]
    API -->|TTL Cache & Invalidation| RED[(Redis Cloud)]
    API -->|/api/ai/chat & /suggest-reply| AI[ai.js - Gemini Service]
    AI -->|Top-3 FAQ Retrieval| RAG[rag.js - Keyword/TF-IDF Engine]
    RAG -->|Read FAQs| MDB
    RAG -->|Cache Query Results| RED
    AI -->|Grounded Prompt + Context| GEM[Google Gemini API]
```

## Simple RAG Workflow

1. **Normalization & Tokenization**: Strips punctuation, lowercases text, removes stopwords, and applies lightweight plural stemming.
2. **TF-IDF Relevance Scoring**: Computes inverse document frequency across MongoDB FAQs and weights matches across `title`, `question`, `category`, and `answer`.
3. **Top-3 Selection & Threshold**: Filters FAQs above `RAG_MIN_RELEVANCE_SCORE` (default `0.15`) and selects the top 3 matches.
4. **Redis Caching**: Caches retrieval results (`rag:faq:<hash>`) for 300s and invalidates all `rag:faq:*` keys whenever FAQs change.
5. **Grounded Gemini Generation / Safe Fallback**: Sends retrieved FAQ context to Gemini (`gemini-3.5-flash-lite` by default). If no FAQ meets the threshold, returns a safe fallback message without calling Gemini to invent product facts.

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server uptime, MongoDB, Redis, and Gemini readiness |
| `GET` | `/api/dashboard/stats` | Ticket totals, status/priority breakdowns, recent tickets |
| `GET` | `/api/tickets` | List/search/filter/sort tickets (Redis cached) |
| `GET` | `/api/tickets/:id` | Get ticket by Mongo `_id` or `ticketId` |
| `POST` | `/api/tickets` | Create a new ticket |
| `PUT` | `/api/tickets/:id` | Update ticket metadata or append conversation message |
| `DELETE` | `/api/tickets/:id` | Delete a ticket |
| `GET` | `/api/agents` | List support agents and active workload |
| `GET` | `/api/faqs` | List/search/filter product FAQs |
| `POST` | `/api/faqs` | Create FAQ and invalidate RAG cache |
| `PUT` | `/api/faqs/:id` | Update FAQ and invalidate RAG cache |
| `DELETE` | `/api/faqs/:id` | Delete FAQ and invalidate RAG cache |
| `POST` | `/api/ai/chat` | RAG-grounded AI customer support chatbot |
| `POST` | `/api/ai/suggest-reply` | Generate editable AI reply draft for a ticket |

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your credentials:
   - `MONGODB_URI` (MongoDB Atlas connection string)
   - `REDIS_URL` (Redis Cloud connection string)
   - `GEMINI_API_KEY` (Google AI Studio API key)
   - `CLIENT_URL` (`http://localhost:5173` in dev, or your Vercel URL in prod)
3. **Build the React frontend into `public/`**:
   ```bash
   npm run build
   ```
4. **Seed starter data (optional — also auto-seeds on first server start if collections are empty)**:
   ```bash
   npm run seed
   ```
5. **Run the application**:
   ```bash
   npm start
   ```
   For local hot-reload development, run `npm run dev` (backend on `:5000`) and `npm run dev:client` (Vite dev server on `:5173`).

## Running Tests

Tests use **Jest** and **Supertest** with mocked Gemini, Redis, and database models so runs are fast, isolated, and repeatable without modifying production data:

```bash
npm test
npm run test:coverage
```

## Docker

Build and run both the Express API and React production bundle (`public/`) in a single container:

```bash
docker build -t ai-customer-support-desk .
docker run -p 5000:5000 --env-file .env ai-customer-support-desk
```

## Deployment

### GitHub Actions CI/CD
`.github/workflows/ci.yml` runs on every push and pull request to `main`:
1. Installs dependencies and runs `npm test -- --coverage`.
2. Builds the React + Vite frontend (`npm run build`) and verifies `public/index.html`.
3. On `main` push after CI passes, triggers optional `RENDER_DEPLOY_HOOK_URL` and `VERCEL_DEPLOY_HOOK_URL` secrets (or relies on native Render/Vercel GitHub branch auto-deploy).

### Render (Backend + Bundled App)
- Connect your GitHub repository to a **Render Web Service**.
- **Build Command**: `npm install --include=dev && npm run build`
- **Start Command**: `npm start`
- **Health Check Path**: `/api/health`
- Add environment variables: `MONGODB_URI`, `REDIS_URL`, `GEMINI_API_KEY`, `CLIENT_URL`, `NODE_ENV=production`.

### Vercel (Static Frontend)
- Import the repository in **Vercel** (`vercel.json` sets `buildCommand: npm run build`, `outputDirectory: public`, and SPA rewrites).
- Set `VITE_API_URL` to `https://<your-render-service>.onrender.com/api`.
- Add your Vercel domain to `CLIENT_URL` in Render so CORS allows browser requests.
