import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;

//! Builds the renderers from the settings and theme, and decides what to draw and when.
//! Contains nothing specific to one watch face.
//!
//! Each renderer is one layer and depends only on the settings listed for it in show(). A new
//! configuration rebuilds the layers whose settings changed; the others keep their bitmaps, fonts
//! and polygons.
class WatchFaceEngine {
    private var _config as FaceConfig? = null;
    private var _profile as DeviceProfile? = null;
    private var _theme as Theme? = null;
    private var _dial as DialRenderer? = null;
    private var _cap as CapRenderer? = null;
    private var _hour as HandRenderer? = null;
    private var _minute as HandRenderer? = null;
    private var _seconds as SecondsRenderer? = null;
    //! Null while the dial shows its logo.
    private var _status as StatusRenderer? = null;
    private var _complications as ComplicationRenderer? = null;
    private var _aod as AodRenderer? = null;
    private var _asleep as Boolean = false;
    private var _partialAllowed as Boolean = true;

    //! MIP only: everything except the seconds hand, so partial updates can erase it cheaply.
    private var _scene as Graphics.BufferedBitmap? = null;

    function initialize() {
    }

    function layout(dc as Graphics.Dc) as Void {
        _profile = new DeviceProfile(dc);
        _config = null;
    }

    //! Draw with these options from now on. Rebuilds only the layers they affect.
    function show(config as FaceConfig) as Void {
        var profile = _profile;
        var old = _config;
        if (profile == null || config == old) {
            return;
        }
        _config = config;

        // Dial background, hour markers and numerals: one picture, so their shadows match the dial
        var dial = config.differs(old, [Settings.THEME, Settings.MARKER_STYLE, Settings.LUME_COLOR] as Array<Number>);
        var cap = config.differs(old, [Settings.THEME] as Array<Number>);
        var status = config.differs(old, [Settings.THEME, Settings.UPPER_DISPLAY, Settings.DATA_COLOR] as Array<Number>);
        var complications = config.differs(old, [Settings.THEME, Settings.COMPLICATION, Settings.DATA_COLOR] as Array<Number>);
        var hands = config.differs(old, [Settings.THEME, Settings.HAND_STYLE, Settings.LUME_COLOR] as Array<Number>);
        var seconds = config.differs(old, [Settings.THEME, Settings.SHOW_SECONDS, Settings.SECONDS_COLOR] as Array<Number>);
        var aod = profile.burnInProtection && config.differs(old,
                [Settings.THEME, Settings.HAND_STYLE, Settings.AOD_COLOR, Settings.AOD_BRIGHTNESS] as Array<Number>);

        // Drop every layer that changes before building the first one: small watches have no memory
        // for old and new layers together.
        if (dial) { _dial = null; }
        if (cap) { _cap = null; }
        if (status) { _status = null; }
        if (complications) { _complications = null; }
        if (hands) { _hour = null; _minute = null; }
        if (seconds) { _seconds = null; }
        if (aod) { _aod = null; }

        var theme = _theme;
        if (theme == null || config.differs(old, [Settings.THEME, Settings.HAND_STYLE] as Array<Number>)) {
            theme = null;
            _theme = null;
            theme = Themes.load(config.number(Settings.THEME), config.number(Settings.HAND_STYLE), profile.partialUpdates);
            _theme = theme;
        }
        var lume = profile.ink(config.colorOr(Settings.LUME_COLOR, theme.lume));
        var dataColor = config.colorOr(Settings.DATA_COLOR, theme.infoText);
        var showSeconds = config.flag(Settings.SHOW_SECONDS);

        if (dial) {
            var markerLume = (config.number(Settings.LUME_COLOR) == config.THEME_COLOR) ? null : lume;
            _dial = new DialRenderer(profile, theme, config.number(Settings.MARKER_STYLE), markerLume);
        }
        if (cap) {
            _cap = new CapRenderer(profile, theme);
        }
        if (status && config.number(Settings.UPPER_DISPLAY) == StatusRenderer.STATUS) {
            _status = new StatusRenderer(profile, theme, dataColor);
        }
        if (complications) {
            _complications = new ComplicationRenderer(profile, theme, config.number(Settings.COMPLICATION), dataColor);
        }
        if (hands) {
            _hour = new HandRenderer(profile, theme, theme.hourShape, theme.hourHeight, lume);
            _minute = new HandRenderer(profile, theme, theme.minuteShape, theme.minuteHeight, lume);
        }
        if (seconds && showSeconds) {
            _seconds = new SecondsRenderer(profile, theme, profile.ink(config.colorOr(Settings.SECONDS_COLOR, theme.seconds)));
        }
        if (aod) {
            _aod = new AodRenderer(profile, theme, config.colorOr(Settings.AOD_COLOR, theme.aodForeground), config.number(Settings.AOD_BRIGHTNESS));
        }

        if (!showSeconds || !_partialAllowed) {
            _scene = null;
        } else if (profile.partialUpdates && _scene == null) {
            _scene = profile.createBuffer();
        }
    }

    function setAsleep(asleep as Boolean) as Void {
        _asleep = asleep;
        if (!asleep) {
            invalidate();
        }
    }

