import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

//! The battery icon, filled with the charge, and the percentage. The status row and the lower
//! display both use it, so the battery looks the same in both places.
class BatteryReadout {
    // The inside of the battery icon, on its 26 x 20 grid
    private const GRID = 20.0;
    private const FILL_LEFT = 3;
    private const FILL_RIGHT = 19;

    private var _icons as Graphics.FontType;
    private var _digits as Graphics.FontType;
    private var _gap as Number;
    private var _level as Float = 0.0;
    private var _text as String = "";

    //! @param gap Space between the icon and the percentage.
    function initialize(icons as Graphics.FontType, digits as Graphics.FontType, gap as Number) {
        _icons = icons;
        _digits = digits;
        _gap = gap;
    }

    function refresh() as Void {
        _level = System.getSystemStats().battery;
        _text = (_level + 0.5).toNumber().format("%d") + "%";
    }

    function width(dc as Graphics.Dc) as Number {
        return dc.getTextWidthInPixels("b", _icons) + _gap + dc.getTextWidthInPixels(_text, _digits);
    }

    //! Draw in the current color. top is the top of the icon.
    function draw(dc as Graphics.Dc, x as Number, top as Number) as Void {
        var scale = dc.getFontHeight(_icons) / GRID;
        dc.drawText(x, top, _icons, "b", Graphics.TEXT_JUSTIFY_LEFT);
        dc.drawText(x + (FILL_LEFT * scale + 0.5).toNumber(), top, _icons, charge(scale), Graphics.TEXT_JUSTIFY_LEFT);
        dc.drawText(x + dc.getTextWidthInPixels("b", _icons) + _gap, top + Paint.digitsBelowIcon(dc, _icons, _digits),
            _digits, _text, Graphics.TEXT_JUSTIFY_LEFT);
    }

    //! The charge as a row of one-pixel glyphs. The icon font draws it, not a rectangle, because
    //! Garmin's simulator puts text one pixel lower than rectangles.
    private function charge(scale as Float) as String {
        var full = (FILL_RIGHT * scale + 0.5).toNumber() - (FILL_LEFT * scale + 0.5).toNumber();
        var width = (full * _level / 100 + 0.5).toNumber();
        var bar = "|"; // an almost empty battery still shows a sliver
        for (var i = 1; i < width; i++) {
            bar += "|";
        }
        return bar;
    }
}
