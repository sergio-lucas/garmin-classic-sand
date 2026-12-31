//! Day of the month. Touch and hold opens the calendar.
class DateWidget extends Widget {
    function initialize(renderer as WidgetRenderer, bounds as Bounds) {
        Widget.initialize(new DateProvider(), renderer, bounds, new DateAction());
    }
}
