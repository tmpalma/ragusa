# Development

## npm scripts

```bash
npm run check     # typecheck, tests, ESLint, and Knip (must pass before commit)
npm run build     # type-check and build a production bundle to dist/
npm run preview   # serve the production build locally
npm test          # run the Vitest unit test suite
npm run lint      # run ESLint
npm run cap:sync  # build web assets and sync into the Android project
npm run android   # cap:sync, then run on a connected device or emulator
```

After `npm install`, a **pre-commit** hook runs `npm run check` on every `git commit` (installed via `simple-git-hooks`). Re-run `npm install` once after pulling hook changes so `.git/hooks/pre-commit` stays current. GitHub Actions runs the same `npm run check` on pull requests and pushes to `main`.

## Refreshing catalog authoring data

When local authoring data needs updating from Open5e adapters:

```bash
npm run fetch:data
npm run seed:catalog   # requires SUPABASE_* in .env.local
```