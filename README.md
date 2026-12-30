# Lighter

Lighter is a local-first pixel art studio for game assets. It combines a native-grid editor, an OpenAI Agents SDK artist and a local artist, animation and tile tools, local project storage, and game-oriented exports. The application runs in a desktop browser on Windows, macOS, and Linux.

## Get started

Install Node.js 22.12 or newer and npm. Node.js 24 was used for development and verification.

```sh
npm ci
npm run dev
```

Open the address printed by the server, usually http://127.0.0.1:5173. The first launch opens the Evergreen RPG sample project. The server listens on loopback only. Set `PORT` to change the port and `PIXEL_DATA_DIR` to change the project directory.

For a production build:

```sh
npm run build
npm start
```

To create a portable source-independent application archive:

```sh
npm run package
```

Extract `lighter.zip` and run `start.cmd` on Windows or `sh start.sh` on macOS and Linux. The launcher installs production dependencies on first use and requires Node.js and access to the npm registry. This archive is a local web application and does not include a standalone operating-system installer.

## Workspace

- The project selector opens, creates, duplicates, deletes, imports, and restores projects. Export the native project format to move a project between machines.
- The explorer groups characters, sprites, tilesets, and effects. Open an asset's options to rename, tag, duplicate, delete, or approve its identity.
- The canvas supports pencil, eraser, fill, eyedropper, line, rectangle, ellipse, selection, and move tools. Right-click for selection transforms and AI region locks. Alt-drag or middle-drag pans a zoomed canvas.
- Switch to Layers to add, reorder, rename, duplicate, merge, hide, lock, and mask layers. Double-click a layer name to rename it. Masks can be edited with the drawing tools.
- Edit the palette to select a built-in palette, import a GIMP palette, extract frame colors, or enter hex values. The optional remap action changes existing artwork and can be undone.
- The timeline supports playback, looping, frame duplication, deletion, reordering, locking, and duration editing. The Animation workspace exposes onion skinning and direction selection.
- The Tileset workspace previews an interactive tilemap. Build transitions creates a 16-tile cardinal mask set. Click cells to change the preview and inspect adjacent transitions.
- AI Studio accepts creation, animation, and targeted edit requests. Choose a source asset or a selection for edits. Choose a style reference for creation. Stop generation to cancel an active request.

### Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Pencil, eraser, fill, eyedropper | B, E, F, I |
| Line, rectangle, ellipse | L, R, O |
| Select, move | M, V |
| Grid | G |
| Undo, redo | Ctrl/Cmd+Z, Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z |
| Copy, cut, paste selection | Ctrl/Cmd+C, X, V |
| Clear selection / delete selected pixels | Escape / Delete |
| Save | Ctrl/Cmd+S |
| Submit AI request | Ctrl/Cmd+Enter |

## AI providers

The default **Local artist** runs entirely on the machine. It uses handcrafted, pixel-native geometry for knights, potions, crystals, swords, creatures, trees, chests, buildings, and terrain. It supports color replacement using two hex colors, for example `Replace #70859a with #4f6077`. Local animation derives poses from an existing frame. Local knight views use shared character geometry. Other multi-direction requests require the vision provider.

