import Toybox.ActivityMonitor;
import Toybox.Lang;

//! Today's calories, resting ones included. Garmin has no goal for them, so the face gives one.
class CaloriesGauge extends DataProvider {
    private var _data as GaugeData;

    function initialize(goal as Number) {
        DataProvider.initialize();
        _data = new GaugeData(goal);
    }

    function getValue() as Object? {
        _data.value = ActivityMonitor.getInfo().calories;
        return _data;
    }
}
