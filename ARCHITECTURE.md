# Architecture

One repository, several watch faces, one shared engine. A face is a folder in `faces/` that builds on its own; the engine never names a face.

```
engine/
  source/
    core/          BaseApp, BaseWatchFace, BaseComposition, DeviceProfile, SecondsLayer
    interaction/   FaceDelegate (touch and hold, power budget)
    rendering/     Geometry, Paint
    bitmap/        optional: TintedBitmap, a gray picture in any color and at any angle (API 4.2.1)
    analog/        optional: bitmap dial and cap, faceted hands, seconds hand, Always-On Display, Theme
    settings/      Config, FaceConfig, on-watch menu and previews
    widgets/
      core/        Widget, WidgetManager, DataProvider, WidgetRenderer, WidgetAction, ComplicationAction
      bounds/      Bounds, RectBounds, CircleBounds
      battery/ steps/ date/ status/    provider, action, widget, default renderer
      gauge/       steps, calories, heart rate, battery, floors and intensity minutes as GaugeData (value on a scale), for renderers that show progress
  source-basic/    empty NativeEditor, for faces or watches without Garmin's watch face editor
  tests/           engine tests, without any face
faces/classic-sand/
  source/          App.mc, FaceComposition.mc, renderers/, generated/
  source-editor/   Garmin's watch face editor (not in the current builds)
  resources*/      settings, strings, shapes; dials and fonts per screen size
  assets/          theme JSON, fonts, icons: the input of the generators
  tests/ previews/ store/
  manifest.xml monkey.jungle face.env
faces/flux/        no themes, pictures from SVG files: its own tools/generate.js and tools/preview.js, which build.sh prefers over the shared ones
tools/             generators and the Node runtime; FACE selects the face
```

## Who knows whom

```
App ──> FaceComposition ──> engine (BaseComposition, widgets, renderers)
system ──> BaseWatchFace ──> BaseComposition ──> WidgetManager ──> Widget ──> provider, renderer, bounds, action
system ──> FaceDelegate ──> BaseComposition.onLongPress() ──> WidgetManager
settings previews ──> BaseComposition.drawPreview()
```

`BaseWatchFace` only passes system callbacks on. The drawing is in `BaseComposition`, because the settings previews draw with the same object while no watch face view is on the screen. That is why a face has a `FaceComposition.mc` but no `Face.mc`.

`BaseComposition` is the template method. A face overrides `compose()` and the stages it needs:

| Stage | Method |
|---|---|
| Background | `drawBackground()` |
| Dial and hour markers | `drawDial()` |
| Widgets | done by the engine from `_widgets` |
| Hour and minute hands | `drawHands()` |
| Seconds hand | done by the engine from `_seconds`, also for partial updates |
| Center cap | `drawCap()` |
| Always-On Display | `drawAlwaysOn()`; return false if there is none |

**When data is read.** Widgets update when the minute changes, when the face is shown and when the watch wakes; drawing every second uses the stored values.

**When settings change**, `compose()` gets the new and the old options. Rebuild only the parts whose settings differ, and drop them before building new ones.

### What the engine expects from a face

Monkey C has no interfaces, so these names are a contract the compiler checks:

- `module Settings` with `THEME`, `RESTORE_DEFAULTS`, `COUNT`, `KEYS`, `DEFAULTS`, `VALUES`, `ALWAYS_ON`, `EDITOR`, `title()`, `labels()`. `tools/generate-themes.js` writes it. The keys are stored on users' watches: never rename them.
- `Rez.Strings.SettingsTitle`
- only with `analog/`: `module Shapes`, written by `tools/generate-hands.js`

## Create a watch face

1. Create `faces/<name>/` with `manifest.xml` (new id from `uuidgen`, its own entry class), `face.env` (`NAME`, `TITLE`, a new `BETA_ID`) and `resources/` (launcher icon, `AppName`, `SettingsTitle`, properties, settings).
2. In `monkey.jungle`, list in `engine` only the folders or files the face uses. Unlisted code does not take memory on the watch. `widgets/bounds/Bounds.mc` is always needed.
3. Write the app and the composition:

   ```
   class MyApp extends BaseApp {
       function initialize() {
           BaseApp.initialize(new MyComposition());
       }
   }

   class MyComposition extends BaseComposition {
       function initialize() {
           BaseComposition.initialize();
       }

       protected function compose(profile as DeviceProfile, config as FaceConfig, old as FaceConfig?) as Void {
           var r = profile.radius;
           _widgets = new WidgetManager([
               new StepsWidget(new RingRenderer(), new CircleBounds(profile.cx + 0.37 * r, profile.cy, 0.24 * r)),
               new BatteryWidget(new RingRenderer(), new CircleBounds(profile.cx, profile.cy + 0.42 * r, 0.24 * r))
           ] as Array<Widget>);
           invalidate();
       }
   }
   ```

