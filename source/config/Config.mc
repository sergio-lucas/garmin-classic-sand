import Toybox.Application;
import Toybox.Lang;

//! The only source of option values. Drawing code gets a FaceConfig and never asks where it came from.
//!
//! Priority, highest first:
//!   1. Garmin's watch face editor, for the settings it covers (NativeEditor.values()).
//!   2. Application.Properties: the on-watch menu and Garmin Connect.
//!   3. The default from generated/Settings.mc, for a missing or invalid value.
//! A change made on the phone while the face runs is copied into the editor's configuration, so the
//! latest change wins on every watch.
module Config {
    var _current as FaceConfig? = null;
    //! Property values at the last load, to find out what the phone changed.
    var _stored as Array<Number or Boolean>? = null;

    //! The saved configuration. The same object is returned until something changes.
    function current() as FaceConfig {
        var config = _current;
        if (config == null) {
            config = load();
            _current = config;
        }
        return config;
    }

    //! Read everything again on the next current().
    function invalidate() as Void {
        _current = null;
    }

    //! Store one confirmed choice.
    function save(setting as Number, value as Number or Boolean) as Void {
        if (setting == Settings.RESTORE_DEFAULTS) {
            restoreDefaults();
        } else {
            Application.Properties.setValue(Settings.KEYS[setting], value);
            var change = new [Settings.COUNT] as Array<Number or Boolean or Null>;
            change[setting] = value;
            NativeEditor.write(change);
        }
        invalidate();
    }

    //! Garmin Connect changed the properties while the face was running.
    function onPhoneChange() as Void {
        var before = _stored;
        var after = readProperties();
        if (before != null && !(after[Settings.RESTORE_DEFAULTS] as Boolean)) {
            var change = new [Settings.COUNT] as Array<Number or Boolean or Null>;
            for (var i = 0; i < Settings.COUNT; i++) {
                if (!(after[i] as Object).equals(before[i])) {
                    change[i] = after[i];
                }
            }
            NativeEditor.write(change);
        }
        invalidate();
        current(); // carries out "restore defaults" now, not at the next draw
    }

    //! False for settings that do nothing on this watch or that belong to Garmin's editor.
    function inMenu(setting as Number) as Boolean {
        if (Settings.ALWAYS_ON[setting] && !Device.burnInProtection()) {
            return false;
        }
        return !NativeEditor.covers(setting);
    }

    function load() as FaceConfig {
        var values = readProperties();
        if (values[Settings.RESTORE_DEFAULTS] as Boolean) {
            restoreDefaults();
            values = readProperties();
        }
        _stored = values;
        var config = new FaceConfig(values);
        var edited = NativeEditor.values();
        if (edited != null) {
            for (var i = 0; i < Settings.COUNT; i++) {
                var value = edited[i];
                if (value != null && Settings.VALUES[i].indexOf(value) >= 0) {
                    config = config.with(i, value);
                }
            }
        }
        return config;
    }

    function restoreDefaults() as Void {
        var change = new [Settings.COUNT] as Array<Number or Boolean or Null>;
        for (var i = 0; i < Settings.COUNT; i++) {
            Application.Properties.setValue(Settings.KEYS[i], Settings.DEFAULTS[i]);
            change[i] = Settings.DEFAULTS[i];
        }
        NativeEditor.write(change);
    }

    function readProperties() as Array<Number or Boolean> {
        var values = new [Settings.COUNT] as Array<Number or Boolean>;
        for (var i = 0; i < Settings.COUNT; i++) {
            values[i] = validated(i, read(Settings.KEYS[i]));
        }
        return values;
    }

    function read(key as String) as Object? {
        try {
            return Application.Properties.getValue(key);
        } catch (e instanceof Lang.Exception) {
            return null;
        }
    }

    //! The value if it is one of the setting's options, otherwise the default.
    //! Garmin Connect can deliver numbers as strings, so those are converted first.
    function validated(setting as Number, value as Object?) as Number or Boolean {
        var standard = Settings.DEFAULTS[setting];
        if (standard instanceof Lang.Boolean) {
            return (value instanceof Lang.Boolean) ? value : standard;
        }
        if (value instanceof Lang.String) {
            value = value.toNumber();
        }
        if (value instanceof Lang.Number && Settings.VALUES[setting].indexOf(value) >= 0) {
            return value;
        }
        return standard;
    }
}
