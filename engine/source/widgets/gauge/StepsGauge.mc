import Toybox.ActivityMonitor;
import Toybox.Lang;

//! Today's steps on the scale of the watch's step goal. Always returns the same GaugeData, filled again.
class StepsGauge extends DataProvider {
    private var _data as GaugeData;

    function initialize() {
        DataProvider.initialize();
        _data = new GaugeData(10000);
    }

    function getValue() as Object? {
        var info = ActivityMonitor.getInfo();
        _data.value = info.steps;
        var goal = info.stepGoal;
        if (goal != null && goal > 0) {
            _data.high = goal;
        }
        return _data;
    }
}
