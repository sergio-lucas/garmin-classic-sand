import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

//! The hour numerals and ticks. The font holds every numeral already turned, "A" for 12 to "L" for 11.
class NumeralRenderer {
    private var _glyphs as Array<String> = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"] as Array<String>;
    private var _profile as DeviceProfile;
    private var _font as Graphics.FontType;
    private var _tick as Array<Float>;
    private var _points as Array<Graphics.Point2D>;

    function initialize(profile as DeviceProfile) {
        _profile = profile;
        _font = WatchUi.loadResource(Rez.Fonts.NumeralFont) as Graphics.FontType;
        var half = Layout.TICK_WIDTH / 2;
        _tick = Geometry.scale([-half, Layout.TICK_INNER, half, Layout.TICK_INNER,
            half, Layout.TICK_OUTER, -half, Layout.TICK_OUTER] as Array<Float>, profile.radius);
        _points = Geometry.sharedBuffer(_tick);
    }

    function draw(dc as Graphics.Dc, color as Number) as Void {
        var cx = _profile.cx;
        var cy = _profile.cy;
        Paint.solid(dc, color);
        for (var i = 0; i < 12; i++) {
            var angle = i * Geometry.TWO_PI / 12;
            Geometry.transform(_tick, _points, Math.sin(angle).toFloat(), Math.cos(angle).toFloat(), cx, cy);
            dc.fillPolygon(_points);
        }

        // Text straight after a fill comes out as solid blocks, so set the color again
        Paint.solid(dc, color);
        var r = Layout.NUMERAL_R * _profile.radius;
        var up = dc.getFontHeight(_font) / 2.0 - 0.5;
        for (var i = 0; i < 12; i++) {
            var angle = i * Geometry.TWO_PI / 12;
            dc.drawText((cx + r * Math.sin(angle) + 0.5).toNumber(), (cy - r * Math.cos(angle) - up).toNumber(), _font,
                _glyphs[i], Graphics.TEXT_JUSTIFY_CENTER);
        }
    }
}
