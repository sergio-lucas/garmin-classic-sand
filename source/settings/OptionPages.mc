import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

//! The options of one setting, each shown as the real watch face. Nothing is stored before save().
//!
//! Two parts are drawn over each other: the face, as finished pictures (PreviewFrames), and the
//! position arc with the option's name (PreviewOverlay). Only the overlay and the part being set
//! ever move.
class OptionPages {
    // Seconds
    private const REVEAL_TIME = 0.25;
    // Milliseconds the arc stays after the last press
    private const ARC_TIME = 3000;

    //! How far the new option has replaced the last one, 0 to 1. WatchUi.animate() changes it.
    var reveal as Float = 1.0;

    private var _setting as Number;
    private var _menu as SettingsMenu;
    private var _engine as WatchFaceEngine;
    private var _labels as Array<ResourceId>;
    private var _overlay as PreviewOverlay;
    private var _timer as Timer.Timer;
    private var _frames as PreviewFrames? = null;
    private var _page as Number;
    //! False when the picture of the current option has to be drawn.
    private var _drawn as Boolean = false;
    private var _clock as System.ClockTime;

    function initialize(setting as Number, menu as SettingsMenu, engine as WatchFaceEngine) {
        _setting = setting;
        _menu = menu;
        _engine = engine;
        _labels = Settings.labels(setting);
        _overlay = new PreviewOverlay(_labels.size());
        _timer = new Timer.Timer();
        _clock = System.getClockTime();
        var saved = Settings.VALUES[setting].indexOf(Config.current().get(setting));
        _page = (saved < 0) ? 0 : saved;
        _overlay.set(_page, label());
    }

    //! The preview came on the screen.
    function open() as Void {
        _overlay.arc = 1.0;
        hideArcLater();
    }

    //! Go to another option, from the last one back to the first.
    function move(step as Number) as Void {
        if (_labels.size() < 2) {
            return;
        }
        stop();
        var mark = _overlay.mark;
        _page = (_page + step + _labels.size()) % _labels.size();
        _drawn = false;
        reveal = 1.0;
        _overlay.set(_page, label());
        var frames = _frames;
        if (frames != null && frames.canBlend() && !_engine.asleep()) {
            _overlay.animate(mark, method(:settle));
            // A theme changes the whole dial, where a growing rectangle would show, so it is there at once
            if (_setting != Settings.THEME) {
                reveal = 0.0;
                WatchUi.animate(self, :reveal, WatchUi.ANIM_TYPE_EASE_OUT, 0.0, 1.0, REVEAL_TIME, null);
            }
        }
        hideArcLater();
        WatchUi.requestUpdate();
    }

    function save() as Void {
        Config.save(_setting, Settings.VALUES[_setting][_page]);
        _menu.refresh();
    }

    //! Leave nothing running and give the pictures' memory back.
    function close() as Void {
        stop();
        reveal = 1.0;
        _overlay.settle();
        _frames = null;
        _drawn = false;
    }

    //! The arc has been on the screen long enough.
    function hideArc() as Void {
        if (_engine.asleep()) {
            arcHidden();
        } else {
            _overlay.hideArc(method(:arcHidden));
        }
    }

    function arcHidden() as Void {
        _overlay.arc = 0.0;
        WatchUi.requestUpdate();
    }

    //! The end of the animation: make sure the last update shows the final state.
    function settle() as Void {
        reveal = 1.0;
        _overlay.settle();
        WatchUi.requestUpdate();
    }

    function draw(dc as Graphics.Dc) as Void {
        var frames = _frames;
        if (frames == null) {
            frames = new PreviewFrames(_engine.prepare(dc));
            _frames = frames;
        }
        if (!_drawn) {
            var target = frames.next();
            drawFace((target == null) ? dc : target);
            _drawn = target != null; // without memory for a picture, draw the face on every update
        }
        frames.draw(dc, reveal);
        _overlay.draw(dc);
    }

    private function drawFace(dc as Graphics.Dc) as Void {
        var config = Config.current().with(_setting, Settings.VALUES[_setting][_page]);
        _engine.drawPreview(dc, config, Settings.ALWAYS_ON[_setting], _clock);
    }

    private function stop() as Void {
        _timer.stop();
        WatchUi.cancelAllAnimations();
    }

    //! Starting a timer in low-power mode crashes a watch face, so there the arc stays.
    private function hideArcLater() as Void {
        _timer.stop();
        if (_labels.size() > 1 && !_engine.asleep()) {
            _timer.start(method(:hideArc), ARC_TIME, false);
        }
    }

    private function label() as String {
        return WatchUi.loadResource(_labels[_page]) as String;
    }
}

//! The preview stays on one screen and only its option changes, so the parts of the face that the
//! setting does not touch stand still.
class OptionView extends WatchUi.View {
    private var _pages as OptionPages;

    function initialize(pages as OptionPages) {
        View.initialize();
        _pages = pages;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        _pages.draw(dc);
    }

    function onShow() as Void {
        _pages.open();
    }

    function onHide() as Void {
        _pages.close();
    }
}

//! UP and DOWN or a vertical swipe change the option. START or a tap stores it. BACK leaves without
//! storing anything, so the face returns to the saved options.
class OptionDelegate extends WatchUi.BehaviorDelegate {
    private var _pages as OptionPages;

    function initialize(pages as OptionPages) {
        BehaviorDelegate.initialize();
        _pages = pages;
    }

    function onNextPage() as Boolean {
        _pages.move(1);
        return true;
    }

    function onPreviousPage() as Boolean {
        _pages.move(-1);
        return true;
    }

    function onSelect() as Boolean {
        _pages.save();
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }

    function onBack() as Boolean {
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }
}
