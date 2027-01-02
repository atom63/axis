# ATOM63 Tools

ATOM63 Tools (tools.atom63.io) is a browser-only procedural visual toolset: thirty-two seeded image and type tools (a photo or a few characters in, a graphic out), each with presets, a seed, a keyframe timeline and loop/video export.

Live: **https://tools.atom63.io** (production = `main`, deployed by Vercel). Branches get no Vercel preview.

## Tools

The tool index (the home page) lists them in shipping order (`src/tools/catalog.ts`); numbers never change.

| No. | Tool | id | What it does |
|---|---|---|---|
| 1 | 字符变图案 Glyph Fill | `glyph-fill` | Fills the outline of a container character with a fill character. |
| 2 | 主体抠图 Subject Mask | `subject-mask` | Cuts the subject out of a photo: cutout, silhouette, outline or check view. |
| 3 | 图像拉伸 Image Stretch | `image-stretch` | Pulls the subject along its own pixels: cell by cell, as a ribbon that bends, made long, or as rays to every side. |
| 4 | 照片字形 Photo Glyph | `photo-glyph` | Fills the subject's silhouette (or the ground around it) with characters or a sentence, optionally in the photo's colours; or stretches a few big ones to its shape, winds bands of words round it, or splits the page into characters of every size. |
| 5 | 切片位移 Slice Shift | `photo-slice` | Cuts the photo into strips or rings; the further from the subject's centre, the further each slice slides; or pulls the subject apart in thick slabs, tears the page into coloured strips, or turns it in wheels. |
| 6 | 等高线 Contour | `contour` | Piles the subject (or a few characters) into a mountain and draws it as contour lines; a character can be carved in as a lake. Or bands of colour that spread out from it, a model cut from board, or rows of ridges. |
| 7 | 店招墙 Sign Wall | `sign-wall` | Makes shop signs from what is in the photo: a wall of them behind the object or tiled into its silhouette, a street to walk down, neon at night, or a crowd round one giant sign. |
| 8 | 图案分区 Region Pattern | `region-pattern` | Splits the photo into colour regions and fills each with a black-and-white pattern (geometric or type) by its tone. |
| 9 | 微图形 Micrographics | `micrographics` | Surrounds the subject with industrial-label or HUD micro type, barcodes, marks and readouts, every value measured from the picture; or gathers them into widget cards, sets them as a full spec sheet, cuts the subject into measured parts, or prints them on labels stuck all over it. The subject can be drawn as a photo, a 1-bit dither, pixels or halftone dots. Supporting graphics come from a built-in library of 45 symbols, monograms (16 frames × 8 arrangements), five kinds of Chinese seal and neon-street signboards set in Chinese and katakana. |
| 10 | 照片印法 Photo Print | `photo-print` | Prints a photo in the palette's inks the way each paper is printed: riso dots in two colours, an ink wash, flat separations, coarse dots, a photocopy, letterpress, paste-up, screen print, light ink on black card, engraved lines, box print, a till receipt, a carbon copy, a blueprint or dot matrix; or as a duotone, a stipple or one spiral line, sharp or dragged. On a page it follows the page's paper. |
| 11 | 胶带 Tape | `tape` | A torn piece of tape (masking, kraft, duct, clear, matte, black, white) or a paper clip. On a page its frame says how long it is cut. |
| 12 | 贴纸 Sticker | `sticker` | Words on a round sticker, a burst or a label, or a photo's subject cut out with a white edge; flat or holographic, and one corner can come away. |
| 13 | 叠纸 Overlay Sheet | `overlay-sheet` | A smaller translucent sheet that softens the page under it and sets the same content in its own layout. In the studio it is Tracing Paper with "Words on the paper" on. Empty fields take the page's words. |
| 14 | 小物件 Object | `object` | Photographed small things, cut out: a paper clip, a binder clip, a push pin, torn white and kraft paper, a hang tag, a blank stamp and a blank receipt. |
| 15 | 绕圈字 Type Around | `type-rings` | Words that go round, in one of three forms: rings pushed out from behind a ball that carries type too, a word a tier round a cone or a tin, or one word on every arm of a snowflake. Each comes back to the picture it began with, so it loops without a seam. (No. 16 Type Cone and No. 17 Type Flake are forms of it now; their files and links still open.) |
| 18 | 裁切卡纸 Cut Card | `cut-card` | A card cut by hand into a shape (another for every seed, or five plain ones by name), in corrugated, recycled or smooth stock. It lies over large type, which shows through it as one pale colour; small type goes on top. |
| 19 | 数据图 Data Chart | `data-chart` | A few typed rows set as a table, a timeline to scale, bars, lanes or a grid. It fills its frame on a page, and the same rows change from one structure to another. |
| 20 | 长虹玻璃 Ribbed Glass | `ribbed-glass` | A pane of patterned glass (reeds, steps, waves, blocks) over the page. The photo and the type under it are refracted rib by rib, live in the editor. |
| 21 | 宫格照片 Photo Tiles | `photo-tiles` | A photo cut into even or uneven tiles, or repeated in each of them, printed in one or two inks. Some stay in place, others turn into a detail, a negative or a flat colour. |
| 22 | 构造线 Construction Lines | `construction` | Edges, nodes, dimensions or rays worked out from where the page's other elements stand, with real numbers. The lines follow when an element moves. |
| 23 | 图案底 Pattern Ground | `pattern-ground` | A page filled with stripes, braids, rings, geometric parts or strata, with a word in it that only the pattern draws: inside the letters the stripes turn, the colours change or the layers slip. Shifted by a whole number the picture is the same again, so it loops without a seam. |
| 24 | 手绘插图 Drawing | `drawing` | Hand-drawn pictures, cut out: thirteen in torn paper, nine in oil pastel, two in ink, three in felt pen, two cut-paper plants and seven painted marks. |
| 25 | 融边字 Merged Outline | `merged-outline` | Letters and small shapes with bands of colour round them. The bands of neighbours run into one island, so the outermost takes the form of the word. Pushed outward by a whole number the picture is the same again. |
| 27 | 空心字 Type Void | `type-void` | A few large letters round an empty shape, each reaching from the shape to the edge of the page. Where the shape comes near an edge the letters there are short, and on the other side long. The shape can go round, and the letters follow. |
| 28 | 每一版 Every Version | `every-version` | One copy laid out up to a hundred times and printed on one sheet, each version in ink over the ones before it and the last one left open in the ink. The sheet opens into the pile of versions it was made from. |
| 29 | 硫酸纸 Tracing Paper | `tracing-paper` | A sheet of tracing paper over most of the page, its edges in sight. What lies under it turns grey and soft, what lies over it is printed on it; several sheets between the elements make several depths. Clouded pulp, worn ink, scratches and dust, five stocks. |
| 30 | 渐变 Gradient | `gradient` | A gradient that fills the page in one of six shapes: arc, bands, silk, tube, folded light or liquid metal. Ten palettes of its own, or any other; coarse grain where the colours change. `gradient.flow` from 0 to 1 loops without a seam. |
| 31 | 质感 Texture | `texture` | One photo, cut-out or gradient in ten textures: flat, cut paper, pen, wireframe, contour, dots, grain, dither, pixels or characters, each from light to heavy, in its own colours or one ink. `columns` and `rows` cut it into bands, a texture each; `texture.slide` from 0 to 1 loops without a seam. |
| 32 | 光栅动画 Barrier Grid | `barrier-grid` | Two to five pictures cut into strips and woven into one, under a clear card with a grid printed on it. The card slides by a strip and the next picture shows: words that take turns, a drawn figure that moves, or a photo's subject that jumps, turns, swings or goes far and near. `grid.slide` from 0 to 1 is there and back, and loops without a seam. |
| 33 | 复古未来元素 Future Parts | `future-parts` | Thirty small parts for a page that looks forward from the past: thorns of liquid metal, tunnels, globes and ground made of lines, made-up instruments, and frames that fit any size. One ink each and a density, and for most a line weight and a seed. `future.run` from 0 to 1 turns, flows or blinks once, and loops without a seam. |
| 34 | 3D 物件 3D Object | `object-3d` | Liquid metal in space: a thorn ring, knot, ball, star, corner, crest, frame and vine, each grown from a seed, in seven metals. And twelve simple things, among them a cursor, a padlock, cherries and a light bulb, in ten materials, colours of their own or the palette's, and four lights. Any angle, drawn without a graphics card, with clear ground round it. `solid.turn` from 0 to 1 turns it once and loops without a seam. |
| 35 | 喷漆泼墨 Paint Marks | `paint-mark` | Marks that land on a page: a spray can's ring, line, cross, arrow and cloud, and ink that was dropped, thrown or flicked. Any of the palette's colours, with more or less spatter and runs; each seed is another go. `paint.drips` from 0 lets the paint run. |

