import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! A value with its icon inside a ring that shows the progress, on a dark disc. Takes GaugeData.
class GaugeRenderer extends WidgetRenderer {
    private var _radius as Float;
    private var _fonts as GaugeFonts;
    private var _artwork as Artwork;
    private var _icon as String;
    private var _textColor as Number;
    private var _color as Number;
    private var _trackColor as Number;

    //! @param icon Glyph of the icon font.
    function initialize(radius as Float, fonts as GaugeFonts, artwork as Artwork, icon as String, textColor as Number, color as Number, trackColor as Number) {
        WidgetRenderer.initialize();
        _radius = radius;
        _fonts = fonts;
        _artwork = artwork;
        _icon = icon;
        _textColor = textColor;
        _color = color;
        _trackColor = trackColor;
    }

    function draw(dc as Graphics.Dc, bounds as Bounds, value as Object?) as Void {
        if (value == null) {
            return;
        }
        var data = value as GaugeData;
        var cx = (bounds.cx + 0.5).toNumber();
        var cy = (bounds.cy + 0.5).toNumber();
        var well = _artwork.well;
        dc.drawBitmap(cx - well.getWidth() / 2, cy - well.getHeight() / 2, well);
        var ring = _artwork.ring;
        ring.draw(dc, cx, cy, (data.fraction() * ring.SWEEP + 0.5).toNumber(), _color, _trackColor);

        var number = data.value;
        var text = (number == null) ? "--" : number.format("%d");
        var font = _fonts.large;
        if (dc.getTextWidthInPixels(text, font) > Layout.VALUE_WIDTH * _radius) {
            font = _fonts.small;
        }
        Paint.solid(dc, _textColor);
        label(dc, bounds, Layout.VALUE_DY, font, text);
        label(dc, bounds, Layout.ICON_DY, _fonts.icons, _icon);
    }

    private function label(dc as Graphics.Dc, bounds as Bounds, dy as Float, font as Graphics.FontType, text as String) as Void {
        // Whole pixels: the watch cuts off fractions
        var top = (bounds.cy + dy * _radius - dc.getFontHeight(font) / 2.0 + 0.5).toNumber();
        dc.drawText((bounds.cx + 0.5).toNumber(), top, font, text, Graphics.TEXT_JUSTIFY_CENTER);
    }
}

//! The fonts the gauges share.
class GaugeFonts {
    var large as Graphics.FontType;
    var small as Graphics.FontType;
    var icons as Graphics.FontType;

    function initialize() {
        large = WatchUi.loadResource(Rez.Fonts.ValueFont) as Graphics.FontType;
        small = WatchUi.loadResource(Rez.Fonts.SmallValueFont) as Graphics.FontType;
        icons = WatchUi.loadResource(Rez.Fonts.IconFont) as Graphics.FontType;
    }
}
