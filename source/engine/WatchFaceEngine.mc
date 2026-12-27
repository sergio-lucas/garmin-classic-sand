import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;

//! Builds the renderers from the settings and theme, and decides what to draw and when.
//! Contains nothing specific to one watch face.
class WatchFaceEngine {
    private var _settings as SettingsManager;
    private var _profile as DeviceProfile? = null;
    private var _dial as DialRenderer? = null;
    private var _hour as HandRenderer? = null;
    private var _minute as HandRenderer? = null;
    private var _seconds as SecondsRenderer? = null;
    private var _complications as ComplicationRenderer? = null;
    private var _aod as AodRenderer? = null;
    private var _asleep as Boolean = false;
    private var _partialAllowed as Boolean = true;

    //! MIP only: everything except the seconds hand, so partial updates can erase it cheaply.
    private var _scene as Graphics.BufferedBitmap? = null;

    function initialize() {
        _settings = new SettingsManager();
    }

    function layout(dc as Graphics.Dc) as Void {
        _profile = new DeviceProfile(dc);
        reload();
    }

    //! Rebuild every renderer. Runs at startup and after a settings change, never while drawing.
    function reload() as Void {
        var profile = _profile;
        if (profile == null) {
            return; // Settings arrived before the first layout; layout() will load them.
        }
        // Drop the old renderers first so two sets are never in memory together.
        _dial = null;
        _hour = null;
        _minute = null;
        _seconds = null;
        _complications = null;
        _aod = null;

        _settings.load();
        var theme = Themes.load(_settings.theme, _settings.handStyle);
        var lume = _settings.colorOr(_settings.lumeColor, theme.lume);
        var markerLume = (_settings.lumeColor == _settings.THEME_COLOR) ? null : lume;

        _dial = new DialRenderer(profile, theme, _settings.markerStyle, markerLume);
        _complications = new ComplicationRenderer(profile, theme, _settings.complication);
        _hour = new HandRenderer(profile, theme, theme.hourShape, theme.hourHeight, lume);
        _minute = new HandRenderer(profile, theme, theme.minuteShape, theme.minuteHeight, lume);
        if (_settings.showSeconds) {
            _seconds = new SecondsRenderer(profile, theme, _settings.colorOr(_settings.secondsColor, theme.seconds));
        }
        if (!_settings.showSeconds || !_partialAllowed) {
            _scene = null;
        }
        if (profile.burnInProtection) {
            _aod = new AodRenderer(profile, theme, _settings.colorOr(_settings.aodColor, theme.aodForeground), _settings.aodBrightness);
        } else if (profile.partialUpdates && _partialAllowed && _settings.showSeconds && _scene == null) {
            _scene = createScene(profile);
        }
    }

    function setAsleep(asleep as Boolean) as Void {
        _asleep = asleep;
        if (!asleep) {
            invalidate();
        }
    }

    //! Refresh the date, battery and steps on the next draw.
    function invalidate() as Void {
        var complications = _complications;
        if (complications != null) {
            complications.invalidate();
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