Shared across tools:

- **Seed axis**: a continuous seed axis that glides between seeds. For many variations at once, render a batch with the `axis` CLI.
- **Animation**: a keyframe timeline per parameter and seed (`src/tools/timeline.ts`); every frame is still a plain, deterministic tool run.
- **Annotation layer**: an optional tag line and tool marks set as glyph paths (`src/tools/annotation.ts`).
- **Export**: PNG at 1/2/4x, SVG, the picture's `axis/1` configuration (JSON), and loop video (MP4/WebM), with or without the studio frame.
- **Spot separation**: an Output setting that splits the picture into one riso plate per palette role (ink, accent, secondary), previews their overprint on paper with misregistration and grain, and exports the preview plus black-on-white plates (`<name>.plate-<role>.png`), optionally as halftone dots (`src/separation/`).
- **Layout**: `#/layout` composes several pictures and text on a page grid. A tool on the index opens as a new page, and the browser keeps every page you change. A library beside the page (⌘B closes it) holds every tool's presets, flat shapes (text turns colour where it lies on one), photos, text styles, palettes, effects, ink rolled or brushed on, an old slide, papers, print finishes (foil, holographic foil, varnish, embossing), wear, folds, folded sheets with print on both sides, plastic film, water drops and sheets of acrylic (clear, frosted, dyed, scratched, with fingerprints), to click or drag onto it; "Generate" has the layout engine arrange what is there, and "Draw" (R) does it by chance in one press, with other colours and another paper; words, photos and locked elements stay. It exports PNG, SVG and the page file.
- **Command line**: the `axis` CLI renders configurations to SVG, PNG and MP4 without the browser, and composes several pictures and text on a grid from one page file (`axis/2`), still or moving, with effects over it, a paper under it, print finishes, wear, folds, folded sheets that lie on it, a plastic film and pieces of acrylic; see [docs/AGENT.md](./docs/AGENT.md).
- **Crop, drop zone, hints** on every image tool.
- Fonts: Noto Sans SC Black subset by default, plus lazily loaded 宋体 and serif italic faces. The poster type library (thin and Traditional Song and Hei, five Latin sans; `scripts/fonts/build_poster_fonts.py`) loads only for the face set and text that need it.

