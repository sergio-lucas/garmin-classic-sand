import Toybox.Complications;
import Toybox.Lang;

//! Opens the watch's floors screen.
class FloorsAction extends ComplicationAction {
    function initialize() {
        ComplicationAction.initialize();
    }

    protected function complicationType() as Complications.Type {
        return Complications.COMPLICATION_TYPE_FLOORS_CLIMBED;
    }
}
