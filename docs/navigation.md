# Navigation

The root URL is a **welcome hub**; the character generator lives under `/character` (with views such as `/character/overview`, `/character/vitals`, and `/character/actions`). Campaign mode at `/campaign` loads an in-memory party roster from character JSON files.

## Routes

- **`/`** — welcome hub with shortcuts to Character and Campaign
- **`/character`** — character builder (form)
- **`/character/equipment`**, **`/character/spells`**, **`/character/overview`**, **`/character/vitals`**, **`/character/actions`** — other character views (`/character/combat` redirects to Vitals)
- **`/campaign`** — party roster (load character JSON; overview stats and attributes with default skills per member)

## Shell UI

On desktop, a left sidebar lists modes and character views (Notion-style). On mobile, the sidebar is an overlay drawer; character views also appear as compact chips for one-tap switching at the table.