import Toybox.ActivityMonitor;
import Toybox.Lang;

//! Today's steps as a Number, or null when the watch has none.
class StepsProvider extends DataProvider {
    function initialize() {
        DataProvider.initialize();
    }

    function getValue() as Object? {
        return ActivityMonitor.getInfo().steps;
    }
}
