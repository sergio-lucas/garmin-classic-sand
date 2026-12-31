//! Application entry point, named in manifest.xml.
class ClassicSandApp extends BaseApp {
    function initialize() {
        BaseApp.initialize(new ClassicSandComposition());
    }
}
