import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;

//! Builds the renderers from the settings and theme, and decides what to draw and when.
//! Contains nothing specific to one watch face.
class WatchFaceEngine {
    private var _config as FaceConfig? = null;
    private var _profile as DeviceProfile? = null;
    private var _dial as DialRenderer? = null;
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

    //! Draw with these options from now on. Rebuilds the renderers only if they changed.
    function show(config as FaceConfig) as Void {
        var profile = _profile;
        if (profile == null || config == _config) {
            return;
        }
        _config = config;
        // Drop the old renderers first so two sets are never in memory together.
        _dial = null;
        _hour = null;
        _minute = null;
        _seconds = null;
        _complications = null;
        _status = null;
        _aod = null;

        var theme = Themes.load(config.number(Settings.THEME), config.number(Settings.HAND_STYLE));
        var lume = config.colorOr(Settings.LUME_COLOR, theme.lume);
        var markerLume = (config.number(Settings.LUME_COLOR) == config.THEME_COLOR) ? null : lume;
        var showSeconds = config.flag(Settings.SHOW_SECONDS);

        _dial = new DialRenderer(profile, theme, config.number(Settings.MARKER_STYLE), markerLume);
        var dataColor = config.colorOr(Settings.DATA_COLOR, theme.infoText);
        if (config.number(Settings.UPPER_DISPLAY) == StatusRenderer.STATUS) {
            _status = new StatusRenderer(profile, theme, dataColor);
        }
        _complications = new ComplicationRenderer(profile, theme, config.number(Settings.COMPLICATION), dataColor);
        _hour = new HandRenderer(profile, theme, theme.hourShape, theme.hourHeight, lume);
        _minute = new HandRenderer(profile, theme, theme.minuteShape, theme.minuteHeight, lume);
        if (showSeconds) {
            _seconds = new SecondsRenderer(profile, theme, config.colorOr(Settings.SECONDS_COLOR, theme.seconds));
        }
        if (!showSeconds || !_partialAllowed) {
            _scene = null;
        }
        if (profile.burnInProtection) {
            _aod = new AodRenderer(profile, theme, config.colorOr(Settings.AOD_COLOR, theme.aodForeground), config.number(Settings.AOD_BRIGHTNESS));
        } else if (profile.partialUpdates && _partialAllowed && showSeconds && _scene == null) {
            _scene = createScene(profile);
        }
    }

    function setAsleep(asleep as Boolean) as Void {
        _asleep = asleep;
        if (!asleep) {
            invalidate();
        }
    }

    //! Draw another configuration without storing it. The face itself calls show() before every draw,
    //! so it returns to the saved options by itself.
    function drawPreview(dc as Graphics.Dc, config as FaceConfig, alwaysOn as Boolean) as Void {
        if (_profile == null) {
            layout(dc); // the settings can open before the face was ever drawn
        }
        show(config);
        var asleep = _asleep;
        _asleep = alwaysOn;
        draw(dc);
        _asleep = asleep;
    }

    //! The lower display: left, top, width, height. Null before the first draw.
    function infoBounds() as Array<Number>? {
        var complications = _complications;
        return (complications == null) ? null : complications.infoBounds();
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
        var profile = _profile;
        if (profile == null) {
            return;
        }
        if (dc has :clearClip) {
            dc.clearClip();
        }
        profile.smooth(dc);
        var clock = System.getClockTime();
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
        var dial = _dial;
        if (dial != null) {
            dial.drawCap(dc);
        }
    }

    //! Keeping the BufferedBitmap itself, not its reference, stops the system from purging it.
    private function createScene(profile as DeviceProfile) as Graphics.BufferedBitmap? {
        var options = { :width => profile.width, :height => profile.height };
        if (Graphics has :createBufferedBitmap) {
            return Graphics.createBufferedBitmap(options).get() as Graphics.BufferedBitmap?;
        }
        if (Graphics has :BufferedBitmap) {
            return new Graphics.BufferedBitmap(options);
        }
        return null;
    }
}
