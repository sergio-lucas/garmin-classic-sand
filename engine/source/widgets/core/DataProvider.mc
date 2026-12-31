import Toybox.Lang;

//! Contract: reads one value from Garmin's APIs. Knows nothing about drawing or about a watch face.
class DataProvider {
    function initialize() {
    }

    //! The current value, or null when this watch or this moment has none.
    function getValue() as Object? {
        return null;
    }
}
