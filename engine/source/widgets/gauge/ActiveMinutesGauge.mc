import Toybox.ActivityMonitor;
import Toybox.Lang;

//! This week's intensity minutes on the scale of the watch's weekly goal.
class ActiveMinutesGauge extends DataProvider {
    private var _data as GaugeData;

    function initialize() {
        DataProvider.initialize();
        _data = new GaugeData(150);
    }

    function getValue() as Object? {
        var info = ActivityMonitor.getInfo();
        var week = info.activeMinutesWeek;
        _data.value = (week == null) ? null : week.total;
        var goal = info.activeMinutesWeekGoal;
        if (goal != null && goal > 0) {
            _data.high = goal;
        }
        return _data;
    }
}
