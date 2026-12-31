import Toybox.Complications;
import Toybox.Lang;

//! Opens the watch's heart rate screen.
class HeartRateAction extends ComplicationAction {
    function initialize() {
        ComplicationAction.initialize();
    }

    protected function complicationType() as Complications.Type {
        return Complications.COMPLICATION_TYPE_HEART_RATE;
    }
}
