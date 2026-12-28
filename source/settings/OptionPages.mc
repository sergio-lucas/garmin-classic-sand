import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! The options of one setting, each shown as the real watch face. Nothing is stored before save().
class OptionPages {
    private var _setting as Number;
    private var _menu as SettingsMenu;
    private var _engine as WatchFaceEngine;
    private var _labels as Array<ResourceId>;
    private var _configs as Array<FaceConfig?>;

    function initialize(setting as Number, menu as SettingsMenu, engine as WatchFaceEngine) {
        _setting = setting;
        _menu = menu;
        _engine = engine;
        _labels = Settings.labels(setting);
        _configs = new [_labels.size()] as Array<FaceConfig?>;
    }

    function count() as Number {
        return _labels.size();
    }

    //! The page with the saved value.
    function startPage() as Number {
        var index = Settings.VALUES[_setting].indexOf(Config.current().get(_setting));
        return (index < 0) ? 0 : index;
    }

    function save(page as Number) as Void {
        Config.save(_setting, Settings.VALUES[_setting][page]);
        _menu.refresh();
    }

    function draw(dc as Graphics.Dc, page as Number) as Void {
        var config = _configs[page];
        if (config == null) {
            config = Config.current().with(_setting, Settings.VALUES[_setting][page]);
            _configs[page] = config;
        }
        _engine.drawPreview(dc, config, Settings.ALWAYS_ON[_setting]);
        drawLabel(dc, WatchUi.loadResource(_labels[page]) as String);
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

//! One full-screen page.
class OptionView extends WatchUi.View {
    private var _pages as OptionPages;
    private var _page as Number;

    function initialize(pages as OptionPages, page as Number) {
        View.initialize();
        _pages = pages;
        _page = page;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        _pages.draw(dc, _page);
    }
}

//! START or a tap stores the option. BACK leaves without storing anything.
class OptionDelegate extends WatchUi.BehaviorDelegate {
    protected var _pages as OptionPages;
    protected var _page as Number;

    function initialize(pages as OptionPages, page as Number) {
        BehaviorDelegate.initialize();
        _pages = pages;
        _page = page;
    }

    function onSelect() as Boolean {
        _pages.save(_page);
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }

    function onBack() as Boolean {
        WatchUi.popView(WatchUi.SLIDE_RIGHT);
        return true;
    }
}
