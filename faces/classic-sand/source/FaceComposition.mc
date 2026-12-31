import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

//! Values of the UpperDisplay setting.
module UpperDisplay {
    const LOGO = 0;
    const STATUS = 1;
}

//! Values of the Complication setting.
module LowerDisplay {
    const BATTERY = 0;
    const STEPS = 1;
    const HIDDEN = 2;
}

//! What Classic Sand is made of. Each part depends only on the settings listed for it in compose().
class ClassicSandComposition extends BaseComposition {
    private var _theme as Theme? = null;
    // Shared by the widgets, so there is only one copy in memory
    private var _icons as Graphics.FontType? = null;
    private var _infoFont as Graphics.FontType? = null;
    private var _dateFont as Graphics.FontType? = null;

    private var _dial as DialRenderer? = null;
    private var _cap as CapRenderer? = null;
    private var _hour as HandRenderer? = null;
    private var _minuteHand as HandRenderer? = null;
    private var _aod as AodRenderer? = null;

    // The lower display on its own, for Garmin's watch face editor
    private var _info as Widget? = null;

    function initialize() {
        BaseComposition.initialize();
    }

    protected function compose(profile as DeviceProfile, config as FaceConfig, old as FaceConfig?) as Void {
        // Dial background, hour markers and numerals: one picture, so their shadows match the dial
        var dial = config.differs(old, [Settings.THEME, Settings.MARKER_STYLE, Settings.LUME_COLOR] as Array<Number>);
        var cap = config.differs(old, [Settings.THEME] as Array<Number>);
        var widgets = config.differs(old,
                [Settings.THEME, Settings.UPPER_DISPLAY, Settings.COMPLICATION, Settings.DATA_COLOR] as Array<Number>);
        var hands = config.differs(old, [Settings.THEME, Settings.HAND_STYLE, Settings.LUME_COLOR] as Array<Number>);
        var seconds = config.differs(old, [Settings.THEME, Settings.SHOW_SECONDS, Settings.SECONDS_COLOR] as Array<Number>);
        var aod = profile.burnInProtection && config.differs(old,
                [Settings.THEME, Settings.HAND_STYLE, Settings.AOD_COLOR, Settings.AOD_BRIGHTNESS] as Array<Number>);

        if (dial) { _dial = null; }
        if (cap) { _cap = null; }
        if (widgets) { _widgets = null; _info = null; }
        if (hands) { _hour = null; _minuteHand = null; }
        if (seconds) { _seconds = null; }
        if (aod) { _aod = null; }

        var theme = _theme;
        if (theme == null || config.differs(old, [Settings.THEME, Settings.HAND_STYLE] as Array<Number>)) {
            theme = null;
            _theme = null;
            theme = Themes.load(config.number(Settings.THEME), config.number(Settings.HAND_STYLE), profile.partialUpdates);
            _theme = theme;
        }
        var lume = ink(profile, config.colorOr(Settings.LUME_COLOR, theme.lume));

        if (dial) {
            var markerLume = (config.number(Settings.LUME_COLOR) == config.THEME_COLOR) ? null : lume;
            _dial = new DialRenderer(profile, theme, config.number(Settings.MARKER_STYLE), markerLume);
        }
        if (cap) {
            _cap = new CapRenderer(profile, theme);
        }
        if (widgets) {
            _widgets = createWidgets(profile, theme, config);
            invalidate();
        }
        if (hands) {
            _hour = new HandRenderer(profile, theme, theme.hourShape, theme.hourHeight, lume);
            _minuteHand = new HandRenderer(profile, theme, theme.minuteShape, theme.minuteHeight, lume);
        }
        if (seconds && config.flag(Settings.SHOW_SECONDS)) {
            _seconds = new SecondsRenderer(profile, theme, ink(profile, config.colorOr(Settings.SECONDS_COLOR, theme.seconds)));
        }
        if (aod) {
            var color = config.colorOr(Settings.AOD_COLOR, theme.aodForeground);
            _aod = new AodRenderer(profile, theme, color, color, config.number(Settings.AOD_BRIGHTNESS));
        }
    }

