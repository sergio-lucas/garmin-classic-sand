import Toybox.ActivityMonitor;
import Toybox.Lang;

//! Floors climbed today on the scale of the watch's goal. No value on a watch without a barometer.
class FloorsGauge extends DataProvider {
    private var _data as GaugeData;

    function initialize() {
        DataProvider.initialize();
        _data = new GaugeData(10);
    }

    function getValue() as Object? {
        var info = ActivityMonitor.getInfo();
        if (info has :floorsClimbed) {
            _data.value = info.floorsClimbed;
            var goal = info.floorsClimbedGoal;
            if (goal != null && goal > 0) {
                _data.high = goal;
            }
        }
        return _data;
    }
}
