import Toybox.System;
import Toybox.Lang;

//! The charge in percent, as a Float.
class BatteryProvider extends DataProvider {
    function initialize() {
        DataProvider.initialize();
    }

    function getValue() as Object? {
        return System.getSystemStats().battery;
    }
}
