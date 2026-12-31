import Toybox.Graphics;
import Toybox.Lang;

//! Contract: a seconds hand that knows which area it covers, so partial updates can erase it.
class SecondsLayer {
    //! Area covered by the last draw() or measureAt(): left, top, right, bottom.
    var bounds as Array<Number> = [0, 0, 0, 0] as Array<Number>;

    function initialize() {
    }

    //! Draw and update bounds.
    function draw(dc as Graphics.Dc, angle as Float) as Void {
    }

    //! Update bounds for an angle without drawing.
    function measureAt(angle as Float) as Void {
    }
}
