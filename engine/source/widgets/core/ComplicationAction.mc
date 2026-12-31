import Toybox.Complications;
import Toybox.Lang;

//! Opens one of the watch's own screens (API 4.2.0). Subclasses only say which one.
class ComplicationAction extends WidgetAction {
    function initialize() {
        WidgetAction.initialize();
    }

    //! Called only when the watch has Toybox.Complications, so the constants are safe to use here,
    //! but not in initialize().
    protected function complicationType() as Complications.Type {
        return Complications.COMPLICATION_TYPE_INVALID;
    }

    function execute() as Boolean {
        if (!(Toybox has :Complications) || !(Complications has :exitTo)) {
            return false;
        }
        try {
            Complications.exitTo(new Complications.Id(complicationType()));
        } catch (e instanceof Lang.Exception) {
            return false; // this watch has no such screen
        }
        return true;
    }
}
