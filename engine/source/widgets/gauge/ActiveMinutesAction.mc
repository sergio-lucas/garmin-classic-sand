import Toybox.Complications;
import Toybox.Lang;

//! Opens the watch's intensity minutes screen.
class ActiveMinutesAction extends ComplicationAction {
    function initialize() {
        ComplicationAction.initialize();
    }

    protected function complicationType() as Complications.Type {
        return Complications.COMPLICATION_TYPE_INTENSITY_MINUTES;
    }
}
