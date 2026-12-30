import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! Connects the system's watch face callbacks to the engine.
class ClassicSandView extends WatchUi.WatchFace {
    private var _engine as WatchFaceEngine;

    function initialize(engine as WatchFaceEngine) {
        WatchFace.initialize();
        _engine = engine;
    }

    function onLayout(dc as Graphics.Dc) as Void {
        _engine.layout(dc);
    }

    function onShow() as Void {
        _engine.invalidate();
    }

    //! Every second when awake, once a minute when asleep.
    function onUpdate(dc as Graphics.Dc) as Void {
        _engine.show(Config.current());
        _engine.draw(dc);
    }

    //! Every second when asleep, on MIP watches only. AMOLED watches never call this.
    function onPartialUpdate(dc as Graphics.Dc) as Void {
        _engine.drawPartial(dc);
    }

    function onEnterSleep() as Void {
        _engine.setAsleep(true);
        WatchUi.requestUpdate();
    }

    function onExitSleep() as Void {
        _engine.setAsleep(false);
        WatchUi.requestUpdate();
    }

    function engine() as WatchFaceEngine {
        return _engine;
    }

    function onPowerBudgetExceeded() as Void {
        _engine.disablePartialUpdates();
    }
}

//! Stops partial updates when the system says they use too much power.
class ClassicSandDelegate extends WatchUi.WatchFaceDelegate {
    protected var _view as ClassicSandView;

    function initialize(view as ClassicSandView) {
        WatchFaceDelegate.initialize();
        _view = view;
    }

    function onPowerBudgetExceeded(powerInfo as WatchUi.WatchFacePowerInfo) as Void {
        _view.onPowerBudgetExceeded();
    }

    //! Touch and hold: open the calendar, battery or steps screen of the watch.
    function onPress(clickEvent as WatchUi.ClickEvent) as Boolean {
        if (NativeEditor.editing()) {
            return false;
        }
        var target = _view.engine().shortcutAt(clickEvent.getCoordinates());
        return target != null && Shortcuts.open(target);
    }
}
