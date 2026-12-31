import Toybox.Lang;
import Toybox.System;

//! The charge in percent.
class BatteryGauge extends DataProvider {
    private var _data as GaugeData;

    function initialize() {
        DataProvider.initialize();
        _data = new GaugeData(100);
    }

    function getValue() as Object? {
        _data.value = (System.getSystemStats().battery + 0.5).toNumber();
        return _data;
    }
}
