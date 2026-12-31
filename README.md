# Classic Sand

An analog watch face for round Garmin watches with AMOLED (360, 390, 416, 454 and 466 pixels) and MIP screens (218, 240, 260 and 280 pixels), among them epix (Gen 2) and Pro, fēnix 6, 7, 8, 9 and E, Forerunner 165, 255, 265, 955, 965 and 970, Venu 2S, vívoactive 3 Music, 4 and 5. The full list is in `faces/classic-sand/manifest.xml`. It is the first face in this repository; others can share its engine, see [ARCHITECTURE.md](ARCHITECTURE.md).

![Active and always-on](faces/classic-sand/previews/presentation.png)

## FLUX

The second face, in `faces/flux`: Audiowide numerals and up to three widgets. **Left widget**, **Right widget** and **Bottom widget** each show calories, steps, heart rate, battery, floors climbed, intensity minutes (this week), or nothing: with Off the dark disc goes away too and the bare metal dial shows. The colors of the text, the progress and the hands are separate settings. Every command below works on it with `FACE=flux` in front, for example `FACE=flux ./build.sh run`; `FACE=flux ./build.sh assets` runs `faces/flux/tools/generate.js`. Its metal is painted by the same code as the Classic Sand dials (`paintMetal` in `tools/lib/dial.js`; the greys are `METAL` in `generate.js`). The calorie ring is full at 2500 kcal, resting calories included, because Garmin has no calorie goal (`CALORIE_GOAL` in `FaceComposition.mc`); the heart rate ring runs from 40 to 190.

The hands, the center cap and the progress ring are the SVG files in `faces/flux/assets/artwork`, drawn for a 416 pixel dial. The generator turns them into gray pictures for each screen size, and the watch colors and turns them with `Dc.drawBitmap2()`: white takes the chosen color, black stays black. After editing an SVG run `FACE=flux ./build.sh assets`. The disc under a widget is `Well.png` there, a picture of its own and not part of the dial; 64-color screens get a plain black one. These pictures need `automaticPalette="false"` (not the disc, which is never turned): a watch refuses to turn a picture with a palette. The filled part of a ring is laid from pieces of arc (90, 30 and 10 degrees and a dot), because a picture can be turned but not cut along an angle.

`drawBitmap2()` needs API 4.2.1, so FLUX leaves out the fēnix 6 series, Venu (D), vívoactive 3 Music, 4 and 4S. Venu 2S is left out only because the device files installed here (2022) end at API 4.1.1; Garmin's documentation lists it as supported. After updating it in the SDK Manager, add `venu2s` to `manifest.xml` and `monkey.jungle` with `resources-360`.

The texts and pictures for the Connect IQ Store are in `faces/flux/store`. `FACE=flux node faces/flux/tools/store.js` draws the pictures again; the texts are written by hand.

![FLUX](faces/flux/previews/active.png)

## What has been tested

| Check | Status |
|---|---|
| Automated tests (`npm test`, 108 tests) | **Passed**, in Node |
| Monkey C source runs and draws correctly | **Passed**, in this project's own Node runtime |
| Always-on display, all 720 minutes | **Passed**, in the same runtime. See `faces/classic-sand/previews/aod-report.json` |
| Compilation with Garmin's `monkeyc` | Passed for epix2, fenix6spro and, with the editor, fenix847mm with SDK 9.3.1. Other devices not compiled since the engine was split |
| Garmin simulator | Checked fēnix 7X and epix Gen 2, including epix Always-Active, before the dial redesign shown in `faces/classic-sand/previews/before-after.png`. After it: starting, the on-watch settings and saving, see below. Always-Active not repeated. fēnix 6S Pro: starting and the on-watch settings, with the options that need the most memory. After the engine was split: epix Gen 2 starting; fēnix 6S Pro starting, the settings, the theme and hand style previews and saving a theme |
| A real watch | **Not done** |

The Node runtime (`tools/lib/monkeyc.js`) runs the real `.mc` files and is strict about types, array bounds and unknown APIs. It is not Garmin's compiler, so it can miss compiler errors, memory limits and drawing differences.

## Build on macOS

You need:

