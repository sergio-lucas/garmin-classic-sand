import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

//! Application entry point. All drawing lives in the engine.
class ClassicSandApp extends Application.AppBase {
    //! Shared by the face and the previews, so only one set of bitmaps is in memory.
    private var _engine as WatchFaceEngine;
    private var _menu as SettingsMenu? = null;

    function initialize() {
        AppBase.initialize();
        _engine = new WatchFaceEngine();
    }

    //! The state says whether Garmin's watch face editor started the face.
    function onStart(state as Dictionary?) as Void {
        NativeEditor.start(state);
        Config.invalidate();
    }

    //! Return the watch face view and the delegate that reports power budget problems.
    function getInitialView() {
        var view = new ClassicSandView(_engine);
        return [ view, NativeEditor.delegate(view) ];
    }

    //! The on-watch settings, opened from the system's watch face menu.
    function getSettingsView() {
        var menu = new SettingsMenu();
        _menu = menu;
        return [ menu, new SettingsMenuDelegate(menu, _engine) ];
    }

    //! Called when settings change in Garmin Connect or the Connect IQ app.
    function onSettingsChanged() as Void {
        Config.onPhoneChange();
        var menu = _menu;
        if (menu != null) {
            menu.refresh();
        }
        WatchUi.requestUpdate();
    }
}
