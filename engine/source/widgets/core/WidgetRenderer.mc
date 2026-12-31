import Toybox.Graphics;
import Toybox.Lang;

//! Contract: draws one value. A renderer never reads sensors and never handles touches.
class WidgetRenderer {
    function initialize() {
    }

    //! @param bounds The widget's place. Draw relative to its center.
    //! @param value What the widget's DataProvider returned, so it can be null.
    function draw(dc as Graphics.Dc, bounds as Bounds, value as Object?) as Void {
    }
}
