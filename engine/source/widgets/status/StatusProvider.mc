import Toybox.Lang;
import Toybox.System;

//! What the status row shows.
class StatusData {
    var battery as Float = 0.0;
    var doNotDisturb as Boolean = false;
    var alarm as Boolean = false;

    function initialize() {
    }
}

//! Always returns the same StatusData, filled again, so updates allocate nothing.
class StatusProvider extends DataProvider {
    private var _data as StatusData;

    function initialize() {
        DataProvider.initialize();
        _data = new StatusData();
    }

    function getValue() as Object? {
        _data.battery = System.getSystemStats().battery;
        var device = System.getDeviceSettings();
        _data.doNotDisturb = (device has :doNotDisturb) && device.doNotDisturb;
        _data.alarm = device.alarmCount > 0;
        return _data;
    }
}
