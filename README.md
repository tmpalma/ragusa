# Ragusa

Baseline forked from rpg-dm-player-toolset (D&D 5.5e character generator), being evolved toward a social-network feel.

## Prerequisites

- Node.js 20+ and npm. If you don't already have npm (e.g. only a bare `node` binary is installed), the easiest path is [nvm](https://github.com/nvm-sh/nvm):

  ```bash
  curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
  # open a new shell, or:
  export NVM_DIR="$HOME/.nvm"
  [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

  nvm install --lts
  ```

- A Supabase project with migrations in [`supabase/migrations/`](supabase/migrations/) applied (catalog, library, homebrew items) and catalog rows seeded.

## Environment

```bash
cp .env.example .env.local
```

Set in `.env.local`:

- **`VITE_SUPABASE_URL`** and **`VITE_SUPABASE_ANON_KEY`** — required for dev and build (baked into the client bundle).
- **`SUPABASE_URL`** and **`SUPABASE_SERVICE_ROLE_KEY`** — seed script only (`npm run seed:catalog`); never ship these in the client.

When the `VITE_SUPABASE_*` variables are set, the app calls the library Edge Function for persisted campaigns, characters, and custom items; without them, an in-memory library stub is used instead.

## Setup

```bash
npm install
```

Apply all SQL in `supabase/migrations/` to your Supabase project, then deploy the library Edge Function:

```bash
npx supabase functions deploy library --remote=<project-ref> --yes
```

Seed the catalog (requires `SUPABASE_*` in `.env.local`):

```bash
npm run seed:catalog
```

## Run locally

```bash
npm run dev
```

Open the printed URL (defaults to http://localhost:5173).

More detail on the app, routes, development commands, Android builds, project layout, and i18n lives in [docs/README.md](docs/README.md).