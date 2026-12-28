import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! The options of one setting, each shown as the real watch face. Nothing is stored before save().
class OptionPages {
    // Degrees, counterclockwise from 3 o'clock
    private const ARC_TOP = 148;
    private const ARC_LENGTH = 64;

    private var _setting as Number;
    private var _menu as SettingsMenu;
    private var _engine as WatchFaceEngine;
    private var _labels as Array<ResourceId>;
    private var _configs as Array<FaceConfig?>;
    private var _page as Number;

    function initialize(setting as Number, menu as SettingsMenu, engine as WatchFaceEngine) {
        _setting = setting;
        _menu = menu;
        _engine = engine;
        _labels = Settings.labels(setting);
        _configs = new [_labels.size()] as Array<FaceConfig?>;
        var saved = Settings.VALUES[setting].indexOf(Config.current().get(setting));
        _page = (saved < 0) ? 0 : saved;
    }

    //! Go to another option, from the last one back to the first.
    function move(step as Number) as Void {
        _page = (_page + step + _labels.size()) % _labels.size();
        WatchUi.requestUpdate();
    }

    function save() as Void {
        Config.save(_setting, Settings.VALUES[_setting][_page]);
        _menu.refresh();
    }

    function draw(dc as Graphics.Dc) as Void {
        var config = _configs[_page];
        if (config == null) {
            config = Config.current().with(_setting, Settings.VALUES[_setting][_page]);
            _configs[_page] = config;
        }
        _engine.drawPreview(dc, config, Settings.ALWAYS_ON[_setting]);
        drawPosition(dc);
        drawLabel(dc, WatchUi.loadResource(_labels[_page]) as String);
    }

    //! Which option of how many, as an arc beside the UP and DOWN buttons, like in Garmin's own menus.
    private function drawPosition(dc as Graphics.Dc) as Void {
        var count = _labels.size();
        if (count < 2) {
            return;
        }
        var center = dc.getWidth() / 2;
        var radius = center * 95 / 100;
        var length = ARC_LENGTH / count;
        var start = ARC_TOP + _page * ARC_LENGTH / count;
        Paint.solid(dc, 0x000000);
        dc.setPenWidth(center * 6 / 100);
        dc.drawArc(center, center, radius, Graphics.ARC_COUNTER_CLOCKWISE, ARC_TOP - 1, ARC_TOP + ARC_LENGTH + 1);
        Paint.solid(dc, 0xFFFFFF);
        dc.setPenWidth(center * 3 / 100);
        dc.drawArc(center, center, radius, Graphics.ARC_COUNTER_CLOCKWISE, start, start + length);
        dc.setPenWidth(1);
    }

    //! The option's name on a dark plate, below the lower display.
    private function drawLabel(dc as Graphics.Dc, text as String) as Void {
        var radius = dc.getWidth() / 2;
        var font = Graphics.FONT_TINY;
        if (dc.getTextWidthInPixels(text, font) > radius * 13 / 10) {
            font = Graphics.FONT_XTINY;
        }
        var height = dc.getFontHeight(font) + 4;
        var width = dc.getTextWidthInPixels(text, font) + height;
        var y = dc.getHeight() / 2 + radius * 66 / 100;
        Paint.solid(dc, 0x000000);
        dc.fillRoundedRectangle(radius - width / 2, y - height / 2, width, height, height / 2);
        Paint.solid(dc, 0xFFFFFF);
        dc.drawText(radius, y, font, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

//! The preview stays on one screen and only its option changes, so the parts of the face that the
//! setting does not touch stand still.
class OptionView extends WatchUi.View {
    private var _pages as OptionPages;

    function initialize(pages as OptionPages) {
        View.initialize();
        _pages = pages;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        _pages.draw(dc);
    }
}

//! UP and DOWN or a vertical swipe change the option. START or a tap stores it. BACK leaves without
//! storing anything.
class OptionDelegate extends WatchUi.BehaviorDelegate {
    private var _pages as OptionPages;

    function initialize(pages as OptionPages) {
        BehaviorDelegate.initialize();
        _pages = pages;
    }

    function onNextPage() as Boolean {
        _pages.move(1);
        return true;
    }

    function onPreviousPage() as Boolean {
        _pages.move(-1);
        return true;
    }

    function onSelect() as Boolean {
        _pages.save();
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }

    function onBack() as Boolean {
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }
}
