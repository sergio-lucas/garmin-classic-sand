import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

//! Low-power renderer for AMOLED watches: black background, markers and two hands.
//!
//! Burn-in protection uses two phases that swap every minute. Markers move sideways by more than
//! their own width. Each hand shows its right half, then its left half, so its position stays
//! exact while its pixels get to rest.
(:amoled)
class AodRenderer {
    private var _theme as Theme;
    private var _color as Number;
    private var _handColor as Number;
    private var _cx as Float;
    private var _cy as Float;
    private var _shift as Float;
    private var _inner as Float;
    private var _twelveInner as Float;
    private var _marker as Array<Float>;
    private var _markerPoints as Array<Graphics.Point2D>;
    private var _hour as Array<Float>;
    private var _hourPoints as Array<Graphics.Point2D>;
    private var _minute as Array<Float>;
    private var _minutePoints as Array<Graphics.Point2D>;

    function initialize(profile as DeviceProfile, theme as Theme, color as Number, handColor as Number, brightness as Number) {
        var radius = profile.radius;
        _theme = theme;
        _color = Paint.dim(color, brightness);
        _handColor = Paint.dim(handColor, brightness);
        _cx = profile.cx;
        _cy = profile.cy;
        _shift = theme.aodShift * radius;
        var half = theme.aodWidth * radius / 2.0;
        _inner = theme.aodInner * radius;
        _twelveInner = theme.aodTwelveInner * radius;
        var outer = theme.aodOuter * radius;
        _marker = [-half, _inner, half, _inner, half, outer, -half, outer] as Array<Float>;
        _markerPoints = Geometry.buffer(_marker);
        _hour = Geometry.scale(Shapes.aodHand(theme.aodHourShape), radius);
        _hourPoints = Geometry.buffer(_hour);
        _minute = Geometry.scale(Shapes.aodHand(theme.aodMinuteShape), radius);
        _minutePoints = Geometry.buffer(_minute);
    }

    function draw(dc as Graphics.Dc, hour as Number, minute as Number) as Void {
        var side = (minute % 2 == 0) ? 1.0 : -1.0;

        dc.setColor(_theme.aodBackground, _theme.aodBackground);
        dc.clear();
        Paint.solid(dc, _color);

        var count = _theme.aodMarkers;
        for (var i = 0; i < count; i++) {
            var angle = i * Geometry.TWO_PI / count;
            var sin = Math.sin(angle).toFloat();
            var cos = Math.cos(angle).toFloat();
            // The 12 o'clock marker is longer, so the dial still reads the right way up
            _marker[1] = (i == 0) ? _twelveInner : _inner;
            _marker[3] = _marker[1];
            // Shift along the tangent
            Geometry.transform(_marker, _markerPoints, sin, cos,
                _cx + side * _shift * cos, _cy + side * _shift * sin);
            dc.fillPolygon(_markerPoints);
        }
        Paint.solid(dc, _handColor);
        hand(dc, _hour, _hourPoints, Geometry.hourAngle(hour, minute), side);
        hand(dc, _minute, _minutePoints, Geometry.minuteAngle(minute, 0), side);
    }

    private function hand(dc as Graphics.Dc, source as Array<Float>, points as Array<Graphics.Point2D>,
            angle as Float, side as Float) as Void {
        var sin = Math.sin(angle).toFloat();
        var cos = Math.cos(angle).toFloat();
        var count = points.size();
        for (var i = 0; i < count; i++) {
            var x = source[i * 2] * side;
            var y = source[i * 2 + 1];
            var point = points[i];
            point[0] = _cx + x * cos + y * sin;
            point[1] = _cy + x * sin - y * cos;
        }
        dc.fillPolygon(points);
    }
}

//! MIP watches have no Always-On Display, so their builds leave the real one out to save memory.
(:mip)
class AodRenderer {
    function initialize(profile as DeviceProfile, theme as Theme, color as Number, handColor as Number, brightness as Number) {
    }

    function draw(dc as Graphics.Dc, hour as Number, minute as Number) as Void {
    }
}
