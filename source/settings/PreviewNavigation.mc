import Toybox.Lang;
import Toybox.WatchUi;

//! Pages through previews with the system's ViewLoop, or by switching views where it is missing.
//! The documentation lists ViewLoop for watches whose older firmware lacks it, so ask the watch.
module PreviewNavigation {
    function open(pages as OptionPages) as Void {
        if (!openLoop(pages)) {
            var page = pages.startPage();
            WatchUi.pushView(new OptionView(pages, page), new SwitchingDelegate(pages, page), WatchUi.SLIDE_LEFT);
        }
    }

    (:viewLoop)
    function openLoop(pages as OptionPages) as Boolean {
        if (!(WatchUi has :ViewLoop)) {
            return false;
        }
        var loop = new WatchUi.ViewLoop(new OptionFactory(pages), { :page => pages.startPage(), :wrap => true });
        WatchUi.pushView(loop, new WatchUi.ViewLoopDelegate(loop), WatchUi.SLIDE_LEFT);
        return true;
    }

    //! For watches that never had ViewLoop; see excludeAnnotations in monkey.jungle.
    (:noViewLoop)
    function openLoop(pages as OptionPages) as Boolean {
        return false;
    }
}

//! Gives ViewLoop its pages. The system draws the scroll indicator.
(:viewLoop)
class OptionFactory extends WatchUi.ViewLoopFactory {
    private var _pages as OptionPages;

    function initialize(pages as OptionPages) {
        ViewLoopFactory.initialize();
        _pages = pages;
    }

    function getSize() as Number {
        return _pages.count();
    }

    function getView(page as Number) as [ViewLoopFactory.Views] or [ViewLoopFactory.Views, ViewLoopFactory.Delegates] {
        return [new OptionView(_pages, page), new OptionDelegate(_pages, page)];
    }
}

//! Fallback paging: UP and DOWN or a vertical swipe replace the current page.
class SwitchingDelegate extends OptionDelegate {
    function initialize(pages as OptionPages, page as Number) {
        OptionDelegate.initialize(pages, page);
    }

    function onNextPage() as Boolean {
        show((_page + 1) % _pages.count(), WatchUi.SLIDE_UP);
        return true;
    }

    function onPreviousPage() as Boolean {
        show((_page + _pages.count() - 1) % _pages.count(), WatchUi.SLIDE_DOWN);
        return true;
    }

    private function show(page as Number, slide as WatchUi.SlideType) as Void {
        WatchUi.switchToView(new OptionView(_pages, page), new SwitchingDelegate(_pages, page), slide);
    }
}
