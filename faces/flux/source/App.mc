//! Application entry point, named in manifest.xml.
class FluxApp extends BaseApp {
    function initialize() {
        BaseApp.initialize(new FluxComposition());
    }
}
