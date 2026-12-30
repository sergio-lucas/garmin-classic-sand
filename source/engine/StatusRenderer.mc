import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

//! Replaces the dial's logo with a row: battery and percentage, then the active status icons.
//! The logo is part of the dial bitmap, so a small piece of plain dial covers it first.
class StatusRenderer {
    // Values of the UpperDisplay setting
    static const LOGO = 0;
    static const STATUS = 1;

    private var _plate as Graphics.BitmapType;
    private var _plateX as Number;
    private var _plateY as Number;
    private var _icons as Graphics.FontType;
    private var _battery as BatteryReadout;
    private var _cx as Float;
    private var _y as Float;
    private var _gap as Number;
    private var _radius as Float;
    private var _color as Number;
    private var _lineColor as Number;
    private var _doNotDisturb as Boolean = false;
    private var _alarm as Boolean = false;
    private var _minute as Number = -1;

    //! @param color Digits and icons share it, so they always match.
    function initialize(profile as DeviceProfile, theme as Theme, color as Number) {
        _plate = WatchUi.loadResource(theme.plate as ResourceId) as Graphics.BitmapType;
        _icons = profile.icons;
        _cx = profile.cx;
        _radius = profile.radius;
        _y = profile.cy + theme.statusY * profile.radius;
        _plateX = (profile.width - _plate.getWidth()) / 2;
        _plateY = (_y + 0.5).toNumber() - _plate.getHeight() / 2;
        _gap = (theme.iconGap * profile.radius + 0.5).toNumber();
        _battery = new BatteryReadout(_icons, profile.infoFont, _gap);
        _color = profile.ink(color);
        _lineColor = profile.ink(theme.infoLine);
    }

    //! Read the system values again on the next draw.
    function invalidate() as Void {
        _minute = -1;
    }

    function covers(point as Array<Number>) as Boolean {
        return Shortcuts.near(point, _cx, _y, 0.35 * _radius, 0.16 * _radius);
    }

    function draw(dc as Graphics.Dc, minute as Number) as Void {
        if (minute != _minute) {
            _minute = minute;
            refresh();
        }
        dc.drawBitmap(_plateX, _plateY, _plate);

        var batteryWidth = _battery.width(dc);
        var width = batteryWidth;
        if (_doNotDisturb || _alarm) {
            width += 3 * _gap + 2; // the separator with space around it
        }
        if (_doNotDisturb) {
            width += _gap + dc.getTextWidthInPixels("d", _icons);
        }
        if (_alarm) {
            width += _gap + dc.getTextWidthInPixels("a", _icons);
        }
        var x = (_cx - width / 2.0 + 0.5).toNumber();
        var top = (_y - dc.getFontHeight(_icons) / 2.0 + 0.5).toNumber();

        Paint.solid(dc, _color);
        _battery.draw(dc, x, top);
        x += batteryWidth;
        if (_doNotDisturb || _alarm) {
            x += 2 * _gap;
            Paint.solid(dc, _lineColor);
            dc.drawText(x, top, _icons, "i", Graphics.TEXT_JUSTIFY_LEFT);
            x += 2 + _gap;
            Paint.solid(dc, _color);
        }
        if (_doNotDisturb) {
            x += _gap;
            dc.drawText(x, top, _icons, "d", Graphics.TEXT_JUSTIFY_LEFT);
            x += dc.getTextWidthInPixels("d", _icons);
        }
        if (_alarm) {
            dc.drawText(x + _gap, top, _icons, "a", Graphics.TEXT_JUSTIFY_LEFT);
        }
    }

    //! Runs at most once a minute, and after the face is shown again.
    private function refresh() as Void {
        _battery.refresh();
        var device = System.getDeviceSettings();
        _doNotDisturb = (device has :doNotDisturb) && device.doNotDisturb;
        _alarm = device.alarmCount > 0;
    }
}
