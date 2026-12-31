import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

//! What FLUX is made of. The dial picture holds only what never changes color.
class FluxComposition extends BaseComposition {
    // What a place can show: the stored values of the widget settings, see WIDGETS in tools/generate.js
    private const OFF = 0;
    private const CALORIES = 1;
    private const HEART_RATE = 3;
    private const BATTERY = 4;
    private const FLOORS = 5;
    private const ACTIVE_MINUTES = 6;
    //! Glyphs of the icon font, by the same values.
    private const ICONS = ["", "c", "s", "h", "b", "f", "m"] as Array<String>;

    // Garmin has no calorie goal. This counts all calories of the day, also those burned at rest.
    private const CALORIE_GOAL = 2500;
    private const HEART_LOW = 40;
    private const HEART_HIGH = 190;
    // Percent of the full brightness
    private const TRACK = 42;
    private const TRACK_MIP = 35;
    private const ALWAYS_ON = 75;

    private var _dial as Graphics.BitmapType? = null;
    private var _numerals as NumeralRenderer? = null;
    private var _fonts as GaugeFonts? = null;
    //! The widgets that are read at every draw.
    private var _live as Array<Widget> = [] as Array<Widget>;
    private var _artwork as Artwork? = null;
    private var _aod as AodRenderer? = null;
    private var _textColor as Number = 0;
    private var _handsColor as Number = 0;

    function initialize() {
        BaseComposition.initialize();
    }

    protected function compose(profile as DeviceProfile, config as FaceConfig, old as FaceConfig?) as Void {
        _textColor = ink(profile, config.number(Settings.TEXT_COLOR));
        _handsColor = ink(profile, config.number(Settings.HANDS_COLOR));
        if (old == null) {
            _dial = WatchUi.loadResource(Rez.Drawables.Dial) as Graphics.BitmapType;
            _numerals = new NumeralRenderer(profile);
            _fonts = new GaugeFonts();
            _artwork = new Artwork();
        }
        if (config.differs(old, [Settings.TEXT_COLOR, Settings.PROGRESS_COLOR,
                Settings.LEFT_WIDGET, Settings.RIGHT_WIDGET, Settings.BOTTOM_WIDGET] as Array<Number>)) {
            _widgets = null;
            _live = [] as Array<Widget>;
            _widgets = createWidgets(profile, config);
            invalidate();
        }
        if (profile.burnInProtection && config.differs(old, [Settings.TEXT_COLOR, Settings.HANDS_COLOR] as Array<Number>)) {
            _aod = new AodRenderer(profile, alwaysOnTheme(), _textColor, _handsColor, ALWAYS_ON);
        }
    }

    //! The widgets of the three places. A place set to OFF has none, so nothing is drawn or touched there.
    private function createWidgets(profile as DeviceProfile, config as FaceConfig) as WidgetManager {
        var cx = profile.cx;
        var cy = profile.cy;
        var r = profile.radius;
        var size = Layout.GAUGE_R * r;
        var places = [
            [Settings.LEFT_WIDGET, new CircleBounds(cx - Layout.GAUGE_X * r, cy + Layout.GAUGE_Y * r, size)],
            [Settings.RIGHT_WIDGET, new CircleBounds(cx + Layout.GAUGE_X * r, cy + Layout.GAUGE_Y * r, size)],
            [Settings.BOTTOM_WIDGET, new CircleBounds(cx, cy + Layout.HEART_Y * r, size)]
        ] as Array< [Number, CircleBounds] >;
        var progress = config.number(Settings.PROGRESS_COLOR);
        var color = ink(profile, progress);
        var track = ink(profile, Paint.dim(progress, profile.partialUpdates ? TRACK_MIP : TRACK));

        var widgets = [] as Array<Widget>;
        for (var i = 0; i < places.size(); i++) {
            var kind = config.number(places[i][0]);
            if (kind != OFF) {
                var renderer = new GaugeRenderer(r, _fonts as GaugeFonts, _artwork as Artwork, ICONS[kind], _textColor, color, track);
                var widget = createWidget(kind, renderer, places[i][1]);
                widgets.add(widget);
                if (kind == HEART_RATE) {
                    _live.add(widget);
                }
            }
        }
        return new WidgetManager(widgets);
    }

