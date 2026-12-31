import Toybox.Lang;
import Toybox.Time;
import Toybox.Time.Gregorian;

//! The day of the month as a Number.
class DateProvider extends DataProvider {
    function initialize() {
        DataProvider.initialize();
    }

    function getValue() as Object? {
        return Gregorian.info(Time.now(), Time.FORMAT_SHORT).day as Number;
    }
}
