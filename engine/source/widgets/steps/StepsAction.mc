import Toybox.Complications;
import Toybox.Lang;

//! Opens the watch's steps screen.
class StepsAction extends ComplicationAction {
    function initialize() {
        ComplicationAction.initialize();
    }

    protected function complicationType() as Complications.Type {
        return Complications.COMPLICATION_TYPE_STEPS;
    }
}
