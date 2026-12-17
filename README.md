# Parlot

A self-hostable language learning app that teaches through spaced repetition and real content, built for the Evaluate & Learn hackathon 2026.

## Stack

The app is a TypeScript monorepo managed with pnpm. The web client is a React progressive web app built with Vite, styled with Tailwind CSS and shadcn/ui, and installable on Android. The API is a Fastify server, and word lemmatization runs in a small Python service using spaCy. Data lives in MongoDB Atlas, with a time-series collection for review history and client-side field level encryption for users' own API keys. Spaced-repetition scheduling uses ts-fsrs. AI features go through a single gateway built on the Vercel AI SDK, with a shared Amazon Bedrock key for enabled users and bring-your-own keys for OpenAI and Anthropic. Everything deploys to Vercel.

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

## Hackathon notes

### Models

Every model call goes through the gateway in `packages/ai`, which picks the model per task and provider (`packages/ai/src/models.ts`). The AI test and word glosses use:

| Provider | Key | Model |
|---|---|---|
| Amazon Bedrock | Shared app key, for users an admin enables | `us.amazon.nova-micro-v1:0` (Amazon Nova Micro) |
| Anthropic | The user's own key | `claude-haiku-5-5` |
| OpenAI | The user's own key | `gpt-6-luna` |

### Services

- **MongoDB Atlas** for all app data, with the `mongodb/mongodb-atlas-local` image for local development and tests.
- **Vercel** for the web app, the API function and the Python lemmatizer function (region `iad1`).
- **Amazon Bedrock, Anthropic and OpenAI** as model providers, through the Vercel AI SDK.
- **GitHub Actions** runs typecheck, lint, format check, the Python checks and the tests that need no database on every pull request; the MongoDB-backed tests run in the local `pnpm check`.
- **CodeRabbit** reviews every pull request and can approve changes outside the sensitive paths listed in `AGENTS.md`.

### Libraries

- **API:** Fastify, `@fastify/cookie`, `@fastify/rate-limit`, jose, `@node-rs/argon2`, the MongoDB Node.js driver with `mongodb-client-encryption`, Zod.
- **Web:** React, React Router, TanStack Query, react-hook-form, Tailwind CSS, shadcn/ui on Radix, lucide-react, Sonner, `vite-plugin-pwa`, Inter and Literata through Fontsource.
- **Learning engine:** ts-fsrs.
- **Lemmatizer and lexicon:** spaCy with `es_core_news_sm`, FastAPI, pydantic, uvicorn, wordfreq, managed with uv.
- **Checks:** TypeScript, ESLint with typescript-eslint, Prettier, Vitest, Testing Library, MSW, axe-core, pytest, mypy, Ruff.

### Harnesses and workflow

- **Coding agents:**
  - `extensa-io`: WebStorm and Pi, with Claude models through the team's shared key.
  - `mikikob-mongodb`: Claude Code with Claude Opus.
  - `nraboy`: _to be added._
- **Shared agent instructions:** `AGENTS.md` (imported by `CLAUDE.md`) holds the conventions, invariants and team workflow every agent follows. The `phase-build` skill (`.assets/phase-build/`) plans each phase as a backlog of dependency-linked tickets, claims one ticket at a time, and hands it off as a pull request.
- **Coordination ledger:** `scripts/coordination` is a small command-line tool that keeps ticket claims, file reservations and review state in a private Git branch. Each update is a normal push on top of the current head, so two developers cannot claim the same ticket or file.
- **Review:** pull requests target the phase branch, one ticket at a time. Sensitive paths need a teammate's approval; everything else can merge on CodeRabbit's approval.

### What went well

<!-- Written by the team. -->

- _To be written by the team._

### Lessons learned

<!-- Written by the team. -->

- _To be written by the team._

## Data and model credits

- **Word frequencies:** the Spanish lexicon (`pnpm lexicon:build`) is derived from
  [wordfreq](https://github.com/rspeer/wordfreq) by Robyn Speer (code under the
  Apache 2.0 license, data under
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)). Cite as: Robyn
  Speer. (2022). rspeer/wordfreq: v3.0 (v3.0.2). Zenodo.
  <https://doi.org/10.5281/zenodo.7199437>. wordfreq's data comes from sources
  including Google Books Ngrams, Wikipedia, the Leeds Internet Corpus, ParaCrawl,
  OPUS OpenSubtitles 2018 (OpenSubtitles), SUBTLEX word lists by Marc Brysbaert et
  al. (freely available data), and Twitter. The generated lexicon files are
  derivative data under CC BY-SA 4.0; see `data/lexicon/README.md`.
- **Lemmatization:** [spaCy](https://spacy.io) (MIT) with the `es_core_news_sm`
  3.8.0 pipeline by Explosion, licensed GNU GPL 3.0 (trained on UD Spanish AnCora
  v2.8, GPL 3.0; WikiNER, CC BY 4.0; spaCy lookups data, MIT). The pipeline is
  downloaded at install time and is not stored in this repository.
