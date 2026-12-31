import Toybox.Lang;

class CircleBounds extends Bounds {
    var radius as Float;

    function initialize(centerX as Float, centerY as Float, r as Float) {
        Bounds.initialize(centerX, centerY);
        radius = r;
    }

    function contains(x as Number, y as Number) as Boolean {
        var dx = x - cx;
        var dy = y - cy;
        return dx * dx + dy * dy <= radius * radius;
    }
}
