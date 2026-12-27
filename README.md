# Classic Sand

An analog watch face for the Garmin Epix (Gen 2), 416×416 AMOLED, and fēnix 7X, 280×280 MIP, built on a small reusable watch face engine.

![Active and always-on](previews/presentation.png)

## What has been tested

| Check | Status |
|---|---|
| Automated tests (`npm test`, 48 tests) | **Passed**, in Node |
| Monkey C source runs and draws correctly | **Passed**, in this project's own Node runtime |
| Always-on display, all 720 minutes | **Passed**, in the same runtime. See `previews/aod-report.json` |
| Compilation with Garmin's `monkeyc` | Passed for epix2 and fenix7x with SDK 9.3.1 |
| Garmin simulator | Checked fēnix 7X and epix Gen 2, including epix Always-Active, before the dial redesign shown in `previews/before-after.png`. Not repeated since |
| A real watch | **Not done** |

The Node runtime (`tools/lib/monkeyc.js`) runs the real `.mc` files and is strict about types, array bounds and unknown APIs. It is not Garmin's compiler, so it can miss compiler errors, memory limits and drawing differences.

## Build on macOS

You need:

1. **Connect IQ SDK.** Open Garmin's SDK Manager, sign in, download the latest SDK and the **Epix (Gen 2)** device, and make that SDK the current one.
2. **Java**, for Garmin's compiler: `brew install --cask temurin`
3. **Node 18 or later**, only if you want to change the design, previews or tests.

```bash
./build.sh compile    # compile bin/ClassicSand.prg
./build.sh run        # compile and open in the simulator
./build.sh            # regenerate assets and previews, test, compile
./build.sh package    # .iq file for the Connect IQ Store
```

The first build creates `developer_key.der`. Keep it: Garmin only accepts app updates signed with the same key. To use a key you already have, set `DEVELOPER_KEY=/path/to/key.der`.

If the compiler stops on type checks alone, run `TYPECHECK=0 ./build.sh compile`.

### Check in the simulator

- **Always-on:** turn on the simulator's low power mode and its always-on display option, then look at its burn-in heat map.
- **Memory:** open the memory view. The watch face limit on this watch is 128 KB; bitmaps and fonts use the separate graphics pool.
- **Settings:** use the simulator's app settings editor.

### Install on the watch

Connect the watch by USB and copy `bin/ClassicSand.prg` to `GARMIN/Apps`. macOS needs an MTP app for this, such as OpenMTP. Settings for sideloaded faces are not always available in the phone app; a beta upload to the Connect IQ Store is the dependable way to test them.

## Always-on display

| Measured over 720 minutes | Sword hands | Dauphine hands | Limit |
|---|---|---|---|
| Most pixels lit, of the round display | 1.99% | 1.67% | 5% (project target) |
| Most pixels lit, of the full 416×416 | 1.56% | 1.31% | 10% (Garmin) |
| Highest relative luminance | 0.74% | 0.59% | 10% (Garmin, API 5 and later) |
| Longest any pixel stays lit | 3 min | 3 min | 3 min (older Garmin rule) |

Any pixel that is not pure black counts as lit, including soft edges.

Two phases swap every minute. Markers move sideways by more than their width. Each hand shows its right half, then its left half. The straight edge runs parallel to the true hand angle, so the time stays exact.

## Settings

Dial theme, hour markers, hand style, luminous color, seconds hand on/off and color, battery/steps/hidden, always-on color and brightness, and restore defaults. Changes apply immediately through `onSettingsChanged()`.

## How it fits together

```
assets/*.json ──> tools/generate-themes.js ──> source/generated/Themes.mc, resources/ (settings, strings)
              ──> tools/generate-hands.js  ──> source/generated/Shapes.mc
              ──> tools/generate-dial.js   ──> resources-416, -390, -454, -280 (dials, caps, fonts)
source/**/*.mc ─> tools/generate-preview.js ─> previews/   (runs the Monkey C code itself)
```

| Engine file | Job |
|---|---|
| `WatchFaceEngine` | Builds the renderers, chooses active, always-on or partial drawing |
| `DialRenderer`, `HandRenderer`, `ComplicationRenderer`, `AodRenderer` | Draw one part each |
| `Geometry` | Polygon rotation and color helpers |
| `DeviceProfile` | Screen size and abilities of the watch |
| `SettingsManager` | Reads settings, with safe fallbacks |
| `Theme` | The values a theme provides |

The engine contains no colors or sizes from a specific face. Do not edit `source/generated/` or the generated resources; a test fails if they differ from the JSON.

## Add a theme

1. Create `assets/forest.json`. Anything you leave out comes from the parent.

   ```json
   {
     "id": "forest",
     "extends": "base",
     "name": "Forest",
     "order": 2,
     "dial": { "base": "#4E6B52", "highlight": "#E3F0DC", "shadow": "#0C1A10" },
     "markers": { "minorTick": "#E3F0DC" },
     "numerals": { "color": "#F1F5EA", "bevel": "#0C1A10" },
     "complication": { "text": "#F1F5EA" },
     "emblem": { "label": "FOREST", "color": "#F1F5EA" }
   }
   ```

   `id` must be a plain lowercase word that matches the file name. `order` numbers the themes from 0 without gaps; add new themes at the end, because the number is saved in users' settings.
2. Run `./build.sh`. The theme appears in the settings menu, and the tests check it.

To make a new hand shape, add it to `silhouettes` in `base.json` and refer to it from `handStyles`. All sizes ending in `R` are fractions of the dial radius.

## Make another watch face with the same engine

1. Copy the project. Replace the theme files in `assets/` with your own; keep `base.json`.
2. In `manifest.xml`, set a new `id` (run `uuidgen`) and new entry class.
3. Rename `ClassicSandApp.mc` and `ClassicSandView.mc` and their classes. They only pass system callbacks to the engine.
4. Change `AppName` in `tools/generate-themes.js` and `ClassicSandApp` in `tools/lib/device.js`.
5. Run `./build.sh`.

## Add another watch

Artwork is included for 390, 416 and 454 pixels (AMOLED) and 280 pixels (MIP, used by `fenix7x`). Add the product id to `manifest.xml` and one line to `monkey.jungle` (examples are there). For another size, run `node tools/generate-dial.js 360`, which creates `resources-360`.

The minute hand and its shadow advance once per minute in every mode. MIP watches use a separate path with partial updates for the seconds hand. Sizes up to 280 pixels are generated in the 64 colors those screens can show.

## Fonts

Numerals use Montserrat, under the SIL Open Font License (`assets/fonts/OFL.txt`).