Rendering runs in a Web Worker pool (`src/render/`), so slider drags and playback do not block the page. See [ARCHITECTURE.md](./ARCHITECTURE.md#render-workers-srcrender).

## Routes and layouts

- Two levels: home (the bare address, or `#index`) is the library at `#/library`, with every poster, a poster and its versions (`of` in `src/library/sets`) in one place; `#/mine` has your pages and `#/graphics` the tools to start a new one from. Every page opens in the layout editor at `#/layout?page=<id>`. Links to the old tool pages (`#tools/<id>?seed=<n>&preset=<id>`) open a page with that picture on it. Pages are history entries, so the browser's back button walks them and back to home.
- **Languages**: Chinese and English, from the browser language or `?lang=zh|en`; the button at the end of the brand row switches and remembers it. Text lives in `src/i18n/` (see [ARCHITECTURE.md](./ARCHITECTURE.md#languages-srci18n)); generated artwork is never translated.
- **Phone, layout editor** (`src/layout-editor/PhoneEditor.tsx`): a finger drags what it is on, two fingers scale and turn it, and beside it they zoom the page. Along the bottom are the steps a poster is made in (page, grid, layout, paper, print, stack, extras) with the tools of each, or those of what is chosen; a tool ends with a cross that undoes it or a tick. Over them: undo, redo, a button that shows the page as it was opened while it is held, and the layers, which a grip puts in another order. There is no timeline.

## Quick Start

```bash
npm install
npm run dev
npm run studio -- <folder>   # the studio on a folder of configurations (see Local workspace)
```

Open the local Vite URL, usually `http://127.0.0.1:5173/`.

## Local workspace

```bash
npm run studio -- ~/work/posters   # the studio on a folder of configurations
```

The studio opens on the folder: home lists its `*.axis.json` files, pages (`axis/2`) and single tools' configurations (`axis/1`), newest first, each with
its still; files changed since you last opened them are marked, and the list follows the folder as an
agent writes. Open one to edit it in place: changes save back 600 ms after the last one, written
sparse in a fixed key order; opening alone never writes. If the file changes on disk while it is
open, the editor reloads it, and the disk wins over a save still pending. A photo uploaded there is
stored beside the configuration; Export writes `out/<name>.png` and `.svg` (a loop, `out/<name>.mp4`).
An image input can take another configuration's still ("From a configuration"), which the file names
as `{ "from": "<path>" }`; when that configuration changes, the input renders again. A page opens in the layout editor, a
configuration on the tool's own page, which only this studio has. Before it saves over a version it did not write, the studio
keeps that version in `.axis/` beside the file, so an agent can tell what was changed by hand. Under each still is a yes and a no, and a no can say what is wrong; `axis verdicts` reads them back
(also in `.axis/`). The tool index moves to `#/tools-index`. The public site has none of this:
there a page file carries its photos inside (`axis pack`, and every export), so it opens on any computer.

## Commands

```bash
npm run lint
npm run build
npm run check:core      # what CI runs on a pull request, four checks at a time
npm run check:all       # with the long checks CI runs at night
node scripts/ci/run.ts page 'tools 2/4'   # some of it: a check, or one share of a long one
```

Verifiers:

```bash
npm run verify:leaks            # no secrets, local paths or private links in the tracked files
npm run verify:craft            # stylesheets follow the Atom63 craft rules (no literal colours, logical properties, public tokens)
npm run verify:determinism      # same inputs -> same SVG
npm run verify:tools            # every tool: determinism, parameter extremes, presets, limits
npm run verify:layered-posters  # type over type at every page format, measured on pixels (Chromium)
npm run verify:properties       # every past bug fix as a property over generated inputs (fast-check; docs/PROPERTY_TESTS.md)
npm run verify:page             # axis/2 pages: the grid, frames, text and every tool as an element (Chromium)
npm run verify:config           # axis/1 configurations: resolving, validation, sparse writing
npm run verify:separation       # spot separation on synthetic buffers: plates, halftone, overprint, the photo pre-map
npm run verify:cli              # the axis CLI end to end, and SVG parity for every preset (Chromium; MP4 needs ffmpeg)
npm run verify:workspace-server # the local workspace's file API on a temp folder
npm run verify:agent            # the conversation beside a page, with a stand-in for Claude Code
npm run verify:agent-ui         # the same in the browser: the bar at an element, the cards, three versions
npm run verify:workspace        # the local workspace in a browser: home, editing in place, photos, exports, chains (Chromium)
npm run verify:stale-chunk      # a tab opened before a deploy: opening a page reloads once instead of showing an error (Chromium)
npm run verify:open-again       # a page fetches only its own photos and characters, and opened again shows its kept drawings (Chromium)
npm run verify:glyph-stores     # the outlines a build takes out of its large fonts are the fonts' own
npm run verify:i18n             # zh + en dictionaries complete, no untranslated UI text
npm run verify:flow-ui          # a page as steps: a step changed, a version branched off, words for every version (Chromium)
npm run verify:layout-ui        # the layout editor: frames drawn, moved and turned by hand, export equal to the CLI's (Chromium)
npm run verify:tool-ui          # tool UI smoke test incl. upload and export, in English (Chromium)
npm run verify:library         # the poster library: its files, and that every page in it is drawn in full
npm run verify:previews        # the tools' tiles, preset thumbnails and pictured options, drawn ahead by render:previews, are what the tools draw
npm run verify:library-canvas  # the library canvas: drag, zoom, shapes, a poster opened, phone, no WebGL (Chromium)
npm run verify:mockup           # a page as a mockup: every kind with its words, views and choices, from the editor, its sides and light, a hand on it, the saved picture, phone, no WebGL (Chromium)
npm run render:mockup-tiles     # the small pictures of the kinds of mockup and their choices (public/mockups/); with --out, every view large
npm run verify:object           # the page of 3D objects: from the list, material, colour, light and a hand on it, the saved picture on a clear ground, a page it is put on, phone, no WebGL (Chromium)
npm run verify:phone-ui         # phone in Chinese: index home, the layout editor's gestures, steps and layers, export, links and back, language switch (Chromium)
npm run verify:render-worker    # Node, worker and inline renders are byte-identical
npm run verify:ds-tokens        # fails when the design-system token snapshot is stale
```

Other scripts:

```bash
npm run render:previews   # draw the tools' tiles, preset thumbnails and pictured options again, after a tool draws differently
npm run bench:tools       # time tool.run per tool in Node
npm run bench:load        # how long each page of a production build takes to open, on a desktop and on a phone with a slow line
npm run bench:ui          # main-thread long tasks and playback fps on a production build
npm run render:tool-sheet # contact sheet of a tool's presets and seeds
npm run render:ratio-sheet # presets across canvas ratios (--tools, --ratios all, --seeds)
npm run sync:ds-tokens    # refresh the design-system token snapshot
npm run shot -- / out.png # a 2x screenshot of a studio route (--width, --root <checkout> for "before" shots)
```

Browser verifiers use Playwright's Chromium. If the installed browser build does not match, set `PW_CHROMIUM` to a Chromium executable path (the verifiers and `sync:ds-tokens` read it; `bench:ui` and `demo:record` do not yet).

## CI and deploy

- **CI** (`.github/workflows/ci.yml`) runs on every pull request and on pushes to `main`. The checks are listed in `scripts/ci/checks.ts`, each with what it reads. A first job leaves out those that already passed on the same files and spreads the rest over GitHub's machines, four at a time on each. The long ones run only at night, with everything else, and a failure there opens an issue.
- **Deploy**: Vercel builds production only, with no branch previews. `main` goes to production at https://tools.atom63.io, so merge to `main` only with CI green.

## UI demo videos

`npm run demo:record` records a scripted demo of each tool in the real UI: a fake cursor driving real clicks, slider drags and typing, camera push-ins, 2x frames, 1920 x 1200 MP4s in `demos/`.

```bash
npm run demo:record -- --list              # scenes
npm run demo:record -- --preview contour   # fast pass while writing a scene
npm run demo:record                        # every scene, one MP4 per tool
```

The recorder, its SOP and rules are the shared [`evertake`](https://github.com/atom63/evertake) package from npm; this repo keeps the scenes (`scripts/demo/scenes.ts`) and `demo.config.ts`. Studio notes: [docs/DEMO_VIDEOS.md](docs/DEMO_VIDEOS.md). Agents use the `record-ui-demo` skill in `.claude/skills/`.

## Project Map

- `src/tools/`: the tools (one folder each), the tool catalog, shared image/mask helpers, timeline, seed axis, annotation layer, design-system token snapshot.
- `src/render/`: the Web Worker render pool, output cache and upload decoding.
- `src/main.tsx`, `src/router.tsx`, `src/theme.tsx`: the app entry, its TanStack Router routes (hash history) and the theme provider (the DS personalization controller from `@atom63/ui-react/theme`, in `src/hooks/usePersonalization.ts`: mode, theme, brand, surface, type scale and radius, set from the DS Appearance menu or ⌘,), in the shape of the `@atom63/create` app starter. Every desktop page is a DS `AppView` window frame (`chrome="flush"`): the top bar, the panel, the main region, and in the local workspace's tool page the inspector as the aside and the timeline as the docked bar.
- `src/pages/`: the index, the layout editor, and the local workspace's home and tool page; `src/components/` the studio's components (`tool-page/` for the tool page's pieces, `phone/` for the phone's); `src/hooks/` and `src/lib/` the hooks and helpers they share; `src/styles/` the stylesheets by area, imported in order from `src/styles.css`.
- `src/engine/`: parameter definitions, the seeded PRNG, the grain pass and SVG to PNG, shared by the tools.
- `src/io/`: PNG/SVG/JSON and video export.
- `scripts/`: verifiers, benches, the demo recorder (`scripts/demo/`), sample and font builders, and the Blender scripts behind `public/materials/` (`scripts/materials/`).
- `docs/`: the agent guide (`AGENT.md`), the demo video SOP, the artwork visual QA SOP (`ARTWORK_QA.md`).

## Design System

The studio UI consumes the Atom63 design system from npm (`@atom63/ui-react`, `@atom63/styles`, pinned betas):

- `src/main.tsx` imports `@atom63/ui-react/styles.css` and wraps the app in `Atom63Theme` (dark mode, modern theme). `index.html` sets the same mode on `<html>` so portaled popups match.
- Controls are DS components (`Button`, `Select`, `Slider`, `Input`, `Switch`, `Tabs`, `SegmentedControl`, `Popover`, `Collapsible`, `TabBar`, `AppView`, …). Studio CSS reads only public `--a63-*` tokens for colour, text and focus.
- Geist and Geist Mono (the faces the DS font tokens name) are served from `public/fonts/`. Micrographics sets type by script. Latin, digits and kana use M PLUS 1 Code. Display Han uses 黑体 (label sheets) or a heavy Song (HUD sheets). Small Han uses Noto Sans SC at the label's weight (`scripts/fonts/build_label_fonts.py`). All of these are OFL; [ASSETS.md](./ASSETS.md) covers the rest.
- Tool output is plain SVG that must render the same in Node, in workers and in rasterised video frames, so it never reads CSS variables. `npm run sync:ds-tokens` resolves the DS tokens in a browser and writes `src/tools/ds/atom63Tokens.generated.ts`; `npm run verify:ds-tokens` fails when that snapshot is stale. Run the sync after upgrading the DS.
- From that snapshot: the "With UI" loop frame is painted in DS light or dark mode with Geist embedded, and every tool gets optional `Atom63 ·` palette presets. The tools' own palettes stay the defaults.

After `npm install`, use `npx atom63 component <name>` / `npx atom63 token <name>` to look up a component contract or token before adding UI.

## Read next

- [ARCHITECTURE.md](./ARCHITECTURE.md) before changing the engine, the render workers or adding a tool.

## License

The source is public to read, but it is not open source: all rights are reserved. [LICENSE](./LICENSE) has the terms for
the code, [NOTICE](./NOTICE) those for the studio and what you export.

| You want to | Terms |
| --- | --- |
| Use the studio at tools.atom63.io, for paid work too | Allowed, free for now. These terms may change later |
| Use the pictures and videos you export, for paid work too | Allowed, without asking and without a credit. ATOM63 claims no rights in them, and a later change of terms does not touch what you exported before it. Library posters have the terms in the next row |
| Remix a poster from the library, for paid work too | Allowed, without asking and without a credit. Selling a poster or a remix of it as a template is not, and to publish or sell one as it is, ask first |
| Read this code on GitHub, or fork it there | Allowed |
| Run, copy, change, pass on or sell this code, or use it in a product or service | Needs written permission from ATOM63 first: open an issue |

Copies published earlier under the MIT License or the PolyForm Noncommercial License keep those terms. Fonts, pictures, the posters in the
library and the Atom63 name and logo have terms of their own: see [ASSETS.md](./ASSETS.md).

Exported files name the program that made them in their metadata (`src/credit/credit.ts`). The credit mark in the
corner of the picture is off until you turn it on.
