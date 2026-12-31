import Toybox.Activity;
import Toybox.Lang;

//! The current heart rate between two limits.
class HeartRateGauge extends DataProvider {
    private var _data as GaugeData;

    function initialize(low as Number, high as Number) {
        DataProvider.initialize();
        _data = new GaugeData(high);
        _data.low = low;
    }

    function getValue() as Object? {
        var info = Activity.getActivityInfo();
        _data.value = (info == null) ? null : info.currentHeartRate;
        return _data;
    }
}
