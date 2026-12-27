import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

//! Application entry point. All drawing lives in the engine.
class ClassicSandApp extends Application.AppBase {
    private var _view as ClassicSandView?;

    function initialize() {
        AppBase.initialize();
    }

    //! Return the watch face view and the delegate that reports power budget problems.
    function getInitialView() {
        var view = new ClassicSandView();
        _view = view;
        return [ view, new ClassicSandDelegate(view) ];
    }

    //! Called when settings change in Garmin Connect or the Connect IQ app.
    function onSettingsChanged() as Void {
        var view = _view;
        if (view != null) {
            view.reloadSettings();
        }
        WatchUi.requestUpdate();
    }
}
