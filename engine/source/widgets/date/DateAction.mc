import Toybox.Complications;
import Toybox.Lang;

//! Opens the watch's calendar screen.
class DateAction extends ComplicationAction {
    function initialize() {
        ComplicationAction.initialize();
    }

    protected function complicationType() as Complications.Type {
        return Complications.COMPLICATION_TYPE_CALENDAR_EVENTS;
    }
}
