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
    // Bytes left free for everything else when a picture is created in the app's own memory
    private const MEMORY_RESERVE = 16384;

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

    function smooth(dc as Graphics.Dc) as Void {
        if (dc has :setAntiAlias) {
            dc.setAntiAlias(true);
        }
    }

    //! A screen-sized picture, or null when there is no memory for it.
    //! Without a graphics pool (before API 4.0.0) pictures share the app's memory, and running out of it
    //! cannot be caught, so check first.
    //! Keeping the BufferedBitmap itself, not its reference, stops the system from purging it.
    function createBuffer() as Graphics.BufferedBitmap? {
        var options = { :width => width, :height => height };
        try {
            if (Graphics has :createBufferedBitmap) {
                return Graphics.createBufferedBitmap(options).get() as Graphics.BufferedBitmap?;
            }
            if ((Graphics has :BufferedBitmap) && System.getSystemStats().freeMemory > width * height + MEMORY_RESERVE) {
                return new Graphics.BufferedBitmap(options);
            }
        } catch (e instanceof Lang.Exception) {
            return null;
        }
        return null;
    }
}
