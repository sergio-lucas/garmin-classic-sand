import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! Everything the settings draw over the face: the position arc and the option's name.
//! It moves by itself and knows nothing about the face underneath.
class PreviewOverlay {
    // Degrees, counterclockwise from 3 o'clock. The track ends above the option's name, whatever its width.
    private const ARC_TOP = 130;
    private const ARC_LENGTH = 80;
    //! White left at both ends, so that the dark mark never runs into the dark edge.
    private const ARC_INSET = 2;
    private const ARC_THUMB_MIN = 5;

    // Seconds
    private const MARK_TIME = 0.25;
    private const NAME_TIME = 0.25;
    private const HIDE_TIME = 0.25;

    //! Start of the arc's dark mark in degrees, and how far the name has appeared, 0 to 1.
    //! WatchUi.animate() changes these, so they are public.
    var mark as Float = 0.0;
    var name as Float = 1.0;
    //! 1 with the arc in its place, 0 with it past the edge of the screen.
    var arc as Float = 1.0;

    private var _count as Number;
    //! Length of the dark mark in degrees: one option's share of the track, as in any scroll bar.
    private var _thumb as Number;
    private var _target as Float = 0.0;
    private var _text as String = "";
    //! Width of the plate now on the screen, and of the one it grew or shrank from.
    private var _width as Number = 0;
    private var _oldWidth as Number = 0;

    function initialize(count as Number) {
        _count = count;
        _thumb = ((ARC_LENGTH - 2 * ARC_INSET).toFloat() / count + 0.5).toNumber();
        if (_thumb < ARC_THUMB_MIN) {
            _thumb = ARC_THUMB_MIN;
        }
    }

    //! Show another option at once, with the arc.
    function set(page as Number, text as String) as Void {
        _oldWidth = _width;
        _text = text;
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
        name = 0.0;
        // Equal values crash WatchUi.animate(): DOWN and UP pressed quickly bring the mark back to where it is
        if (from != _target) {
            WatchUi.animate(self, :mark, WatchUi.ANIM_TYPE_EASE_OUT, from, _target, MARK_TIME, null);
        }
        WatchUi.animate(self, :name, WatchUi.ANIM_TYPE_EASE_OUT, 0.0, 1.0, NAME_TIME, done);
    }

    //! Move the arc out past the edge. The name stays.
    //! @param done Called at the end.
    function hideArc(done as Method() as Void) as Void {
        WatchUi.animate(self, :arc, WatchUi.ANIM_TYPE_EASE_IN, 1.0, 0.0, HIDE_TIME, done);
    }

    //! Skip to the end of any movement of the mark and the name.
    function settle() as Void {
        mark = _target;
        name = 1.0;
    }

    function draw(dc as Graphics.Dc) as Void {
        if (_count > 1 && arc > 0.0) {
            drawPosition(dc);
        }
        drawName(dc);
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

    //! The option's name on a black plate, below the lower display. The plate changes its width and the
    //! text comes up from black.
    private function drawName(dc as Graphics.Dc) as Void {
        var radius = dc.getWidth() / 2;
        var font = Graphics.FONT_TINY;
        if (dc.getTextWidthInPixels(_text, font) > radius * 13 / 10) {
            font = Graphics.FONT_XTINY;
        }
        var height = dc.getFontHeight(font) + 4;
        _width = dc.getTextWidthInPixels(_text, font) + height;
        var from = (_oldWidth > 0) ? _oldWidth : _width;
        var width = from + ((_width - from) * name).toNumber();
        var left = radius - width / 2;
        var top = dc.getHeight() / 2 + radius * 66 / 100 - height / 2;
        Paint.solid(dc, 0x000000);
        dc.fillRoundedRectangle(left, top, width, height, height / 2);
        dc.setClip(left, top, width, height); // a name wider than the growing plate must not stick out
        Paint.solid(dc, Paint.dim(0xFFFFFF, (100 * name).toNumber()));
        dc.drawText(radius, top + height / 2, font, _text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.clearClip();
    }
}
