# Project structure

- `src/data/` — static rules data (generated JSON + types) and lookup helpers
- `src/domain/` — pure calculation functions (modifiers, skills, saving throws, HP, spellcasting, Markdown export)
- `src/state/` — character state (reducer) and React context
- `src/components/form/` — the input form (class/background/species/alignment, ability scores, skills, weapons, armor, backstory)
- `src/components/sheet/` — the live character sheet and Markdown export
- `scripts/` — the Open5e data ingest script and its per-entity adapters (dev-time only, not part of the app bundle)
- `src/i18n/` — locale context; messages load from Supabase `catalog_strings` via `get_catalog()`
- `src/testSupport/uiStrings.fixture.json` — snapshot of UI strings for unit tests (generated from **dnd55-data**)