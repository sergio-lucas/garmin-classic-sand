import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! The pictures made from assets/artwork. All but the well are gray and take their color from the settings.
class Artwork {
    var hour as TintedBitmap;
    var minute as TintedBitmap;
    var cap as TintedBitmap;
    var ring as ProgressRing;
    //! The dark disc under a widget. Not part of the dial, so it goes away with the widget.
    var well as Graphics.BitmapType;

    function initialize() {
        // Where the center of rotation is in each picture; generate.js writes it with them
        var pivots = WatchUi.loadResource(Rez.JsonData.Pivots) as Array< Array<Number> >;
        hour = load(Rez.Drawables.HourHand, pivots[0]);
        minute = load(Rez.Drawables.MinuteHand, pivots[1]);
        cap = load(Rez.Drawables.Cap, pivots[2]);
        ring = new ProgressRing(load(Rez.Drawables.Ring, pivots[3]), [
            load(Rez.Drawables.Arc90, pivots[4]),
            load(Rez.Drawables.Arc30, pivots[5]),
            load(Rez.Drawables.Arc10, pivots[6]),
            load(Rez.Drawables.Arc0, pivots[7])
        ] as Array<TintedBitmap>);
        well = WatchUi.loadResource(Rez.Drawables.Well) as Graphics.BitmapType;
    }

    private function load(resource as ResourceId, pivot as Array<Number>) as TintedBitmap {
        return new TintedBitmap(resource, pivot[0], pivot[1]);
    }
}

//! A ring open at the bottom, filled clockwise. The filled part is laid from a few pieces of arc. Every
//! piece has round ends, so they join without a seam and the last one ends exactly at the value.
class ProgressRing {
    //! Degrees of the whole ring.
    const SWEEP = 270;
    //! Clockwise from 12 o'clock.
    private const START = 225;
    //! Degrees between the ends of each piece. The last piece is one round dot.
    private const LENGTHS = [90, 30, 10, 0] as Array<Number>;
    //! Degrees between dots, close enough to look like one line.
    private const DOT_STEP = 3;

    private var _ring as TintedBitmap;
    private var _pieces as Array<TintedBitmap>;

    function initialize(ring as TintedBitmap, pieces as Array<TintedBitmap>) {
        _ring = ring;
        _pieces = pieces;
    }

    //! @param sweep Filled degrees, 0 to SWEEP.
    function draw(dc as Graphics.Dc, x as Number, y as Number, sweep as Number, color as Number, trackColor as Number) as Void {
        if (sweep >= SWEEP) {
            _ring.draw(dc, x, y, color);
            return;
        }
        _ring.draw(dc, x, y, trackColor);
        if (sweep <= 0) {
            return;
        }
        var index = 0;
        while (LENGTHS[index] > sweep) {
            index += 1;
        }
        var length = LENGTHS[index];
        var step = (length == 0) ? DOT_STEP : length;
        var last = sweep - length;
        for (var from = 0; from < last; from += step) {
            piece(dc, x, y, index, from, color);
        }
        piece(dc, x, y, index, last, color);
    }

    private function piece(dc as Graphics.Dc, x as Number, y as Number, index as Number, from as Number, color as Number) as Void {
        // The pictures show the piece with its middle at 12 o'clock
        var degrees = START + from + LENGTHS[index] / 2;
        _pieces[index].drawTurned(dc, x, y, degrees * Geometry.TWO_PI / 360.0, color);
    }
}
