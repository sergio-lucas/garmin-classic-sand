import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! Connects the system's watch face callbacks to the composition, which does all the drawing.
class BaseWatchFace extends WatchUi.WatchFace {
    private var _composition as BaseComposition;

    function initialize(composition as BaseComposition) {
        WatchFace.initialize();
        _composition = composition;
    }

    function onLayout(dc as Graphics.Dc) as Void {
        _composition.layout(dc);
    }

    function onShow() as Void {
        _composition.invalidate();
    }

    //! Every second when awake, once a minute when asleep.
    function onUpdate(dc as Graphics.Dc) as Void {
        _composition.show(Config.current());
        _composition.draw(dc);
    }

    //! Every second when asleep, on MIP watches only. AMOLED watches never call this.
    function onPartialUpdate(dc as Graphics.Dc) as Void {
        _composition.drawPartial(dc);
    }

    function onEnterSleep() as Void {
        _composition.setAsleep(true);
        WatchUi.requestUpdate();
    }

    function onExitSleep() as Void {
        _composition.setAsleep(false);
        WatchUi.requestUpdate();
    }

    function composition() as BaseComposition {
        return _composition;
    }
}
