//! Today's steps. Touch and hold opens the steps screen.
class StepsWidget extends Widget {
    function initialize(renderer as WidgetRenderer, bounds as Bounds) {
        Widget.initialize(new StepsProvider(), renderer, bounds, new StepsAction());
    }
}
