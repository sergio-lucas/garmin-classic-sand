import Toybox.Application;
import Toybox.Application.WatchFaceConfig;
import Toybox.Complications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! Garmin's on-watch editor (API 5.1.0). Built only for watches that have it; see monkey.jungle.
//! It knows a style, one data slot, a data color and an accent color. This module translates those
//! to the settings Theme + HandStyle, Complication, DataColor and SecondsColor, and back.
module NativeEditor {
    var _editing as Boolean = false;
    //! The configuration being edited; null means the active one.
    var _configId as WatchFaceConfig.Id? = null;

    //! Call from AppBase.onStart(), before anything reads the configuration.
    function start(state as Dictionary?) as Void {
        _editing = false;
        _configId = null;
        if (state != null) {
            var launched = state.get(:launchedFromWatchFaceSettingsEditor) as Boolean?;
            _editing = launched != null && launched;
            _configId = state.get(:configId) as WatchFaceConfig.Id?;
        }
    }

    function editing() as Boolean {
        return _editing;
    }

    function edited(configId as WatchFaceConfig.Id?) as Void {
        if (configId != null) {
            _configId = configId;
        }
        Config.invalidate();
    }

    //! Null when the firmware has no editor or no configuration exists yet.
    function settings() as WatchFaceConfig.Settings? {
        if (!(Application has :WatchFaceConfig)) {
            return null;
        }
        return WatchFaceConfig.getSettings(_configId);
    }

    function covers(setting as Number) as Boolean {
        return Settings.EDITOR[setting] && settings() != null;
    }

    //! One value per setting; null where the editor has nothing to say.
    function values() as Array<Number or Boolean or Null>? {
        var source = settings();
        if (source == null) {
            return null;
        }
        var result = new [Settings.COUNT] as Array<Number or Boolean or Null>;
        var style = source.styleId;
        if (style != null && style >= 0) {
            result[Settings.THEME] = style / EditorTable.HANDS;
            result[Settings.HAND_STYLE] = style % EditorTable.HANDS + 1;
        }
        result[Settings.DATA_COLOR] = toSetting(source.complicationColor, EditorTable.DATA_DEFAULT);
        result[Settings.SECONDS_COLOR] = toSetting(source.accentColor, EditorTable.ACCENT_DEFAULT);
        var slot = findSlot(source);
        if (slot != null) {
            result[Settings.COMPLICATION] = toInfo(slot.complicationId);
        }
        return result;
    }

    //! Copy changed settings into the active configuration. Null entries stay as they are.
    function write(change as Array<Number or Boolean or Null>) as Void {
        var target = _editing ? null : settings();
        if (target == null) {
            return; // no editor, or the editor itself is in charge right now
        }
        var touched = false;
        var theme = change[Settings.THEME] as Number?;
        var hands = change[Settings.HAND_STYLE] as Number?;
        if (theme != null || hands != null) {
            var style = target.styleId;
            if (style == null) {
                style = 0;
            }
            if (theme == null) {
                theme = style / EditorTable.HANDS;
            }
            var index = style % EditorTable.HANDS;
            if (hands != null) {
                index = (hands > 0) ? hands - 1 : EditorTable.OWN_HANDS[theme];
            }
            target.styleId = theme * EditorTable.HANDS + index;
            touched = true;
        }
        var data = change[Settings.DATA_COLOR] as Number?;
        var dataColor = target.complicationColor;
        if (data != null && dataColor != null) {
            dataColor.color = (data < 0) ? EditorTable.DATA_DEFAULT : data;
            touched = true;
        }
        var accent = change[Settings.SECONDS_COLOR] as Number?;
        var accentColor = target.accentColor;
        if (accent != null && accentColor != null) {
            accentColor.color = (accent < 0) ? EditorTable.ACCENT_DEFAULT : accent;
            touched = true;
        }
        var info = change[Settings.COMPLICATION] as Number?;
        var slot = findSlot(target);
        if (info != null && slot != null) {
            slot.complicationId = toComplication(info);
            touched = true;
        }
        if (touched) {
            try {
                WatchFaceConfig.setSettings(_configId, target);
            } catch (e instanceof Lang.Exception) {
                // The editor refused the value, so it keeps its own.
                Config.invalidate();
            }
        }
    }

