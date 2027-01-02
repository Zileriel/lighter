# Lighter

**A local-first pixel art studio for game assets** — a native-grid editor with
layers, animation and tileset tools, game-ready exports, an installable
sprite-generation CLI, and an optional AI artist. Everything runs on your own
machine; the AI provider is off unless you configure one.

Sample artwork generated with Lighter:

| Knight | Health potion | Crystal shard | Forest floor |
| --- | --- | --- | --- |
| ![Ironclad knight](samples/ironclad-knight.png) | ![Health potion](samples/health-potion.png) | ![Crystal shard](samples/crystal-shard.png) | ![Forest floor](samples/forest-floor.png) |

## Quick start

Requires Node.js 22.12 or newer and npm (developed on Node 24). Runs in a
desktop browser on Windows, macOS, and Linux; the server listens on loopback
only.

```sh
npm ci
npm run dev
```

Open the address printed by the server (usually http://127.0.0.1:5173). The
first launch opens the Evergreen RPG sample project.

Production build: `npm run build && npm start`. A portable archive can be
created with `npm run package` (extract `lighter.zip`, run `start.cmd` on
Windows or `sh start.sh` elsewhere; first run installs production
dependencies, so it needs Node.js and npm registry access).

## Command-line sprite generation

The same pixel engine ships as an installable CLI:

```sh
npm ci && npm run build && npm link   # or: npm pack, then npm install -g <archive.tgz>

lighter list
lighter generate "blue potion" --size 32 -o potion.png
lighter generate "armored knight" --kind character --frames 4 --motion walk --format sheet -o knight.png
lighter generate "forest terrain" --kind tileset --format bundle -o terrain.zip
```

Local generation works offline for the motifs in `lighter list`. Free-form
descriptions use `--provider openai` with `OPENAI_API_KEY` set (provider
requests can incur charges). Existing output files are never overwritten
unless `--force` is passed.

## What's inside

- **Editor** — pencil, eraser, fill, eyedropper, line/rectangle/ellipse,
  selection and move tools with transforms; keyboard shortcuts throughout.
- **Layers & masks** — add, reorder, rename, duplicate, merge, hide, lock, and
  mask layers; masks are editable with the drawing tools.
- **Palettes** — built-in palettes, GIMP palette import, colour extraction
  from frames, hex entry, and undoable remapping.
- **Animation** — timeline with playback, looping, frame locking and
  durations, onion skinning, and direction selection.
- **Tilesets** — interactive tilemap preview and a 16-tile cardinal-mask
  transition builder with adjacency inspection.
- **Projects** — local storage with atomic saves, the previous 20 revisions,
  a recovery backup, and import/export of the native `.pixel.json` format.
  PNG/GIF/WebP/JPEG artwork and sprite sheets can be imported.
- **Exports** — frame PNG and indexed PNG, sprite sheets (spacing, padding,
  extrusion, power-of-two), frame ZIPs, animated GIF / lossless WebP / APNG,
  JSON metadata (rectangles, durations, directions, anchors, identity),
  Tiled tileset metadata, and GIMP palettes.

## AI artist (optional)

- **Local artist (default)** runs entirely on the machine: handcrafted,
  pixel-native geometry for knights, potions, crystals, swords, creatures,
  trees, chests, buildings, and terrain, plus recolouring, derived animation
  poses, and shared-geometry directional knight views.
- **OpenAI provider** adds free-form natural-language generation and visual
  critique via the OpenAI Agents SDK. Set `OPENAI_API_KEY` in the server
  environment (the key never reaches the browser or project files), or point
  `OPENAI_BASE_URL` at a compatible Responses endpoint. Requests send your
  prompt and any selected reference artwork to that endpoint and can incur
  API charges; token budgets, timeouts, retries, and optional cost limits are
  configurable.

Either way, the model never writes pixels directly or runs code: it emits
bounded, validated drawing commands that execute on a copy of the artwork,
respect locked regions/colours/frames, and are checked for palette compliance
and pixel structure before anything is applied. An incomplete drawing is
never applied automatically.

## Architecture

TypeScript throughout: React + Vite client, Express server, Zod-validated
schemas, one shared integer-grid pixel engine for editor and agent.

| Area | Responsibility |
| --- | --- |
| `src/domain.ts` | Projects, assets, identities, layers, masks, frames, palettes |
| `src/engine.ts` | Raster operations, transforms, analysis, validation |
| `src/art.ts` | Handcrafted geometry, projections, directional views, transitions |
| `src/workflows.ts` | Local generation, animation, revisions, palette enforcement |
| `src/components/` | Editor, explorer, timeline, tilemap, AI controls, dialogs |
| `server/agent.ts` | Planning, provider calls, visual critique, usage tracking |
| `server/tools.ts` | Validated, bounded pixel tool batches for the agent |
| `server/store.ts` | Atomic local saves, backups, revision history |
| `server/exporter.ts` / `importer.ts` | Game-format exports; image/sheet import |
| `cli/index.ts` | The `lighter` command |

## Tests

```sh
npm test            # Vitest unit/integration suite
npm run typecheck
npm run test:e2e    # Playwright (npx playwright install chromium first)
npm run evaluate    # renders 14 sample cases + technical metrics to dist/evaluation/
```

Coverage includes raster operations, palette validation, layers, agent tools,
animation, tile edges, persistence, provider failures, and exports. The
browser test runs against an isolated local server with external AI disabled;
live-provider evaluation is opt-in (`PIXEL_EVALUATE_PROVIDER=1`) because it
makes paid requests.

## Status & limitations

Working studio and CLI, actively developed (v1.0.0). Known limits, honestly:
local generation covers the documented motifs (free-form subjects need the
vision provider); local motion/directional views are approximations; tiles use
cardinal masks (no corner-aware Wang sets yet); no Unity/GameMaker import
scripts or Aseprite interchange yet (generic JSON metadata is provided); one
studio process per data directory. Sample project and PNGs live in `samples/`.

## Licence

MIT — see [LICENSE](LICENSE).
