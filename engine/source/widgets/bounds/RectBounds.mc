import Toybox.Lang;

class RectBounds extends Bounds {
    var width as Float;
    var height as Float;

    function initialize(centerX as Float, centerY as Float, w as Float, h as Float) {
        Bounds.initialize(centerX, centerY);
        width = w;
        height = h;
    }

    function contains(x as Number, y as Number) as Boolean {
        return (x - cx).abs() <= width / 2 && (y - cy).abs() <= height / 2;
    }
}
