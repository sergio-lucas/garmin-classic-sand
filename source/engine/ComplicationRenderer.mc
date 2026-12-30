import Toybox.ActivityMonitor;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

//! Draws the date and the battery or steps readout with its icon, using live system data.
class ComplicationRenderer {
    // Values of the Complication setting
    static const INFO_BATTERY = 0;
    static const INFO_STEPS = 1;
    static const INFO_HIDDEN = 2;

    private var _theme as Theme;
    private var _mode as Number;
    private var _infoColor as Number;
    private var _lineColor as Number;
    private var _dateColor as Number;
    private var _infoReach as Number;
    private var _dateFont as Graphics.FontType;
    private var _infoFont as Graphics.FontType;
    private var _icons as Graphics.FontType;
    private var _battery as BatteryReadout;
    private var _iconGap as Number;
    private var _dateX as Float;
    private var _infoX as Float;
    private var _infoY as Float;
    private var _cy as Float;
    private var _radius as Float;
    private var _lineX as Number;
    private var _lineWidth as Number;
    private var _lineY as Number;
    private var _boundsTop as Number;
    private var _dateText as String = "";
    private var _steps as String = "";
    //! The thousands, drawn before _steps with a small space between.
    private var _thousands as String = "";
    private var _minute as Number = -1;

    function initialize(profile as DeviceProfile, theme as Theme, mode as Number, infoColor as Number) {
        _theme = theme;
        _mode = mode;
        _infoColor = profile.ink(infoColor);
        _lineColor = profile.ink(theme.infoLine);
        _dateColor = profile.ink(theme.dateText);
        _infoReach = (0.30 * profile.radius).toNumber(); // half the width of the steps icon and five digits
        _iconGap = (theme.iconGap * profile.radius + 0.5).toNumber();
        _dateFont = WatchUi.loadResource(Rez.Fonts.DateFont) as Graphics.FontType;
        _infoFont = profile.infoFont;
        _icons = profile.icons;
        _battery = new BatteryReadout(_icons, _infoFont, _iconGap);
        var radius = profile.radius;
        _cy = profile.cy;
        _radius = radius;
        _dateX = profile.cx + theme.dateX * radius;
        _infoX = profile.cx;
        _infoY = profile.cy + theme.infoY * radius;
        _lineWidth = (theme.infoLineWidth * radius + 0.5).toNumber();
        _lineX = (profile.cx - _lineWidth / 2.0).toNumber();
        _boundsTop = (_infoY - theme.infoLineGap * radius).toNumber() - 1;
        _lineY = (_infoY + theme.infoLineGap * radius).toNumber() - 1;
    }

    //! Read the system values again on the next draw.
    function invalidate() as Void {
        _minute = -1;
    }

    function draw(dc as Graphics.Dc, minute as Number) as Void {
        update(minute);
        var align = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        if (_theme.showDate) {
            Paint.solid(dc, _dateColor);
            dc.drawText(_dateX, _cy, _dateFont, _dateText, align);
        }
        drawInfo(dc, minute);
    }

    //! The date opens the calendar, the lower display its own screen.
    function shortcutAt(point as Array<Number>) as Number? {
        if (_theme.showDate && Shortcuts.near(point, _dateX, _cy, 0.25 * _radius, 0.22 * _radius)) {
            return Shortcuts.CALENDAR;
        }
        if (_mode == INFO_HIDDEN || !Shortcuts.near(point, _infoX, _infoY, 0.35 * _radius, 0.16 * _radius)) {
            return null;
        }
        return (_mode == INFO_STEPS) ? Shortcuts.STEPS : Shortcuts.BATTERY;
    }

    //! Left, top, width and height of the lower display.
    function infoBounds() as Array<Number> {
        return [_infoX.toNumber() - _infoReach, _boundsTop, 2 * _infoReach, _lineY + 2 - _boundsTop] as Array<Number>;
    }

    //! The value with its icon, centered above the accent line.
    function drawInfo(dc as Graphics.Dc, minute as Number) as Void {
        if (_mode == INFO_HIDDEN) {
            return;
        }
        update(minute);
        Paint.solid(dc, _lineColor);
        dc.fillRectangle(_lineX, _lineY, _lineWidth, 2);
        Paint.solid(dc, _infoColor);
        var digitsTop = (_infoY - dc.getFontHeight(_infoFont) / 2.0 + 0.5).toNumber();
        var top = digitsTop - Paint.digitsBelowIcon(dc, _icons, _infoFont);
        if (_mode == INFO_BATTERY) {
            _battery.draw(dc, (_infoX - _battery.width(dc) / 2.0 + 0.5).toNumber(), top);
        } else {
            drawSteps(dc, top, digitsTop);
        }
    }

    private function drawSteps(dc as Graphics.Dc, top as Number, digitsTop as Number) as Void {
        var iconWidth = dc.getTextWidthInPixels("s", _icons) + _iconGap;
        var thousandsWidth = 0;
        if (_thousands.length() > 0) {
            thousandsWidth = dc.getTextWidthInPixels(_thousands, _infoFont) + _iconGap;
        }
        var width = iconWidth + thousandsWidth + dc.getTextWidthInPixels(_steps, _infoFont);
        var x = (_infoX - width / 2.0 + 0.5).toNumber();
        dc.drawText(x, top, _icons, "s", Graphics.TEXT_JUSTIFY_LEFT);
        x += iconWidth;
        if (_thousands.length() > 0) {
            dc.drawText(x, digitsTop, _infoFont, _thousands, Graphics.TEXT_JUSTIFY_LEFT);
        }
        dc.drawText(x + thousandsWidth, digitsTop, _infoFont, _steps, Graphics.TEXT_JUSTIFY_LEFT);
    }

    //! 8432 is shown as "8 432"
    private function setSteps(steps as Number?) as Void {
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
            _battery.refresh();
        } else if (_mode == INFO_STEPS) {
            setSteps(ActivityMonitor.getInfo().steps);
        }
    }
}
