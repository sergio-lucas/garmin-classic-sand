import Toybox.Lang;

//! Watches without Garmin's watch face editor. A face with one has its own module of this name in source-editor/.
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

    function delegate(view as BaseWatchFace) as FaceDelegate {
        return new FaceDelegate(view);
    }
}
