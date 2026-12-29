import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

//! Polygon helpers. A source polygon is a flat array [x0, y0, x1, y1, ...] in hand space:
//! +x is right of the hand and +y points from the dial center to the tip.
module Geometry {
    const TWO_PI = 6.2831853;
    var _shared as Array< Array<Graphics.Point2D> > = [] as Array< Array<Graphics.Point2D> >;

    //! Copy a flat polygon, scaled from radius fractions to pixels.
    function scale(source as Array<Float>, factor as Float) as Array<Float> {
        var result = new [source.size()] as Array<Float>;
        for (var i = 0; i < source.size(); i++) {
            result[i] = source[i] * factor;
        }
        return result;
    }

    //! Allocate the output points for a flat polygon. Call once; transform() reuses them.
    function buffer(source as Array<Float>) as Array<Graphics.Point2D> {
        var count = source.size() / 2;
        var result = new [count] as Array<Graphics.Point2D>;
        for (var i = 0; i < count; i++) {
            result[i] = [0.0, 0.0] as Graphics.Point2D;
        }
        return result;
    }

    //! Like buffer(), but polygons with the same number of points get the same one. For polygons that
    //! are drawn right after transform(), so the points do not have to stay.
    function sharedBuffer(source as Array<Float>) as Array<Graphics.Point2D> {
        for (var i = 0; i < _shared.size(); i++) {
            if (_shared[i].size() == source.size() / 2) {
                return _shared[i];
            }
        }
        var result = buffer(source);
        _shared.add(result);
        return result;
    }

    //! Rotate a flat polygon clockwise and move it to (cx, cy). Allocates nothing.
    function transform(source as Array<Float>, target as Array<Graphics.Point2D>,
            sin as Float, cos as Float, cx as Numeric, cy as Numeric) as Void {
        var count = target.size();
        for (var i = 0; i < count; i++) {
            var x = source[i * 2];
            var y = source[i * 2 + 1];
            var point = target[i];
            point[0] = cx + x * cos + y * sin;
            point[1] = cy + x * sin - y * cos;
        }
    }

    function hourAngle(hour as Number, minute as Number) as Float {
        return ((hour % 12) * 60 + minute) * TWO_PI / 720.0;
    }

    function minuteAngle(minute as Number, second as Number) as Float {
        return (minute * 60 + second) * TWO_PI / 3600.0;
    }

    function secondAngle(second as Number) as Float {
        return second * TWO_PI / 60.0;
    }
}

//! Color handling that works with and without alpha support.
module Paint {
    var alphaSupported as Boolean = false;

    //! Set an opaque color for both fills and strokes. setFill() and setStroke() take
    //! priority over setColor(), so all three are always set together.
    function solid(dc as Graphics.Dc, color as Number) as Void {
        dc.setColor(color, Graphics.COLOR_TRANSPARENT);
        if (alphaSupported) {
            // Opaque white is -1, which means COLOR_TRANSPARENT, so white is one step less blue
            var opaque = (255 << 24) | ((color == 0xFFFFFF) ? 0xFFFFFE : color);
            dc.setFill(opaque);
            dc.setStroke(opaque);
        }
    }

    //! How far below the top of an icon its digits start, so that both look level. The digit font has
    //! one more empty row below the digits than above. Whole pixels: the watch cuts off fractions.
    function digitsBelowIcon(dc as Graphics.Dc, icons as Graphics.FontType, digits as Graphics.FontType) as Number {
        return (dc.getFontHeight(icons) - dc.getFontHeight(digits) + 2) / 2;
    }

    //! Set a translucent fill. Only call this when alphaSupported is true.
    function translucent(dc as Graphics.Dc, color as Number, alpha as Number) as Void {
        dc.setFill((alpha << 24) | color);
    }

    //! Multiply a color's brightness by percent / 100.
    function dim(color as Number, percent as Number) as Number {
        var r = ((color >> 16) & 0xFF) * percent / 100;
        var g = ((color >> 8) & 0xFF) * percent / 100;
        var b = (color & 0xFF) * percent / 100;
        return (r << 16) | (g << 8) | b;
    }
}
