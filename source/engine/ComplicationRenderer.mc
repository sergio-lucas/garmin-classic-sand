import Toybox.ActivityMonitor;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

//! Draws the date and the battery or steps readout, using live system data.
class ComplicationRenderer {
    // Values of the Complication setting
    static const INFO_BATTERY = 0;
    static const INFO_STEPS = 1;
    static const INFO_HIDDEN = 2;

    private var _theme as Theme;
    private var _mode as Number;
    private var _infoColor as Number;
    private var _infoReach as Number;
    private var _dateFont as Graphics.FontType;
    private var _infoFont as Graphics.FontType;
    private var _dateX as Float;
    private var _infoX as Float;
    private var _infoY as Float;
    private var _cy as Float;
    private var _lineX as Number;
    private var _lineWidth as Number;
    private var _lineTop as Number;
    private var _lineBottom as Number;
    private var _dateText as String = "";
    private var _infoText as String = "";
    private var _minute as Number = -1;

    function initialize(profile as DeviceProfile, theme as Theme, mode as Number, infoColor as Number) {
        _theme = theme;
        _mode = mode;
        _infoColor = infoColor;
        _infoReach = (0.17 * profile.radius).toNumber(); // half the width of a five-digit step count
        _dateFont = WatchUi.loadResource(Rez.Fonts.DateFont) as Graphics.FontType;
        _infoFont = WatchUi.loadResource(Rez.Fonts.InfoFont) as Graphics.FontType;
        var radius = profile.radius;
        _cy = profile.cy;
        _dateX = profile.cx + theme.dateX * radius;
        _infoX = profile.cx;
        _infoY = profile.cy + theme.infoY * radius;
        _lineWidth = (theme.infoLineWidth * radius + 0.5).toNumber();
        _lineX = (profile.cx - _lineWidth / 2.0).toNumber();
        _lineTop = (_infoY - theme.infoLineGap * radius).toNumber() - 1;
        _lineBottom = (_infoY + theme.infoLineGap * radius).toNumber() - 1;
    }

    //! Read the system values again on the next draw.
    function invalidate() as Void {
        _minute = -1;
    }

    function draw(dc as Graphics.Dc, minute as Number) as Void {
        update(minute);
        var align = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        if (_theme.showDate) {
            Paint.solid(dc, _theme.dateText);
            dc.drawText(_dateX, _cy, _dateFont, _dateText, align);
        }
        drawInfo(dc, minute);
    }

    //! Left, top, width and height of the lower display.
    function infoBounds() as Array<Number> {
        return [_infoX.toNumber() - _infoReach, _lineTop, 2 * _infoReach, _lineBottom + 2 - _lineTop] as Array<Number>;
    }

    function drawInfo(dc as Graphics.Dc, minute as Number) as Void {
        update(minute);
        var align = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        if (_mode != INFO_HIDDEN) {
            Paint.solid(dc, _theme.infoLine);
            dc.fillRectangle(_lineX, _lineTop, _lineWidth, 2);
            dc.fillRectangle(_lineX, _lineBottom, _lineWidth, 2);
            Paint.solid(dc, _infoColor);
            dc.drawText(_infoX, _infoY, _infoFont, _infoText, align);
        }
    }

    private function update(minute as Number) as Void {
        if (minute != _minute) {
            _minute = minute;
            refresh();
        }
    }

    //! Runs at most once a minute, so drawing every second does not poll the sensors.
    private function refresh() as Void {
        if (_theme.showDate) {
            var today = Gregorian.info(Time.now(), Time.FORMAT_SHORT);
            _dateText = (today.day as Number).format("%02d");
        }
        if (_mode == INFO_BATTERY) {
            _infoText = (System.getSystemStats().battery + 0.5).toNumber().format("%d") + "%";
        } else if (_mode == INFO_STEPS) {
            var steps = ActivityMonitor.getInfo().steps;
            _infoText = (steps == null) ? "--" : steps.format("%d");
        }
    }
}