    function delegate(view as BaseWatchFace) as FaceDelegate {
        return new EditorDelegate(view);
    }

    function findSlot(source as WatchFaceConfig.Settings) as WatchFaceConfig.ComplicationRef? {
        var slots = source.complicationSettings;
        if (slots != null) {
            for (var i = 0; i < slots.size(); i++) {
                var slot = slots[i];
                if (slot != null && slot.uniqueIdentifier == EditorTable.SLOT) {
                    return slot;
                }
            }
        }
        return null;
    }

    //! The first editor color stands for "theme default".
    function toSetting(source as WatchFaceConfig.Color?, standard as Number) as Number? {
        var color = (source == null) ? null : source.color;
        if (color == null) {
            return null;
        }
        var value = (color as Number) & 0xFFFFFF;
        return (value == standard) ? -1 : value;
    }

    //! An empty slot hides the lower display. An unknown type leaves the stored setting in charge.
    function toInfo(id as Complications.Id?) as Number? {
        if (id == null) {
            return LowerDisplay.HIDDEN;
        }
        var type = id.getType();
        if (type == Complications.COMPLICATION_TYPE_BATTERY) {
            return LowerDisplay.BATTERY;
        }
        return (type == Complications.COMPLICATION_TYPE_STEPS) ? LowerDisplay.STEPS : null;
    }

    function toComplication(info as Number) as Complications.Id? {
        if (info == LowerDisplay.HIDDEN) {
            return null;
        }
        return new Complications.Id(info == LowerDisplay.STEPS
            ? Complications.COMPLICATION_TYPE_STEPS : Complications.COMPLICATION_TYPE_BATTERY);
    }
}

//! Talks to the editor: slot selection by touch, the highlighted slot, and live changes.
class EditorDelegate extends FaceDelegate {
    function initialize(view as BaseWatchFace) {
        FaceDelegate.initialize(view);
    }

    private function face() as ClassicSandComposition {
        return _composition as ClassicSandComposition;
    }

    function onTap(clickEvent as WatchUi.ClickEvent) as Boolean {
        if (!NativeEditor.editing()) {
            return false;
        }
        var area = face().infoBounds();
        var point = clickEvent.getCoordinates();
        if (area == null || point[0] < area[0] || point[1] < area[1]
                || point[0] > area[0] + area[2] || point[1] > area[1] + area[3]) {
            return false;
        }
        setSelectedComplication(EditorTable.SLOT);
        return true;
    }

    function getComplicationDrawable(complication as WatchFaceConfig.ComplicationRef) as WatchUi.Drawable or WatchUi.ComplicationDrawableRef or Null {
        var area = face().infoBounds();
        if (area == null || complication.uniqueIdentifier != EditorTable.SLOT) {
            return null;
        }
        return new SlotDrawable(face(), area);
    }

    function onWatchFaceConfigEdited(options as { :configId as WatchFaceConfig.Id, :type as WatchUi.WatchFaceConfigType?, :committed as Boolean }) as Void {
        NativeEditor.edited(options.get(:configId) as WatchFaceConfig.Id?);
        WatchUi.requestUpdate();
    }
}

//! The lower display on its own, for the editor to animate.
class SlotDrawable extends WatchUi.Drawable {
    private var _face as ClassicSandComposition;

    function initialize(face as ClassicSandComposition, area as Array<Number>) {
        Drawable.initialize({ :identifier => "InfoSlot", :locX => area[0], :locY => area[1], :width => area[2], :height => area[3] });
        _face = face;
    }

    function draw(dc as Graphics.Dc) as Void {
        _face.drawInfo(dc);
    }
}
