import Toybox.Lang;

//! Contract: what touch and hold on a widget does.
class WidgetAction {
    function initialize() {
    }

    //! False when nothing happened, for example because this watch cannot do it.
    function execute() as Boolean {
        return false;
    }
}
