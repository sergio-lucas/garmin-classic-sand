//! Battery, do-not-disturb and alarms. Touch and hold opens the battery screen, so a face needs the battery folder too.
class StatusWidget extends Widget {
    function initialize(renderer as WidgetRenderer, bounds as Bounds) {
        Widget.initialize(new StatusProvider(), renderer, bounds, new BatteryAction());
    }
}
