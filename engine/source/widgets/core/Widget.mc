import Toybox.Graphics;
import Toybox.Lang;

//! One piece of data on the face: where it comes from, how it looks, where it is and what a touch
//! does. The four parts are independent, so any of them can be replaced.
class Widget {
    private var _provider as DataProvider;
    private var _renderer as WidgetRenderer;
    private var _bounds as Bounds;
    private var _action as WidgetAction?;
    private var _value as Object? = null;
    private var _visible as Boolean = true;

    //! @param action Null for a widget that ignores touches.
    function initialize(provider as DataProvider, renderer as WidgetRenderer, bounds as Bounds, action as WidgetAction?) {
        _provider = provider;
        _renderer = renderer;
        _bounds = bounds;
        _action = action;
    }

    //! Read the value again. draw() uses it until the next call.
    function update() as Void {
        if (_visible) {
            _value = _provider.getValue();
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        if (_visible) {
            _renderer.draw(dc, _bounds, _value);
        }
    }

    //! True when the touch was on this widget and its action worked.
    function onLongPress(x as Number, y as Number) as Boolean {
        var action = _action;
        return _visible && action != null && _bounds.contains(x, y) && action.execute();
    }

    function setVisible(visible as Boolean) as Void {
        var appeared = visible && !_visible;
        _visible = visible;
        if (appeared) {
            update(); // the value was not kept up to date while hidden
        }
    }

    function isVisible() as Boolean {
        return _visible;
    }
}