4. `FACE=<name> ./build.sh compile`

Positions are fractions of `profile.radius`, never pixels. The generators in `tools/` read theme JSON in the format of `faces/classic-sand/assets/base.json` and paint that kind of dial. A face with another look brings its own `tools/generate.js`, as FLUX does; `settingsFiles()` in `tools/generate-themes.js` writes its `Settings` module, strings and phone settings from one list.

## Create a widget

Where the user chooses the widget of a place, as in FLUX, the composition builds the list from the settings: `createWidgets()` skips a place that is off, and `createWidget()` has a case for each kind.

A provider, and a class that joins it with its action:

```
class HeartRateProvider extends DataProvider {
    function initialize() {
        DataProvider.initialize();
    }

    function getValue() as Object? {
        return Activity.getActivityInfo().currentHeartRate; // null when there is none
    }
}

class HeartRateWidget extends Widget {
    function initialize(renderer as WidgetRenderer, bounds as Bounds) {
        Widget.initialize(new HeartRateProvider(), renderer, bounds, new HeartRateAction());
    }
}
```

Put it in `engine/source/widgets/<name>/` if more than one face will use it, otherwise in the face. Add it to the composition's list; nothing else changes. Data other than battery, steps, date and status may need a permission in the manifest.

## Replace a renderer

Extend `WidgetRenderer`, override `draw(dc, bounds, value)` and pass it to the widget. The renderer has the whole `Dc`. It must accept a null value, must not read sensors, and should keep formatted text until the value changes, as `StepsDefaultRenderer` does.

Renderers can contain others: `UnderlinedRenderer` adds a line to any renderer, `StatusRenderer` puts `BatteryDefaultRenderer` into a row.

The size in `Bounds` is the touch area. It may be larger than what is drawn.

## Create an action

To open one of the watch's screens, extend `ComplicationAction` and return its type from `complicationType()`. The base class handles watches without the API (before 4.2.0) and without that screen. Do not use `Complications` constants in `initialize()`: old watches do not have the module. The manifest needs `ComplicationSubscriber`.

For anything else, extend `WidgetAction` and return true from `execute()` when something happened. Pass `null` for a widget that ignores touches. When widgets overlap, the topmost gets the touch; if its action returns false, the one below is asked.

## AMOLED and MIP

- **Pictures** are chosen by screen size in `monkey.jungle` (`resources-416`, `resources-240`, ...).
- **Code** for one kind of screen has the annotation `(:amoled)` or `(:mip)`, and `excludeAnnotations` in `monkey.jungle` leaves out the other kind. Both versions must have the same methods, see `AodRenderer`. A new MIP size needs its own `round-<w>x<h>.excludeAnnotations` line.
- **At run time** `DeviceProfile` has `burnInProtection` (AMOLED), `partialUpdates` (MIP) and `Paint.alphaSupported`.

Providers and widgets are the same on both.

## Build

```bash
./build.sh compile                      # classic-sand for epix2
DEVICE=fenix6spro ./build.sh compile
FACE=<name> ./build.sh package          # production .iq
FACE=<name> ./build.sh beta             # beta .iq, with BETA_ID from face.env
npm test                                # engine and all faces
```

All faces are signed with the same `developer_key.der`. The scripts use that key; the VS Code extension uses the one in its own setting `monkeyC.developerKeyPath`, so make store packages with `build.sh`.

In VS Code open `ClassicSand.code-workspace`, not the repository folder: Garmin's extension looks for `manifest.xml` in the root of an opened folder, so every face is a folder of its own there. A new face needs a line in that file and a `.vscode/launch.json`.

## Memory

Every class costs about 130 bytes of code and data, and each object more, so the widget structure is not free. Measured in the Garmin simulator (SDK 9.3.1, release build with a small measuring addition, status row and steps on):

| | Before the engine was split | After | Limit |
|---|---|---|---|
| epix2, used | 47.6 KB | 53.3 KB | 126.8 KB |
| fenix6spro, used | 82.9 KB | 86.7 KB | 94.0 KB |
| Time to draw, both | no measurable difference | | |

(1 KB = 1000 bytes here.) The fēnix 6S, 6S Pro and vívoactive 3 Music, with 96 KB, are the tightest. In the settings previews about 2.6 KB stay free on fenix6spro. Before adding to Classic Sand, check that device: open the settings in the simulator with the status row on, and go through the themes and hand styles.

## Not verified

- A real watch.
- Garmin's simulator for any device other than epix2 and fenix6spro after the split.
- Garmin's watch face editor: `source-editor` compiles for `fenix847mm` and its logic is tested in Node, but it was never opened in the editor.
