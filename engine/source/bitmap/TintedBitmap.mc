import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! A grayscale picture drawn in any color and at any angle. White takes the color, black stays black.
//! Needs Dc.drawBitmap2() (API 4.2.1), so only faces whose watches all have it can use this folder.
class TintedBitmap {
    private var _bitmap as Graphics.BitmapType;
    private var _pivotX as Number;
    private var _pivotY as Number;
    private var _transform as Graphics.AffineTransform;

    //! @param pivotX The point of the picture that draw() puts at its x and y, and turns it around.
    function initialize(resource as ResourceId, pivotX as Number, pivotY as Number) {
        _bitmap = WatchUi.loadResource(resource) as Graphics.BitmapType;
        _pivotX = pivotX;
        _pivotY = pivotY;
        _transform = new Graphics.AffineTransform();
    }

    //! Not turned: pixel for pixel.
    function draw(dc as Graphics.Dc, x as Number, y as Number, color as Number) as Void {
        dc.drawBitmap2(x - _pivotX, y - _pivotY, _bitmap, { :tintColor => color });
    }

    //! @param angle Clockwise, in radians.
    function drawTurned(dc as Graphics.Dc, x as Number, y as Number, angle as Float, color as Number) as Void {
        _transform.setToRotation(angle);
        _transform.translate(-_pivotX.toFloat(), -_pivotY.toFloat());
        dc.drawBitmap2(x, y, _bitmap, {
            :tintColor => color,
            :transform => _transform,
            :filterMode => Graphics.FILTER_MODE_BILINEAR
        });
    }
}
