import Toybox.Lang;
import Toybox.WatchUi;

//! Every setting that applies to this watch, with its current value underneath.
class SettingsMenu extends WatchUi.Menu2 {
    function initialize() {
        Menu2.initialize({ :title => Rez.Strings.SettingsTitle });
        for (var i = 0; i < Settings.COUNT; i++) {
            if (Config.inMenu(i)) {
                addItem(new WatchUi.MenuItem(rowTitle(i), valueLabel(i), i, null));
            }
        }
    }

    //! Show the saved values again after a change.
    function refresh() as Void {
        for (var i = 0; i < Settings.COUNT; i++) {
            var index = findItemById(i);
            var item = (index < 0) ? null : getItem(index);
            if (item != null) {
                item.setSubLabel(valueLabel(i));
            }
        }
    }

    private function rowTitle(setting as Number) as ResourceId {
        // The phone's title says "when saved", which means nothing on the watch
        return (setting == Settings.RESTORE_DEFAULTS) ? Settings.labels(setting)[0] : Settings.title(setting);
    }

    private function valueLabel(setting as Number) as ResourceId? {
        if (setting == Settings.RESTORE_DEFAULTS) {
            return null; // an action, not a value
        }
        var index = Settings.VALUES[setting].indexOf(Config.current().get(setting));
        return Settings.labels(setting)[index];
    }
}

//! Opens the full-screen previews of the selected setting.
class SettingsMenuDelegate extends WatchUi.Menu2InputDelegate {
    private var _menu as SettingsMenu;
    private var _composition as BaseComposition;

    function initialize(menu as SettingsMenu, composition as BaseComposition) {
        Menu2InputDelegate.initialize();
        _menu = menu;
        _composition = composition;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var pages = new OptionPages(item.getId() as Number, _menu, _composition);
        WatchUi.pushView(new OptionView(pages), new OptionDelegate(pages), WatchUi.SLIDE_LEFT);
    }
}