    //! Animations and timers crash a watch face in low-power mode.
    function asleep() as Boolean {
        return _asleep;
    }

    //! Draw another configuration without storing it. The face itself calls show() before every draw,
    //! so it returns to the saved options by itself.
    //! @param clock The time to show. A preview keeps one time, so its hands stand still.
    function drawPreview(dc as Graphics.Dc, config as FaceConfig, alwaysOn as Boolean, clock as System.ClockTime) as Void {
        prepare(dc);
        show(config);
        var asleep = _asleep;
        _asleep = alwaysOn;
        drawAt(dc, clock);
        _asleep = asleep;
    }

    //! The watch's abilities. The settings can open before the face was ever drawn.
    function prepare(dc as Graphics.Dc) as DeviceProfile {
        var profile = _profile;
        if (profile == null) {
            layout(dc);
            profile = _profile as DeviceProfile;
        }
        return profile;
    }

    //! The lower display: left, top, width, height. Null before the first draw.
    function infoBounds() as Array<Number>? {
        var complications = _complications;
        return (complications == null) ? null : complications.infoBounds();
    }

    //! What a touch at this point should open, one of Shortcuts, or null.
    function shortcutAt(point as Array<Number>) as Number? {
        var status = _status;
        if (status != null && status.covers(point)) {
            return Shortcuts.BATTERY;
        }
        var complications = _complications;
        return (complications == null) ? null : complications.shortcutAt(point);
    }

    function drawInfo(dc as Graphics.Dc) as Void {
        var complications = _complications;
        if (complications != null) {
            complications.drawInfo(dc, System.getClockTime().min);
        }
    }

    //! Refresh the date and the system values on the next draw.
    function invalidate() as Void {
        var complications = _complications;
        if (complications != null) {
            complications.invalidate();
        }
        var status = _status;
        if (status != null) {
            status.invalidate();
        }
    }

    function disablePartialUpdates() as Void {
        _partialAllowed = false;
        _scene = null;
    }

    function draw(dc as Graphics.Dc) as Void {
        drawAt(dc, System.getClockTime());
    }

    private function drawAt(dc as Graphics.Dc, clock as System.ClockTime) as Void {
        var profile = _profile;
        if (profile == null) {
            return;
        }
        if (dc has :clearClip) {
            dc.clearClip();
        }
        profile.smooth(dc);
        var aod = _aod;
        if (_asleep && aod != null) {
            aod.draw(dc, clock.hour, clock.min);
            return;
        }

        var scene = _scene;
        if (scene != null) {
            var sceneDc = scene.getDc();
            profile.smooth(sceneDc);
            drawScene(sceneDc, clock);
            dc.drawBitmap(0, 0, scene);
        } else {
            drawScene(dc, clock);
        }
        // Without partial updates a sleeping watch redraws once a minute, so hide the seconds hand.
        if (!_asleep || (scene != null && _partialAllowed)) {
            drawSeconds(dc, clock.sec);
        }
        drawCap(dc);
    }

    //! MIP only: move the seconds hand by restoring and redrawing the area it touches.
    function drawPartial(dc as Graphics.Dc) as Void {
        var scene = _scene;
        var seconds = _seconds;
        var profile = _profile;
        if (scene == null || seconds == null || profile == null || !_partialAllowed) {
            return;
        }
        profile.smooth(dc);
        var bounds = seconds.bounds;
        dc.setClip(bounds[0], bounds[1], bounds[2] - bounds[0], bounds[3] - bounds[1]);
        dc.drawBitmap(0, 0, scene);
        drawCap(dc);

        var second = System.getClockTime().sec;
        seconds.measureAt(Geometry.secondAngle(second));
        dc.setClip(bounds[0], bounds[1], bounds[2] - bounds[0], bounds[3] - bounds[1]);
        dc.drawBitmap(0, 0, scene); // Where the areas overlap, stop the cap's soft shadow doubling up
        drawSeconds(dc, second);
        drawCap(dc);
    }

    //! Static dial, complications, then the hour and minute hands, each above its own shadow.
    private function drawScene(dc as Graphics.Dc, clock as System.ClockTime) as Void {
        var dial = _dial;
        var complications = _complications;
        var hour = _hour;
        var minute = _minute;
        if (dial == null || complications == null || hour == null || minute == null) {
            return;
        }
        var hourAngle = Geometry.hourAngle(clock.hour, clock.min);
        // Keep the hand and shadow fixed between minute ticks, including sleep transitions.
        var minuteAngle = Geometry.minuteAngle(clock.min, 0);
        dial.draw(dc);
        var status = _status;
        if (status != null) {
            status.draw(dc, clock.min);
        }
        complications.draw(dc, clock.min);
        hour.drawShadow(dc, hourAngle);
        hour.draw(dc, hourAngle);
        minute.drawShadow(dc, minuteAngle);
        minute.draw(dc, minuteAngle);
    }

    private function drawSeconds(dc as Graphics.Dc, second as Number) as Void {
        var seconds = _seconds;
        if (seconds != null) {
            seconds.draw(dc, Geometry.secondAngle(second));
        }
    }

    private function drawCap(dc as Graphics.Dc) as Void {
        var cap = _cap;
        if (cap != null) {
            cap.draw(dc);
        }
    }
}
