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
    // Fonts that several renderers draw with, so there is only one copy in memory
    var icons as Graphics.FontType;
    var infoFont as Graphics.FontType;

    function initialize(dc as Graphics.Dc) {
        width = dc.getWidth();
        height = dc.getHeight();
        cx = width / 2.0;
        cy = height / 2.0;
        radius = (width < height ? width : height) / 2.0;

        icons = WatchUi.loadResource(Rez.Fonts.IconFont) as Graphics.FontType;
        infoFont = WatchUi.loadResource(Rez.Fonts.InfoFont) as Graphics.FontType;

        burnInProtection = Device.burnInProtection();
        partialUpdates = !burnInProtection && (WatchUi.WatchFace has :onPartialUpdate);
        // Avoid translucent shadow passes on limited-palette displays.
        Paint.alphaSupported = !partialUpdates && (Graphics.Dc has :setFill) && (Graphics.Dc has :setStroke);
    }

    //! The color to draw with. On 64-color screens soft tones get a clearer one, and a very dark tint,
    //! which would turn maroon or navy, becomes black, like on the dial.
    function ink(color as Number) as Number {
        if (!partialUpdates) {
            return color;
        }
        return ((color & 0xC0C0C0) == 0) ? 0x000000 : Themes.mipColor(color);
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
