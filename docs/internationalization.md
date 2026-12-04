# Internationalization

On-screen copy and catalog display strings live in Supabase **`catalog_strings`**, authored in the **dnd55-data** repo (`ui-locales/` for UI chrome, seeds for entity names and glossary). The app calls `get_catalog()` at boot; `t("app.tab.party")` resolves to rows with `entity_type = ui`.

To change UI wording: edit `dnd55-data/ui-locales/{en|pt-BR}/*.md`, run `python3 scripts/catalog_strings/generate_ui_strings.py`, apply `supabase/seed/044_ui_strings.sql` (see `scripts/catalog_strings/apply_ui_strings_seed.sh`).

## Fallback and defaults

- Missing keys fall back to English, then to an explicit fallback passed to `t()`, then to the key string.
- Default language: saved preference in `localStorage`, else `navigator.language`, else `en`. Supported locales: `en`, `pt-BR`.