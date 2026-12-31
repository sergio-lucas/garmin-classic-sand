import Toybox.Graphics;
import Toybox.Lang;

//! Any renderer with a short accent line below it: the look of the lower display.
class UnderlinedRenderer extends WidgetRenderer {
    private var _content as WidgetRenderer;
    private var _color as Number;
    private var _width as Number;
    private var _gap as Float;

    //! @param gap Distance of the line from the widget's center.
    function initialize(content as WidgetRenderer, color as Number, width as Number, gap as Float) {
        WidgetRenderer.initialize();
        _content = content;
        _color = color;
        _width = width;
        _gap = gap;
    }

    function draw(dc as Graphics.Dc, bounds as Bounds, value as Object?) as Void {
        Paint.solid(dc, _color);
        dc.fillRectangle((bounds.cx - _width / 2.0).toNumber(), (bounds.cy + _gap).toNumber() - 1, _width, 2);
        _content.draw(dc, bounds, value);
    }
}
