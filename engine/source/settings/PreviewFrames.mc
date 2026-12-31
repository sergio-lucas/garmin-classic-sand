import Toybox.Graphics;
import Toybox.Lang;

//! The finished picture of the face with the option on screen, and the one shown before it.
//! The screen may lose its content between updates, so every update copies these pictures again,
//! always to the same place. The face itself is drawn once per option, not once per update.
class PreviewFrames {
    private var _current as Graphics.BufferedBitmap?;
    private var _previous as Graphics.BufferedBitmap?;
    private var _hasPrevious as Boolean = false;

    function initialize(profile as DeviceProfile) {
        _current = profile.createBuffer();
        _previous = (_current == null) ? null : profile.createBuffer();
    }

    //! Without memory for two pictures, options switch at once.
    function canBlend() as Boolean {
        return _previous != null;
    }

    //! Where to draw the next option, keeping the last one. Null without memory: draw on the screen.
    function next() as Graphics.Dc? {
        var previous = _previous;
        if (previous != null) {
            _previous = _current;
            _current = previous;
            _hasPrevious = true;
        }
        var current = _current;
        return (current == null) ? null : current.getDc();
    }

    //! Copy to the screen. The new option appears from the center outward. Both pictures are the same
    //! outside the part being set, so nothing else is seen to change.
    //! @param reveal 0 shows the previous option, 1 the current one.
    function draw(dc as Graphics.Dc, reveal as Float) as Void {
        var current = _current;
        var previous = _previous;
        if (current == null) {
            return;
        }
        if (reveal < 1.0 && previous != null && _hasPrevious) {
            dc.drawBitmap(0, 0, previous);
            var width = (dc.getWidth() * reveal).toNumber();
            var height = (dc.getHeight() * reveal).toNumber();
            if (width < 1 || height < 1) {
                return;
            }
            dc.setClip((dc.getWidth() - width) / 2, (dc.getHeight() - height) / 2, width, height);
            dc.drawBitmap(0, 0, current);
            dc.clearClip();
        } else {
            dc.drawBitmap(0, 0, current);
        }
    }
}
