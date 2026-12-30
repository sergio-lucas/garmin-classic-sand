import Toybox.Complications;
import Toybox.Lang;

//! Opens the watch's own screen for what was touched and held on the face (API 4.2.0, touch screens).
//! Watch faces do not receive short taps, only onPress().
module Shortcuts {
    const CALENDAR = 0;
    const BATTERY = 1;
    const STEPS = 2;

    //! True when the point is within the given distances of a center. Fingers need more room than the text.
    function near(point as Array<Number>, x as Float, y as Float, reachX as Float, reachY as Float) as Boolean {
        return (point[0] - x).abs() <= reachX && (point[1] - y).abs() <= reachY;
    }

    //! False when this watch cannot open it.
    function open(target as Number) as Boolean {
        if (!(Toybox has :Complications) || !(Complications has :exitTo)) {
            return false;
        }
        var type = Complications.COMPLICATION_TYPE_CALENDAR_EVENTS;
        if (target == BATTERY) {
            type = Complications.COMPLICATION_TYPE_BATTERY;
        } else if (target == STEPS) {
            type = Complications.COMPLICATION_TYPE_STEPS;
        }
        try {
            Complications.exitTo(new Complications.Id(type));
        } catch (e instanceof Lang.Exception) {
            return false; // this watch has no such screen
        }
        return true;
    }
}