For general natural-language generation and visual critique, Lighter uses the [OpenAI Agents SDK](https://openai.github.io/openai-agents-js/). Set an OpenAI API key in the server environment before starting the application.

PowerShell:

```powershell
$env:OPENAI_API_KEY = "your-key"
npm run dev
```

macOS or Linux:

```sh
export OPENAI_API_KEY="your-key"
npm run dev
```

When a key or compatible endpoint is configured, AI Studio selects OpenAI by default. Use the provider selector to switch to Local. Expand **Generation settings → Provider & limits** to configure models and limits. The key stays on the server and is never included in the project or browser bundle. Use your operating system's secret manager or environment injection for durable credential handling. Do not commit keys or place them in project files.

An OpenAI-compatible Responses endpoint can be configured through `OPENAI_BASE_URL`. HTTPS is required except for loopback HTTP. The endpoint must support structured JSON output and image inputs for visual review. Set the drawing and critique models in the provider settings. Request timeouts, retries, output-token budgets, and optional estimated cost limits are configurable. Cost estimates require user-supplied input and output prices per million tokens. Image token estimates are conservative approximations and actual billing is determined by the provider.

The default output budget is 12,000 tokens. When reviews are enabled, Lighter reserves approximately one quarter for them. If the provider reports an output-token limit, increase **Generation settings → Provider & limits → Token limit** up to 32,000 or simplify the drawing. Reasoning models may also consume this budget on reasoning tokens. An incomplete drawing is never applied automatically.

The OpenAI provider sends the request and any selected reference artwork to the configured endpoint and can incur API charges. No live provider evaluation is performed by the ordinary test suite.

## Architecture

| Area | Responsibility |
| --- | --- |
| `src/domain.ts` | Serializable projects, assets, identities, layers, masks, frames, palettes, and pixel encoding |
| `src/engine.ts` | Integer-grid raster operations, transforms, analysis, edge checks, and validation |
| `src/art.ts` | Handcrafted geometry, projections, directional character views, and terrain transitions |
| `src/workflows.ts` | Local generation, animation, targeted revisions, palette enforcement, and style processing |
| `src/components/` | Editor, explorer, timeline, tilemap, AI controls, and dialogs |
| `src/useStudio.ts` | Project state, undo and redo, autosave, recovery, cancellation, and streamed activity |
| `server/agent.ts` | Planning, provider calls, visual critique, revision selection, and usage tracking |
| `server/tools.ts` | Validated, bounded pixel tool batches |
| `server/schema.ts` | Validation of projects, requests, and drawing commands |
| `server/store.ts` | Atomic local saves, backups, and revision history |
| `server/exporter.ts` | PNG, indexed PNG, APNG, GIF, WebP, sheets, metadata, palettes, and ZIP exports |
| `server/importer.ts` | Image and sprite-sheet import |

Pixels use packed unsigned RGBA values. Zero is transparent and all other stored pixels are opaque. Raster operations work on integer coordinates. The editor and agent share the same engine. Manual strokes retain frame-level history, and the project store keeps the previous 20 saved revisions plus a recovery backup. IndexedDB stores the latest browser recovery snapshot.

### Agent workflow

1. Validate the request, project constraints, selected frame, and source.
2. Plan an ordered set of bounded drawing operations using the selected provider.
3. Execute validated operations on a copy of the artwork.
4. Construct animation from shared visual information and directional views.
5. Render a preview, check pixel structure and palette compliance, and request visual critique when configured.
6. Apply targeted corrections to the selected frame and layer, preserving locked regions, colors, and frames.
7. Compare technical quality before accepting a revision and return the best retained result with review notes.

The deterministic quality measure considers nonempty bounds, palette validity, color count, and isolated pixels. It is a technical heuristic and does not establish artistic quality. Visual assessment remains necessary.

### Agent tools

`executeTools(asset, calls, palette?)` in `server/tools.ts` validates a batch and returns a new asset and structured results. The source remains unchanged on failure. Supported tools include:

- `inspect`, `preview`, `edges`, and `compare` for artwork inspection
- `draw` for pixels, lines, rectangles, ellipses, polygons, quadratic curves, fills, replacements, outlines, and checker patterns
- `transform` for moving, copying, flipping, and rotating a region
- `layer` for creating, renaming, duplicating, reordering, locking, hiding, deleting, and merging layers
- `frame` for duplication, deletion, locking, and duration changes

The provider emits validated drawing commands. The server bounds coordinates, dimensions, batch sizes, frames, and total pixels. It never executes provider-supplied code or exposes filesystem operations to the agent.

### Identity and animation

Assets retain an identity ID, description, palette, features, proportions, lighting, and approval state. Local knight views construct front, rear, side, and angled geometry from shared design elements. Existing-frame animation preserves source pixels where possible and derives motion from the selected frame. Frames and layers can be locked. AI edits operate on the selected frame and layer and respect region and color locks.

### Tiles

The local terrain generator creates repeatable edges. The transition builder creates all 16 combinations of north, east, south, and west neighbors. The tilemap preview selects tiles by those masks. Edge signatures can be compared deterministically through the engine and tool API.

## Project files and exports

Projects are JSON documents with a version field, UUID, assets, palette, rules, and optional conversation history. Each asset contains frames and layers with native pixel arrays. Import a `.pixel.json` file through the project selector. PNG, GIF, WebP, and JPEG artwork can be imported through **New asset → Import existing artwork**. A sheet can be split using a row and column grid. Semi-transparent imported pixels are thresholded at 50 percent.

Export options include:

- Current-frame PNG and indexed PNG
- Sprite sheets with spacing, padding, extrusion, nearest-neighbor scaling, and optional power-of-two dimensions
- Individual PNG frames in a ZIP
- Animated GIF, lossless WebP, and APNG
- JSON metadata with frame rectangles, durations, directions, anchors, and identity
- Tiled tileset metadata for tile assets
- GIMP GPL palettes, native projects, and a combined sheet/frame/metadata ZIP

GIF is limited to 256 colors and centisecond timing. APNG preserves exact frame count and millisecond delays. If an encoder merges identical frames, the application reports the issue and recommends APNG.

## Tests and evaluation

```sh
npm test
npm run typecheck
npx playwright install chromium
npm run test:e2e
npm run evaluate
```

The unit and integration suite covers raster operations, palette validation, layers, tools, animation, tile edges, persistence, provider failures, and exports. The browser test uses an isolated local server and disables external AI. Evaluation writes actual rendered outputs and technical metrics to `dist/evaluation/index.html` and `report.json`. The 14 cases cover sprites, characters, directions, animation, terrain, buildings, props, recoloring, and frame revision.

To run the optional live-provider evaluation, configure credentials and explicitly set `PIXEL_EVALUATE_PROVIDER=1`. This can make many paid requests. Set `PIXEL_MODEL` to choose a model. Provider outputs and usage appear in `provider.html` and `provider-report.json`. Human artistic review is still required.

Sample project and native-resolution PNGs are in `samples/`. Regenerate them with `npm run samples`.

## Limitations

- Local creation covers the documented motifs. Free-form subjects, detailed visual critique, and arbitrary style interpretation require a configured vision-capable provider.
- Local motion and new directional views are approximations. Imported character anatomy is not automatically segmented into a full rig. Review hand placement, contacts, and silhouettes before shipping.
- The local tile system uses cardinal masks. Full corner-aware Wang sets, engine-specific import scripts for Unity and GameMaker, and Aseprite document interchange are not implemented. Generic JSON metadata is available for engine importers.
- The local style and lighting transformations are limited. Custom style descriptions are interpreted by the configured AI provider.
- The project store is designed for one local studio process per data directory. Concurrent writers from multiple processes are unsupported.
- Browser recovery is a local fallback. Keep native project exports or backups for important work.
- Provider behavior, image understanding, and artistic quality depend on the selected model. Mocked tests cannot verify live artistic quality.

## Extending the studio

Add generation strategies in `src/art.ts` and route them through `src/workflows.ts`. Add new tool schemas and bounded implementations in `server/tools.ts`, with tests for invalid input and locked content. Provider integrations belong behind the server-side agent boundary. Keep rendering and editing on the shared pixel engine. Run the tests, build, and inspect the evaluation report before changing generation defaults.

## Command-line sprite generation

The `lighter` command generates sprites using the same pixel engine as the studio. Node.js 22.12 or newer is required.

From a checkout, run `npm ci`, `npm run build`, then `npm link` to install the command globally. Alternatively, create a package with `npm pack` after building and install the resulting archive with `npm install -g <archive.tgz>`.

```sh
lighter list
lighter generate "blue potion" --size 32 -o potion.png
lighter generate "armored knight" --kind character --frames 4 --motion walk --format sheet -o knight.png
lighter generate "crystal" --palette Ocean --scale 4 -o crystal.png
lighter generate "forest terrain" --kind tileset --format bundle -o terrain.zip
lighter --help
```

Local generation supports the motifs shown by `lighter list` and works offline. For free-form descriptions, choose `--provider openai` and set `OPENAI_API_KEY` in your environment. Provider requests can incur charges. Use `--model` to select a compatible model. Existing output files are protected unless `--force` is supplied. For a native studio project, use `--format project`. Specify `--format sheet` to export multiple frames as a PNG sheet.
