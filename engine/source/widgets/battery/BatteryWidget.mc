//! Battery charge. Touch and hold opens the battery screen.
class BatteryWidget extends Widget {
    function initialize(renderer as WidgetRenderer, bounds as Bounds) {
        Widget.initialize(new BatteryProvider(), renderer, bounds, new BatteryAction());
    }
}
