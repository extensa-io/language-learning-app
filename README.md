# Parlot

A self-hostable language learning app that teaches through spaced repetition and real content, built for the Evaluate & Learn hackathon 2026.

## Stack

The app is a TypeScript monorepo managed with pnpm. The web client is a React progressive web app built with Vite, styled with Tailwind CSS and shadcn/ui, and installable on Android. The API is a Fastify server, and word lemmatization runs in a small Python service using spaCy. Data lives in MongoDB Atlas, including time-series collections for reviews and usage and Atlas Vector Search for article similarity. Spaced-repetition scheduling uses ts-fsrs. AI features go through a single gateway built on the Vercel AI SDK, with a shared Amazon Bedrock key for enabled users, bring-your-own keys for OpenAI and Anthropic, and Atlas Automated Embedding with Voyage's `voyage-4` model for article similarity (no separate Voyage API key on Atlas). Everything deploys to Vercel.

## Development

Requirements: Node.js (current Active LTS), pnpm, Python 3.12 with uv, and Docker.

```bash
pnpm install
pnpm py:setup
cp .env.example .env   # fill in values
pnpm db:up
pnpm db:migrate
pnpm seed:languages
pnpm lexicon:build && pnpm lexicon:import
pnpm seed:admin        # prints the first admin invite link
pnpm dev
```

`pnpm dev` runs the web app on port 5173, the API on port 3001, and the lemmatizer on port 8001.

## Scripts

| Script | What it does |
|---|---|
| `pnpm dev` | Runs web, API, and lemmatizer locally |
| `pnpm check` | Check gate: typecheck, lint, format check, tests, and Python checks |
| `pnpm test` | Test suites only |
| `pnpm db:up` / `pnpm db:down` | Start or stop the local MongoDB (atlas-local) container |
| `pnpm db:migrate` | Apply indexes and search indexes |
| `pnpm seed:admin` | Create the first admin invite |
| `pnpm seed:languages` | Load the language registry |
| `pnpm lexicon:build` / `pnpm lexicon:import` | Build and load the word lexicon |

## Repo layout

```
api/            Vercel function entrypoints
apps/server/    Fastify API
apps/web/       React PWA
packages/       contracts, db, engine, ai
services/       Python lemmatizer
scripts/        Seed, migrate, and lexicon scripts
data/lexicon/   Generated lexicon files (not committed)
```

## Phases

The app is built in phases, each released to `main` in a running, stable state, with three developers sharing one ticket backlog per phase and collaborating through reviewed pull requests. API contracts are agreed, tested, reviewed, and merged before API/UI implementation begins. Conventions, invariants, and the team workflow live in `AGENTS.md`.