    //! To add a widget: a number and an icon above, a case here, and its name in tools/generate.js.
    private function createWidget(kind as Number, renderer as WidgetRenderer, bounds as Bounds) as Widget {
        switch (kind) {
            case CALORIES:
                return new Widget(new CaloriesGauge(CALORIE_GOAL), renderer, bounds, new CaloriesAction());
            case HEART_RATE:
                return new Widget(new HeartRateGauge(HEART_LOW, HEART_HIGH), renderer, bounds, new HeartRateAction());
            case BATTERY:
                return new Widget(new BatteryGauge(), renderer, bounds, new BatteryAction());
            case FLOORS:
                return new Widget(new FloorsGauge(), renderer, bounds, new FloorsAction());
            case ACTIVE_MINUTES:
                return new Widget(new ActiveMinutesGauge(), renderer, bounds, new ActiveMinutesAction());
        }
        return new Widget(new StepsGauge(), renderer, bounds, new StepsAction());
    }

    //! The heart rate changes faster than the rest, so it is read at every draw: each second while awake.
    protected function updateWidgets(minute as Number) as Void {
        BaseComposition.updateWidgets(minute);
        for (var i = 0; i < _live.size(); i++) {
            _live[i].update();
        }
    }

    //! On 64-color screens every channel is 0, 85, 170 or 255. Rounding here keeps the choice from the system.
    private function ink(profile as DeviceProfile, color as Number) as Number {
        if (!profile.partialUpdates) {
            return color;
        }
        var r = (((color >> 16) & 0xFF) + 42) / 85 * 85;
        var g = (((color >> 8) & 0xFF) + 42) / 85 * 85;
        var b = ((color & 0xFF) + 42) / 85 * 85;
        return (r << 16) | (g << 8) | b;
    }

    private function alwaysOnTheme() as Theme {
        var theme = new Theme();
        theme.aodInner = 0.80;
        theme.aodTwelveInner = 0.75;
        theme.aodOuter = 0.89;
        theme.aodWidth = 0.0195;
        theme.aodShift = 0.0135;
        theme.aodHourShape = Shapes.AOD_HOUR;
        theme.aodMinuteShape = Shapes.AOD_MINUTE;
        return theme;
    }

    protected function drawBackground(dc as Graphics.Dc) as Void {
        var dial = _dial;
        if (dial != null) {
            dc.drawBitmap(0, 0, dial);
        }
    }

    protected function drawDial(dc as Graphics.Dc) as Void {
        var numerals = _numerals;
        if (numerals != null) {
            numerals.draw(dc, _textColor);
        }
    }

    protected function drawHands(dc as Graphics.Dc, clock as System.ClockTime) as Void {
        var profile = _profile;
        var artwork = _artwork;
        if (profile != null && artwork != null) {
            var cx = profile.cx.toNumber();
            var cy = profile.cy.toNumber();
            artwork.hour.drawTurned(dc, cx, cy, Geometry.hourAngle(clock.hour, clock.min), _handsColor);
            artwork.minute.drawTurned(dc, cx, cy, Geometry.minuteAngle(clock.min, 0), _handsColor);
        }
    }

    //! A small ring in the color of the hands.
    protected function drawCap(dc as Graphics.Dc) as Void {
        var profile = _profile;
        var artwork = _artwork;
        if (profile != null && artwork != null) {
            artwork.cap.draw(dc, profile.cx.toNumber(), profile.cy.toNumber(), _handsColor);
        }
    }

    protected function drawAlwaysOn(dc as Graphics.Dc, clock as System.ClockTime) as Boolean {
        var aod = _aod;
        if (aod == null) {
            return false;
        }
        aod.draw(dc, clock.hour, clock.min);
        return true;
    }
}
