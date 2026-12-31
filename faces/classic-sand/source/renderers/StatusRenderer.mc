import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! Replaces the dial's logo with a row: battery and percentage, then the active status icons.
//! The logo is part of the dial bitmap, so a small piece of plain dial covers it first.
class StatusRenderer extends WidgetRenderer {
    private var _plate as Graphics.BitmapType;
    private var _plateX as Number;
    private var _icons as Graphics.FontType;
    private var _battery as BatteryDefaultRenderer;
    private var _gap as Number;
    private var _color as Number;
    private var _lineColor as Number;

    //! @param color Digits and icons share it, so they always match.
    function initialize(profile as DeviceProfile, theme as Theme, icons as Graphics.FontType, digits as Graphics.FontType,
            gap as Number, color as Number, lineColor as Number) {
        WidgetRenderer.initialize();
        _plate = WatchUi.loadResource(theme.plate as ResourceId) as Graphics.BitmapType;
        _plateX = (profile.width - _plate.getWidth()) / 2;
        _icons = icons;
        _gap = gap;
        _battery = new BatteryDefaultRenderer(icons, digits, gap, color);
        _color = color;
        _lineColor = lineColor;
    }

    function draw(dc as Graphics.Dc, bounds as Bounds, value as Object?) as Void {
        dc.drawBitmap(_plateX, (bounds.cy + 0.5).toNumber() - _plate.getHeight() / 2, _plate);
        if (value == null) {
            return;
        }
        var status = value as StatusData;
        _battery.setLevel(status.battery);

        var batteryWidth = _battery.width(dc);
        var width = batteryWidth;
        if (status.doNotDisturb || status.alarm) {
            width += 3 * _gap + 2; // the separator with space around it
        }
        if (status.doNotDisturb) {
            width += _gap + dc.getTextWidthInPixels("d", _icons);
        }
        if (status.alarm) {
            width += _gap + dc.getTextWidthInPixels("a", _icons);
        }
        var x = (bounds.cx - width / 2.0 + 0.5).toNumber();
        var top = (bounds.cy - dc.getFontHeight(_icons) / 2.0 + 0.5).toNumber();

        Paint.solid(dc, _color);
        _battery.drawAt(dc, x, top);
        x += batteryWidth;
        if (status.doNotDisturb || status.alarm) {
            x += 2 * _gap;
            Paint.solid(dc, _lineColor);
            dc.drawText(x, top, _icons, "i", Graphics.TEXT_JUSTIFY_LEFT);
            x += 2 + _gap;
            Paint.solid(dc, _color);
        }
        if (status.doNotDisturb) {
            x += _gap;
            dc.drawText(x, top, _icons, "d", Graphics.TEXT_JUSTIFY_LEFT);
            x += dc.getTextWidthInPixels("d", _icons);
        }
        if (status.alarm) {
            dc.drawText(x + _gap, top, _icons, "a", Graphics.TEXT_JUSTIFY_LEFT);
        }
    }
}
