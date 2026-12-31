import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;

//! The drawing of a face: which stages there are, in what order, and when they run. It is separate from
//! the watch face view because the previews in the settings draw with it too.
//!
//! A face extends it, builds its parts in compose() and overrides the stages it needs. The order is
//! background, dial, widgets, hands, seconds hand, center cap; or the Always-On Display alone.
class BaseComposition {
    //! Null before layout().
    protected var _profile as DeviceProfile? = null;
    protected var _widgets as WidgetManager? = null;
    //! Null without a seconds hand.
    protected var _seconds as SecondsLayer? = null;

    private var _config as FaceConfig? = null;
    private var _asleep as Boolean = false;
    private var _partialAllowed as Boolean = true;
    //! The minute the widgets were last updated for, or -1 to update them at the next draw.
    private var _minute as Number = -1;

    //! MIP only: everything except the seconds hand, so partial updates can erase it cheaply.
    private var _scene as Graphics.BufferedBitmap? = null;

    function initialize() {
    }

    // ---- For the face to override ----

    //! Build the parts that depend on settings with other values than in old, and keep the rest.
    //! Drop all outdated parts before building the first new one: small watches have no memory for both.
    //! After replacing _widgets, call invalidate().
    //! @param old Null when nothing was built yet or the screen changed: build everything.
    protected function compose(profile as DeviceProfile, config as FaceConfig, old as FaceConfig?) as Void {
    }

    protected function drawBackground(dc as Graphics.Dc) as Void {
    }

    //! Dial and hour markers.
    protected function drawDial(dc as Graphics.Dc) as Void {
    }

    //! Hour and minute hands.
    protected function drawHands(dc as Graphics.Dc, clock as System.ClockTime) as Void {
    }

    protected function drawCap(dc as Graphics.Dc) as Void {
    }

    //! Draw the whole Always-On Display. False when there is none, so a sleeping watch shows the normal face.
    protected function drawAlwaysOn(dc as Graphics.Dc, clock as System.ClockTime) as Boolean {
        return false;
    }

    // ---- Called by the view, the delegate and the settings ----

    function layout(dc as Graphics.Dc) as Void {
        _profile = new DeviceProfile(dc);
        _config = null;
    }

    //! Draw with these options from now on. Rebuilds only the parts they affect.
    function show(config as FaceConfig) as Void {
        var profile = _profile;
        var old = _config;
        if (profile == null || config == old) {
            return;
        }
        _config = config;
        compose(profile, config, old);

        if (_seconds == null || !_partialAllowed) {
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

    function onLongPress(x as Number, y as Number) as Boolean {
        var widgets = _widgets;
        return widgets != null && widgets.onLongPress(x, y);
    }

    //! Read the widgets' data again at the next draw.
    function invalidate() as Void {
        _minute = -1;
    }

    function disablePartialUpdates() as Void {
        _partialAllowed = false;
        _scene = null;
    }

    function draw(dc as Graphics.Dc) as Void {
        drawAt(dc, System.getClockTime());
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

        var angle = Geometry.secondAngle(System.getClockTime().sec);
        seconds.measureAt(angle);
        dc.setClip(bounds[0], bounds[1], bounds[2] - bounds[0], bounds[3] - bounds[1]);
        dc.drawBitmap(0, 0, scene); // Where the areas overlap, stop the cap's soft shadow doubling up
        seconds.draw(dc, angle);
        drawCap(dc);
    }

    //! Runs at most once a minute, so drawing every second does not poll the sensors.
    protected function updateWidgets(minute as Number) as Void {
        var widgets = _widgets;
        if (widgets != null && minute != _minute) {
            _minute = minute;
            widgets.update();
        }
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
        if (_asleep && drawAlwaysOn(dc, clock)) {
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
        var seconds = _seconds;
        if (seconds != null && (!_asleep || (scene != null && _partialAllowed))) {
            seconds.draw(dc, Geometry.secondAngle(clock.sec));
        }
        drawCap(dc);
    }

    //! Everything below the seconds hand.
    private function drawScene(dc as Graphics.Dc, clock as System.ClockTime) as Void {
        drawBackground(dc);
        drawDial(dc);
        updateWidgets(clock.min);
        var widgets = _widgets;
        if (widgets != null) {
            widgets.draw(dc);
        }
        drawHands(dc, clock);
    }
}
