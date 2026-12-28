import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

module Device {
    //! True on AMOLED watches that limit always-on drawing.
    function burnInProtection() as Boolean {
        var device = System.getDeviceSettings();
        return (device has :requiresBurnInProtection) ? device.requiresBurnInProtection : false;
    }
}

//! What the current watch can do, measured once at layout time.
class DeviceProfile {
    var width as Number;
    var height as Number;
    var cx as Float;
    var cy as Float;
    var radius as Float;
    //! True on AMOLED watches that limit always-on drawing.
    var burnInProtection as Boolean = false;
    //! True on MIP watches that call onPartialUpdate().
    var partialUpdates as Boolean = false;

    function initialize(dc as Graphics.Dc) {
        width = dc.getWidth();
        height = dc.getHeight();
        cx = width / 2.0;
        cy = height / 2.0;
        radius = (width < height ? width : height) / 2.0;

        burnInProtection = Device.burnInProtection();
        partialUpdates = !burnInProtection && (WatchUi.WatchFace has :onPartialUpdate);
        // Avoid translucent shadow passes on limited-palette displays.
        Paint.alphaSupported = !partialUpdates && (Graphics.Dc has :setFill) && (Graphics.Dc has :setStroke);
    }

    //! On 64-color screens a very dark tint would turn maroon or navy, so use black, like the dial does.
    function ink(color as Number) as Number {
        return (partialUpdates && (color & 0xC0C0C0) == 0) ? 0x000000 : color;
    }

    function smooth(dc as Graphics.Dc) as Void {
        if (dc has :setAntiAlias) {
            dc.setAntiAlias(true);
        }
    }
}
