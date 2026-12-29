import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! The only thing the settings draw over the face: the position arc. There is no text on it.
//! It moves by itself and knows nothing about the face underneath.
class PreviewOverlay {
    // Degrees, counterclockwise from 3 o'clock.
    private const ARC_TOP = 130;
    private const ARC_LENGTH = 80;
    //! White left at both ends, so that the dark mark never runs into the dark edge.
    private const ARC_INSET = 2;
    private const ARC_THUMB_MIN = 5;

    // Seconds
    private const MARK_TIME = 0.25;
    private const HIDE_TIME = 0.25;

    //! Start of the arc's dark mark in degrees. WatchUi.animate() changes it and arc, so they are public.
    var mark as Float = 0.0;
    //! 1 with the arc in its place, 0 with it past the edge of the screen.
    var arc as Float = 1.0;

    private var _count as Number;
    //! Length of the dark mark in degrees: one option's share of the track, as in any scroll bar.
    private var _thumb as Number;
    private var _target as Float = 0.0;

    function initialize(count as Number) {
        _count = count;
        _thumb = ((ARC_LENGTH - 2 * ARC_INSET).toFloat() / count + 0.5).toNumber();
        if (_thumb < ARC_THUMB_MIN) {
            _thumb = ARC_THUMB_MIN;
        }
    }

    //! Show another option at once, with the arc.
    function set(page as Number) as Void {
        var travel = ARC_LENGTH - 2 * ARC_INSET - _thumb;
        _target = (ARC_TOP + ARC_INSET).toFloat();
        if (_count > 1) {
            _target += travel.toFloat() * page / (_count - 1);
        }
        arc = 1.0;
        settle();
    }

    //! Move from what was on the screen to the option given to set().
    //! @param from The mark's position before set().
    //! @param done Called at the end.
    function animate(from as Float, done as Method() as Void) as Void {
        mark = from;
        // Equal values crash WatchUi.animate(): DOWN and UP pressed quickly bring the mark back to where it is
        if (from != _target) {
            WatchUi.animate(self, :mark, WatchUi.ANIM_TYPE_EASE_OUT, from, _target, MARK_TIME, done);
        }
    }

    //! Move the arc out past the edge.
    //! @param done Called at the end.
    function hideArc(done as Method() as Void) as Void {
        WatchUi.animate(self, :arc, WatchUi.ANIM_TYPE_EASE_IN, 1.0, 0.0, HIDE_TIME, done);
    }

    //! Skip to the end of any movement of the mark.
    function settle() as Void {
        mark = _target;
    }

    function draw(dc as Graphics.Dc) as Void {
        if (_count > 1 && arc > 0.0) {
            drawPosition(dc);
        }
    }

    //! Which option of how many: a light track with a dark mark, like the one Garmin's own watch face
    //! list shows. Connect IQ has no call for it; the system draws its own only in a ViewLoop.
    private function drawPosition(dc as Graphics.Dc) as Void {
        var radius = dc.getWidth() / 2;
        var end = ARC_TOP + ARC_LENGTH;
        var start = (mark + 0.5).toNumber();
        // The dark edge keeps the track readable on a light dial
        drawArc(dc, 0x000000, radius * 8 / 100, ARC_TOP - 1, end + 1);
        drawArc(dc, 0xFFFFFF, radius * 5 / 100, ARC_TOP, end);
        drawArc(dc, 0x000000, radius * 3 / 100, start, start + _thumb);
        dc.setPenWidth(1);
    }

    private function drawArc(dc as Graphics.Dc, color as Number, width as Number, from as Number, to as Number) as Void {
        var radius = dc.getWidth() / 2;
        Paint.solid(dc, color);
        dc.setPenWidth(width);
        var outward = (radius * (1.0 - arc) / 10).toNumber();
        dc.drawArc(radius, radius, radius * 95 / 100 + outward, Graphics.ARC_COUNTER_CLOCKWISE, from, to);
    }
}
