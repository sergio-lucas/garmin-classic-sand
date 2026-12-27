import Toybox.Application;
import Toybox.Lang;

//! Reads the user's settings and falls back to the defaults for missing or invalid values.
//! The keys and defaults come from generated/Themes.mc.
class SettingsManager {
    //! Stored in the color settings to mean "use the theme's color".
    const THEME_COLOR = -1;

    var theme as Number = 0;
    var handStyle as Number = 0;
    var markerStyle as Number = 0;
    var showSeconds as Boolean = true;
    var secondsColor as Number = THEME_COLOR;
    var lumeColor as Number = THEME_COLOR;
    var complication as Number = 0;
    var aodColor as Number = THEME_COLOR;
    var aodBrightness as Number = 100;

    function initialize() {
    }

    function load() as Void {
        if (flag("RestoreDefaults")) {
            restoreDefaults();
        }
        theme = choice("Theme", Themes.COUNT);
        handStyle = choice("HandStyle", Themes.HAND_STYLE_COUNT + 1);
        markerStyle = choice("MarkerStyle", Themes.MARKER_STYLE_COUNT);
        complication = choice("Complication", 3);
        showSeconds = flag("ShowSeconds");
        secondsColor = number("SecondsColor");
        lumeColor = number("LumeColor");
        aodColor = number("AodColor");
        aodBrightness = number("AodBrightness");
        if (aodBrightness < 20 || aodBrightness > 100) {
            aodBrightness = 100;
        }
    }

    //! The chosen color, or the theme's color if the user has not picked one.
    function colorOr(value as Number, themeColor as Number) as Number {
        return (value == THEME_COLOR) ? themeColor : (value & 0xFFFFFF);
    }

    private function restoreDefaults() as Void {
        var keys = SettingDefaults.KEYS;
        for (var i = 0; i < keys.size(); i++) {
            Application.Properties.setValue(keys[i], SettingDefaults.VALUES[i]);
        }
    }

    private function read(key as String) as Object? {
        try {
            return Application.Properties.getValue(key);
        } catch (e instanceof Lang.Exception) {
            return null;
        }
    }

    private function fallback(key as String) as Object? {
        var index = SettingDefaults.KEYS.indexOf(key);
        return (index < 0) ? null : SettingDefaults.VALUES[index];
    }

    //! Garmin Connect can deliver numbers as strings, so convert where possible.
    private function number(key as String) as Number {
        var value = read(key);
        if (value instanceof Lang.String) {
            value = value.toNumber();
        }
        if (value instanceof Lang.Number) {
            return value;
        }
        var standard = fallback(key);
        return (standard instanceof Lang.Number) ? standard : 0;
    }

    private function choice(key as String, count as Number) as Number {
        var value = number(key);
        return (value < 0 || value >= count) ? 0 : value;
    }

    private function flag(key as String) as Boolean {
        var value = read(key);
        if (!(value instanceof Lang.Boolean)) {
            value = fallback(key);
        }
        return (value instanceof Lang.Boolean) ? value : false;
    }
}
