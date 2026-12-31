import Toybox.Lang;
import Toybox.WatchUi;

//! Passes touch and hold to the widgets, and stops partial updates when they use too much power.
//! Watch faces do not receive short taps, only onPress() (touch screens).
class FaceDelegate extends WatchUi.WatchFaceDelegate {
    protected var _composition as BaseComposition;

    function initialize(view as BaseWatchFace) {
        WatchFaceDelegate.initialize();
        _composition = view.composition();
    }

    function onPowerBudgetExceeded(powerInfo as WatchUi.WatchFacePowerInfo) as Void {
        _composition.disablePartialUpdates();
    }

    function onPress(clickEvent as WatchUi.ClickEvent) as Boolean {
        if (NativeEditor.editing()) {
            return false;
        }
        var point = clickEvent.getCoordinates();
        return _composition.onLongPress(point[0], point[1]);
    }
}
