# Application overview

A browser-based D&D 5.5e (2024 rules) character tool: class, background, species, ability scores, skills, equipment, alignment, spellcasting where applicable, campaign party mode, and exports (including Markdown and PDF). Produces a live on-screen sheet.

This is a client-only app for building and playing characters. Rules data (species, classes, spells, feats, items, and catalog display strings) loads at startup from Supabase `get_catalog()` using the anon key. There is no bundled catalog fallback.

Authoring copies for re-seeding the database live under `catalog-source/` (generated JSON, equipment stat tables, species feature catalog, and locale catalog Markdown). The running app never imports that tree.

## Play session

The first visit asks for an email on `/login` so Character and Campaign can load and save data for that address on this device. Email is not verified yet (no sign-in link is sent).