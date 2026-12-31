import Toybox.Lang;

//! A value on a scale, for renderers that show progress.
class GaugeData {
    //! Null when the watch has no value.
    var value as Number? = null;
    var low as Number = 0;
    var high as Number;

    function initialize(top as Number) {
        high = top;
    }

    //! Position on the scale, 0 to 1. Zero without a value.
    function fraction() as Float {
        var v = value;
        if (v == null || high <= low || v <= low) {
            return 0.0;
        }
        return (v >= high) ? 1.0 : (v - low).toFloat() / (high - low);
    }
}
