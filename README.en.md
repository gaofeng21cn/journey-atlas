<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="plugins/travel-passport/assets/branding/journey-atlas-logo-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="plugins/travel-passport/assets/branding/journey-atlas-logo.webp" />
    <img src="plugins/travel-passport/assets/branding/journey-atlas-logo.webp" alt="Journey Atlas logo" width="132" decoding="async" />
  </picture>
</p>

<p align="center"><strong>English</strong> | <a href="./README.md">中文</a></p>

<h1 align="center">Journey Atlas</h1>

<p align="center"><strong>Turn your travel records into multi-scale maps, visual passports, and annual stories.</strong></p>

Journey Atlas is a local-first travel visualization application and OPL MiniApp.
It organizes places, journeys, and directed movements into a continuous travel
ledger—generating Flighty-inspired PNG/SVG travel passports, an interactive
multi-scale offline map, annual summary cards, and Agent-readable OPL App views.

The stable OPL Package ID is `travel-passport`, while the public product and
repository name is **Journey Atlas** (`journey-atlas`). Personal travel facts,
photos, GPS traces, tickets, and Obsidian vault paths are never bundled in
releases; they remain strictly inside your private workspace.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/branding/journey-atlas-overview-dark.webp" />
    <source media="(prefers-color-scheme: light)" srcset="assets/branding/journey-atlas-overview.webp" />
    <img src="assets/branding/journey-atlas-overview.webp" alt="Journey Atlas directed travel ledger overview" width="100%" decoding="async" loading="lazy" />
  </picture>
</p>

## Installation & Package Management

Search **Journey Atlas** in the OPL Software Center to install, update, or
uninstall the official release
(`ghcr.io/gaofeng21cn/one-person-lab-packages/travel-passport:latest-stable`).
The CLI runs from the selected installation while `--workspace` points strictly
to private data without executing code from that workspace:

```sh
node <installation>/journey-atlas.mjs version
node <installation>/journey-atlas.mjs --workspace <private-workspace> init
node <installation>/journey-atlas.mjs --workspace <private-workspace> import --input <records.json>
node <installation>/journey-atlas.mjs --workspace <private-workspace> status --json
node <installation>/journey-atlas.mjs --workspace <private-workspace> site build
```

First-time CLI execution installs locked dependencies via
`npm ci --ignore-scripts`. Shared OPL views remain strictly read-only and prompt
for setup confirmation if dependencies are absent. PNG export reuses local
Chrome or Playwright Chromium. Updates and uninstallation preserve private
workspaces, Obsidian notes, exports, backups, and receipts
([docs/安装与共享基座.md](docs/安装与共享基座.md)).

## Source Quick Start & Geography Layers

Requires Node.js 22 or newer:

```sh
npm --prefix plugins/travel-passport ci
npm --prefix plugins/travel-passport exec -- playwright install chromium
npm run init:data -- --source data/source
npm run import:data -- --input plugins/travel-passport/examples/import-bundle.json
npm run site:build
npm run site:check
npm run build -- --scope world --variant social
```

Replace the fictional sample records with your own data (`examples/` schema in
`scripts/schema.mjs`), then validate and build:

```sh
npm run check:data
npm run build
npm run site:build
npm test
```

- **Agent Imports & Obsidian Binding**: `importSourceBundle()` (`version: 1` bundle in `scripts/source-data.mjs`) merges `coverage`, `flightArchive`, `ground`, `japanPlaces`, `regionPlaces`, `journeys`, `visits`, and city details by stable IDs without overwriting raw source files ([docs/维护流程.md](docs/维护流程.md)). Existing tables and Obsidian vaults (`tableDirectory`) bind directly via `dataSource.files` and `referenceRoots` in `data/atlas-config.json` ([docs/输入目录约定.md](docs/输入目录约定.md)).
- **Open Geography**: Base boundaries come from Natural Earth Public Domain. Run `npm run geography:check` and `node scripts/prepare-open-geography.mjs --output data/site-cache/open-geography` for Japan, Switzerland, and China sub-national boundaries, or `node scripts/fetch-city-geography.mjs <city-id>` for local city districts and roads.

## Data Model, Outputs & Agent-Native Views

Maintained source truth comprises **Places** (durable identity and hierarchy),
**Journeys** (activity time windows), and **Movements** (directed endpoints,
mode, distance, duration, and provenance: `observed`, `archived`, `reference`,
`model`, `unknown`). Maps, SVGs, and summary tables are derived artifacts and
never edited as source truth.

- `npm run build` & `npm run site:build`: Generates light-paper PNG/SVG passports, directional arcs, derived tables, and the multi-scale offline map (world, macro-region, country, administrative, and city).
- `npm run annual -- --year 2026` & `npm run review -- --year 2026 --theme life --style paper --format single` (or `--format story` 9-card decks; see [docs/年度总结.md](docs/年度总结.md)).
- `npm run status -- --json`, `npm run verify`, & `npm run package:check`: Checks freshness, continuity, offline site assets, and OPL Package parity.
- **Agent Shared Views (`travel.passport.v1`)**: `#status`, `#overview`, `#annual`, and `#regions` over the same private workspace.

## Map Data, Privacy & Contributing

Check `git status --ignored` before committing: never commit names, flight
details, travel prose, photos, GPS traces, vault paths, generated images, or
caches; submit minimal fictional fixtures in bug reports. Code is MIT-licensed;
map data attributions are listed in [NOTICE.md](NOTICE.md).
