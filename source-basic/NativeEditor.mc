import Toybox.Lang;

//! Watches without Garmin's watch face editor. source-editor/ has the real one.
module NativeEditor {
    function start(state as Dictionary?) as Void {
    }

    function editing() as Boolean {
        return false;
    }

    function covers(setting as Number) as Boolean {
        return false;
    }

    function values() as Array<Number or Boolean or Null>? {
        return null;
    }

    function write(change as Array<Number or Boolean or Null>) as Void {
    }

    function delegate(view as ClassicSandView) as ClassicSandDelegate {
        return new ClassicSandDelegate(view);
    }
}
