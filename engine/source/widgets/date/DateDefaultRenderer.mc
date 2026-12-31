import Toybox.Graphics;
import Toybox.Lang;

//! The day with two digits, centered.
class DateDefaultRenderer extends WidgetRenderer {
    private var _font as Graphics.FontType;
    private var _color as Number;
    private var _day as Number = -1;
    private var _text as String = "";

    function initialize(font as Graphics.FontType, color as Number) {
        WidgetRenderer.initialize();
        _font = font;
        _color = color;
    }

    function draw(dc as Graphics.Dc, bounds as Bounds, value as Object?) as Void {
        if (value == null) {
            return;
        }
        var day = value as Number;
        if (day != _day) {
            _day = day;
            _text = day.format("%02d");
        }
        Paint.solid(dc, _color);
        dc.drawText(bounds.cx, bounds.cy, _font, _text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}