    //! The widgets, bottom first. To add one, add it here.
    private function createWidgets(profile as DeviceProfile, theme as Theme, config as FaceConfig) as WidgetManager {
        loadFonts();
        var icons = _icons as Graphics.FontType;
        var digits = _infoFont as Graphics.FontType;
        var cx = profile.cx;
        var cy = profile.cy;
        var r = profile.radius;
        var gap = (theme.iconGap * r + 0.5).toNumber();
        var color = ink(profile, config.colorOr(Settings.DATA_COLOR, theme.infoText));
        var lineColor = ink(profile, theme.infoLine);
        var widgets = [] as Array<Widget>;

        if (config.number(Settings.UPPER_DISPLAY) == UpperDisplay.STATUS) {
            widgets.add(new StatusWidget(
                new StatusRenderer(profile, theme, icons, digits, gap, color, lineColor),
                new RectBounds(cx, cy + theme.statusY * r, 0.80 * r, 0.32 * r)));
        }
        if (theme.showDate) {
            widgets.add(new DateWidget(
                new DateDefaultRenderer(_dateFont as Graphics.FontType, ink(profile, theme.dateText)),
                new RectBounds(cx + theme.dateX * r, cy, 0.50 * r, 0.44 * r)));
        }

        var mode = config.number(Settings.COMPLICATION);
        if (mode != LowerDisplay.HIDDEN) {
            var steps = mode == LowerDisplay.STEPS;
            var renderer = new UnderlinedRenderer(
                steps ? new StepsDefaultRenderer(icons, digits, gap, color) : new BatteryDefaultRenderer(icons, digits, gap, color),
                lineColor, (theme.infoLineWidth * r + 0.5).toNumber(), theme.infoLineGap * r);
            var place = new RectBounds(cx, cy + theme.infoY * r, 0.70 * r, 0.32 * r);
            var info = steps ? new StepsWidget(renderer, place) : new BatteryWidget(renderer, place);
            widgets.add(info);
            _info = info;
        }
        return new WidgetManager(widgets);
    }

    private function loadFonts() as Void {
        if (_icons == null) {
            _icons = WatchUi.loadResource(Rez.Fonts.IconFont) as Graphics.FontType;
            _infoFont = WatchUi.loadResource(Rez.Fonts.InfoFont) as Graphics.FontType;
            _dateFont = WatchUi.loadResource(Rez.Fonts.DateFont) as Graphics.FontType;
        }
    }

    //! The color to draw with. On 64-color screens soft tones get a clearer one, and a very dark tint,
    //! which would turn maroon or navy, becomes black, like on the dial.
    function ink(profile as DeviceProfile, color as Number) as Number {
        if (!profile.partialUpdates) {
            return color;
        }
        return ((color & 0xC0C0C0) == 0) ? 0x000000 : Themes.mipColor(color);
    }

    protected function drawDial(dc as Graphics.Dc) as Void {
        var dial = _dial;
        if (dial != null) {
            dial.draw(dc);
        }
    }

    //! Each hand above its own shadow.
    protected function drawHands(dc as Graphics.Dc, clock as System.ClockTime) as Void {
        var hour = _hour;
        var minute = _minuteHand;
        if (hour == null || minute == null) {
            return;
        }
        var hourAngle = Geometry.hourAngle(clock.hour, clock.min);
        // Keep the hand and shadow fixed between minute ticks, including sleep transitions.
        var minuteAngle = Geometry.minuteAngle(clock.min, 0);
        hour.drawShadow(dc, hourAngle);
        hour.draw(dc, hourAngle);
        minute.drawShadow(dc, minuteAngle);
        minute.draw(dc, minuteAngle);
    }

    protected function drawCap(dc as Graphics.Dc) as Void {
        var cap = _cap;
        if (cap != null) {
            cap.draw(dc);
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

    // ---- For source-editor ----

    //! The lower display: left, top, width, height. Null before the first draw.
    function infoBounds() as Array<Number>? {
        var profile = _profile;
        var theme = _theme;
        if (profile == null || theme == null) {
            return null;
        }
        var reach = (0.30 * profile.radius).toNumber(); // half the width of the steps icon and five digits
        var middle = profile.cy + theme.infoY * profile.radius;
        var gap = theme.infoLineGap * profile.radius;
        var top = (middle - gap).toNumber() - 1;
        return [profile.cx.toNumber() - reach, top, 2 * reach, (middle + gap).toNumber() + 1 - top] as Array<Number>;
    }

    function drawInfo(dc as Graphics.Dc) as Void {
        var info = _info;
        if (info != null) {
            updateWidgets(System.getClockTime().min);
            info.draw(dc);
        }
    }
}