1. **Connect IQ SDK.** Open Garmin's SDK Manager, sign in, download the latest SDK and the **Epix (Gen 2)** device, and make that SDK the current one.
2. **Java**, for Garmin's compiler: `brew install --cask temurin`
3. **Node 18 or later**, only if you want to change the design, previews or tests.
4. **pngquant and oxipng**, only to regenerate the images: `brew install pngquant oxipng`

```bash
./build.sh compile    # compile bin/ClassicSand.prg
./build.sh run        # compile and open in the simulator
./build.sh            # regenerate assets and previews, test, compile
./build.sh package    # .iq file for the Connect IQ Store
./build.sh beta       # the same for a beta upload, with its own app id (BETA_ID in face.env)
```

The first build creates `developer_key.der`. Keep it: Garmin only accepts app updates signed with the same key. To use a key you already have, set `DEVELOPER_KEY=/path/to/key.der`.

If the compiler stops on type checks alone, run `TYPECHECK=0 ./build.sh compile`.

### Run from VS Code

With Garmin's Monkey C extension: File > Open Workspace from File, `ClassicSand.code-workspace`. In Run and Debug choose **Run FLUX** or **Run Classic Sand**, press F5 and choose a watch. Builds go to `bin` inside the face's folder.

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

## Shortcuts

Touch and hold (a watch face does not receive short taps) opens the watch's own screen: the date opens the calendar, the lower display opens battery or steps, whichever it shows, and the status row opens battery. This needs a touch screen, API 4.2.0 and the `ComplicationSubscriber` permission; other watches ignore it. The touch areas are the `RectBounds` in `FaceComposition.mc`, the screens are the widgets' actions.

## Settings

Dial theme, hour markers, hand style, luminous color, seconds hand on/off and color, logo or status row above the center, battery/steps/hidden below it, data color, always-on color and brightness, and restore defaults. Changes made on the phone apply immediately through `onSettingsChanged()`.

On the watch, the system's watch face menu opens the same list. Each row opens a full-screen preview drawn by the face's own code. UP/DOWN or a vertical swipe changes the option in place: only the part being set changes, the rest of the face stands still, and an arc on the left shows the position, drawn to match the one in Garmin's own watch face list. It is one screen on purpose, because the system's `ViewLoop` slides the whole face.

A preview has two independent parts. `PreviewFrames` keeps the finished picture of the option and of the one before it; the new option appears from the center outward (0.25 s), and because both pictures are equal outside the part being set, only that part is seen to change. A theme changes the whole dial, so it switches at once. `PreviewOverlay` moves the arc's mark; the option's name is not written over the face, it stands in the menu row. The mark is as long as one option's share of the arc, so it is long for two options and short for many. The arc leaves 3 seconds after the last press and comes back with the next one. The face is drawn once per option, not once per animation step. Options switch at once where there is no memory for the pictures or the watch is in low-power mode. Animations use `WatchUi.animate()` and exist only in the settings; the face and the Always-On Display never start one. START or a tap saves it, BACK leaves without saving.

| Level | Used when | Tested |
|---|---|---|
| 1. Garmin's watch face editor | The build includes `source-editor`, and the watch returns a `WatchFaceConfig` | Compiled with the epix Pro 47 mm profile; logic tested in Node. **Never seen in the editor**: the simulator needs a device such as `fenix847mm`, which is not in the manifest or installed |
| 2. Menu and preview | Everywhere else | Tested in Node. Opening, saving and leaving were checked in the Garmin simulator with the earlier, sliding previews; the preview in place was checked there on fēnix 6S Pro |

Without `getSettingsView()`, only the phone settings remain.

`Config` is the only source of values, in this order: Garmin's editor for what it covers (theme and hands as one style, lower display, data color, seconds hand color), then the stored properties, then the default. A phone change is copied into the editor's active configuration, so the latest change wins. **Status row.** "Upper display" can replace the logo with the battery, its percentage and, only while active, the do-not-disturb and alarm icons (`faces/classic-sand/previews/status-row.png`). The battery fills with the charge. Icons and digits always share one color: the theme's, or "Data color". The values are read once a minute and whenever the face is shown again. The lower display draws the battery with the same `BatteryDefaultRenderer`, so both look alike; steps have their own icon, and one accent line sits below the value. The dial images still contain the logo; a small piece of plain dial (`plate_*.png`) covers it. The icons are the SVG files in `faces/classic-sand/assets/icons`, built into `IconFont`.

