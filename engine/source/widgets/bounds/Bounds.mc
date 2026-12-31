import Toybox.Lang;

//! Contract: the place of a widget, given by its center. The size is the touch area: fingers need more
//! room than the text. What a renderer draws may be smaller.
class Bounds {
    var cx as Float;
    var cy as Float;

    function initialize(centerX as Float, centerY as Float) {
        cx = centerX;
        cy = centerY;
    }

    function contains(x as Number, y as Number) as Boolean {
        return false;
    }
}
