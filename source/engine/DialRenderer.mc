import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! Draws the pre-rendered dial and the center cap. Bitmaps load once per settings change.
class DialRenderer {
    private var _dial as Graphics.BitmapType;
    private var _cap as Graphics.BitmapType;
    private var _x as Number;
    private var _y as Number;
    private var _capX as Number;
    private var _capY as Number;
    private var _lume as Number?;
    private var _inserts as Array< Array<Graphics.Point2D> >? = null;

    //! @param lume Color for the marker inserts, or null to keep the baked ones.
    function initialize(profile as DeviceProfile, theme as Theme, markerStyle as Number, lume as Number?) {
        _dial = WatchUi.loadResource(theme.dials[markerStyle]) as Graphics.BitmapType;
        _cap = WatchUi.loadResource(theme.cap as ResourceId) as Graphics.BitmapType;
        _x = (profile.width - _dial.getWidth()) / 2;
        _y = (profile.height - _dial.getHeight()) / 2;
        _capX = (profile.width - _cap.getWidth()) / 2;
        _capY = (profile.height - _cap.getHeight()) / 2;
        _lume = lume;
        if (lume != null) {
            _inserts = placeInserts(profile, Shapes.markerLume(theme.markerLume[markerStyle]));
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.drawBitmap(_x, _y, _dial);
        var inserts = _inserts;
        var lume = _lume;
        if (inserts != null && lume != null) {
            Paint.solid(dc, lume);
            for (var i = 0; i < inserts.size(); i++) {
                dc.fillPolygon(inserts[i]);
            }
        }
    }

    function drawCap(dc as Graphics.Dc) as Void {
        dc.drawBitmap(_capX, _capY, _cap);
    }

    //! Inserts never move, so their screen positions are worked out only once.
    private function placeInserts(profile as DeviceProfile, shapes as Array< Array<Float> >) as Array< Array<Graphics.Point2D> > {
        var result = new [shapes.size()] as Array< Array<Graphics.Point2D> >;
        for (var i = 0; i < shapes.size(); i++) {
            var points = Geometry.buffer(shapes[i]);
            Geometry.transform(Geometry.scale(shapes[i], profile.radius), points, 0.0, 1.0, profile.cx, profile.cy);
            result[i] = points;
        }
        return result;
    }
}