The menu leaves out what the editor covers and keeps the rest: markers, luminous color, upper display, seconds hand on/off, always-on and restore defaults.

**Add a setting:** one entry in `settingsModel()` in `tools/generate-themes.js`, then use `Settings.<NAME>` where it is drawn. The phone settings, menu, previews and validation follow.

## How it fits together

The code structure is in [ARCHITECTURE.md](ARCHITECTURE.md). The generated files, all inside `faces/classic-sand/`:

```
assets/*.json ──> tools/generate-themes.js ──> source/generated/Themes.mc and Settings.mc, resources/ (settings, strings),
                                                 source-editor/EditorTable.mc, resources-editor/
              ──> tools/generate-hands.js  ──> resources/shapes, source/generated/Shapes.mc
              ──> tools/generate-dial.js   ──> resources-416, -360, -390, -454, -466, -280, -260, -240, -218 (dials, caps, fonts)
              ──> tools/optimize-images.js ──> the same PNG files, compressed
*.mc          ──> tools/generate-preview.js ─> previews/   (runs the Monkey C code itself)
```

When a setting changes, `compose()` in `FaceComposition.mc` rebuilds only the parts that depend on it. The dial background, hour markers and numerals share one picture per theme and marker style, because the soft shadows are painted into the dial.

Do not edit `source/generated/` or the generated resources; a test fails if they differ from the JSON.

## Add a theme

1. Create `faces/classic-sand/assets/forest.json`. Anything you leave out comes from the parent.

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

See [Create a watch face](ARCHITECTURE.md#create-a-watch-face).

## Add another watch

Artwork is included for 360, 390, 416, 454 and 466 pixels (AMOLED) and 280, 260, 240 and 218 pixels (MIP). Add the product id to the face's `manifest.xml` and one line to its `monkey.jungle` (examples are there).

A watch with Garmin's watch face editor also needs `source-editor` and `resources-editor` in `monkey.jungle` (example there) and the `ComplicationSubscriber` permission in `manifest.xml`, because `Complications.Id` requires it.

For another size, run `node tools/generate-dial.js 400`, which creates `resources-400`, then `npm run optimize`.

After the images are generated and before compiling, `pngquant` reduces the AMOLED dials to 128 colors (one palette per theme and size, shared with the plate that covers the emblem) and `oxipng` compresses all pictures without loss. To keep more colors: `PNG_COLORS=256 ./build.sh assets`. MIP dials keep their exact panel colors. AMOLED dials are not dithered, neither here nor by `generate-dial.js`. Garmin's compiler encodes PNG files again, so only the smaller number of colors makes the app smaller; `oxipng` only makes the files in the project smaller.

The minute hand and its shadow advance once per minute in every mode. MIP watches use a separate path with partial updates for the seconds hand. Sizes up to 280 pixels are generated in the 64 colors those screens can show: the same brushed dial as on AMOLED, with blue-noise dithering between the panel's colors (`noise()` in `tools/lib/raster.js`), and solid black or white numerals, emblem and data so they stay sharp.

Soft tones look alike in 64 colors, so MIP watches draw some colors differently: `options.mipColors` in `base.json` lists the replacements for the hands, inserts and data, and `mip` in each of `handStyles` gives a dark and a light color for the hand's body and edge. The seconds hand is a line with a whole number of pixels, at least 3, so its width is the same at every angle.

Watches before API 4.0.0, such as the fēnix 6 series, keep pictures in the app's own memory (96 KB on `fenix6spro`). Three things make the face fit there: hand shapes and color ramps are JSON resources instead of code, MIP dials have at most 16 colors, and there are no full-screen buffers. Without those, the seconds hand is hidden while the watch sleeps, and options in the settings switch without the transition.

## Fonts

Numerals use Montserrat, under the SIL Open Font License (`faces/classic-sand/assets/fonts/OFL.txt`). FLUX uses Audiowide, under the same licence (`faces/flux/assets/fonts/OFL.txt`).
