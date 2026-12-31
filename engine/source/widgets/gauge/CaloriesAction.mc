import Toybox.Complications;
import Toybox.Lang;

//! Opens the watch's calories screen.
class CaloriesAction extends ComplicationAction {
    function initialize() {
        ComplicationAction.initialize();
    }

    protected function complicationType() as Complications.Type {
        return Complications.COMPLICATION_TYPE_CALORIES;
    }
}
