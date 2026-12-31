import Toybox.Graphics;
import Toybox.Lang;

//! The widgets of a face, bottom first. Knows no widget by name.
class WidgetManager {
    private var _widgets as Array<Widget>;

    function initialize(widgets as Array<Widget>) {
        _widgets = widgets;
    }

    function update() as Void {
        for (var i = 0; i < _widgets.size(); i++) {
            _widgets[i].update();
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        for (var i = 0; i < _widgets.size(); i++) {
            _widgets[i].draw(dc);
        }
    }

    //! The topmost widget under the finger that can do something gets the touch.
    function onLongPress(x as Number, y as Number) as Boolean {
        for (var i = _widgets.size() - 1; i >= 0; i--) {
            if (_widgets[i].onLongPress(x, y)) {
                return true;
            }
        }
        return false;
    }
}
