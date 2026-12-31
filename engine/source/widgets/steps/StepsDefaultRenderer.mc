import Toybox.Graphics;
import Toybox.Lang;

//! The steps icon (glyph "s" of the icon font) and the number, centered.
class StepsDefaultRenderer extends WidgetRenderer {
    private var _icons as Graphics.FontType;
    private var _digits as Graphics.FontType;
    private var _gap as Number;
    private var _color as Number;
    private var _value as Number? = -1;
    private var _steps as String = "";
    //! The thousands, drawn before _steps with a small space between.
    private var _thousands as String = "";

    //! @param gap Space between the icon and the number, and after the thousands.
    function initialize(icons as Graphics.FontType, digits as Graphics.FontType, gap as Number, color as Number) {
        WidgetRenderer.initialize();
        _icons = icons;
        _digits = digits;
        _gap = gap;
        _color = color;
    }

    function draw(dc as Graphics.Dc, bounds as Bounds, value as Object?) as Void {
        if (value != _value) {
            _value = value as Number?;
            format(_value);
        }
        Paint.solid(dc, _color);
        var digitsTop = (bounds.cy - dc.getFontHeight(_digits) / 2.0 + 0.5).toNumber();
        var top = digitsTop - Paint.digitsBelowIcon(dc, _icons, _digits);
        var iconWidth = dc.getTextWidthInPixels("s", _icons) + _gap;
        var thousandsWidth = 0;
        if (_thousands.length() > 0) {
            thousandsWidth = dc.getTextWidthInPixels(_thousands, _digits) + _gap;
        }
        var width = iconWidth + thousandsWidth + dc.getTextWidthInPixels(_steps, _digits);
        var x = (bounds.cx - width / 2.0 + 0.5).toNumber();
        dc.drawText(x, top, _icons, "s", Graphics.TEXT_JUSTIFY_LEFT);
        x += iconWidth;
        if (_thousands.length() > 0) {
            dc.drawText(x, digitsTop, _digits, _thousands, Graphics.TEXT_JUSTIFY_LEFT);
        }
        dc.drawText(x + thousandsWidth, digitsTop, _digits, _steps, Graphics.TEXT_JUSTIFY_LEFT);
    }

    //! 8432 is shown as "8 432"
    private function format(steps as Number?) as Void {
        _thousands = "";
        if (steps == null) {
            _steps = "--";
        } else if (steps < 1000) {
            _steps = steps.format("%d");
        } else {
            _thousands = (steps / 1000).format("%d");
            _steps = (steps % 1000).format("%03d");
        }
    }
}
