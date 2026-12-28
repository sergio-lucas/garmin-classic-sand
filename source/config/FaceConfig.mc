import Toybox.Lang;

//! One complete set of option values. Never changes after creation, so a preview cannot leak into
//! the saved state. Indexes come from generated/Settings.mc.
class FaceConfig {
    //! Stored in the color settings to mean "use the theme's color".
    const THEME_COLOR = -1;

    private var _values as Array<Number or Boolean>;

    function initialize(values as Array<Number or Boolean>) {
        _values = values;
    }

    function get(setting as Number) as Number or Boolean {
        return _values[setting];
    }

    function number(setting as Number) as Number {
        return _values[setting] as Number;
    }

    function flag(setting as Number) as Boolean {
        return _values[setting] as Boolean;
    }

    //! The chosen color, or the theme's color if the user has not picked one.
    function colorOr(setting as Number, themeColor as Number) as Number {
        var value = number(setting);
        return (value == THEME_COLOR) ? themeColor : (value & 0xFFFFFF);
    }

    //! A copy with one value replaced. "Restore defaults" replaces all of them.
    function with(setting as Number, value as Number or Boolean) as FaceConfig {
        var source = (setting == Settings.RESTORE_DEFAULTS) ? Settings.DEFAULTS : _values;
        var copy = new [source.size()] as Array<Number or Boolean>;
        for (var i = 0; i < source.size(); i++) {
            copy[i] = source[i];
        }
        if (setting != Settings.RESTORE_DEFAULTS) {
            copy[setting] = value;
        }
        return new FaceConfig(copy);
    }
}
