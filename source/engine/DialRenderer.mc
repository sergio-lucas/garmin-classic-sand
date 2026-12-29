import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

//! Draws the pre-rendered dial: background, hour markers and numerals. The bitmap loads once.
class DialRenderer {
    private var _dial as Graphics.BitmapType;
    private var _x as Number;
    private var _y as Number;
    private var _lume as Number?;
    private var _inserts as Array< Array<Float> >? = null;
    private var _cx as Float;
    private var _cy as Float;

    //! @param lume Color for the marker inserts, or null to keep the baked ones.
    function initialize(profile as DeviceProfile, theme as Theme, markerStyle as Number, lume as Number?) {
        _dial = WatchUi.loadResource(theme.dials[markerStyle]) as Graphics.BitmapType;
        _x = (profile.width - _dial.getWidth()) / 2;
        _y = (profile.height - _dial.getHeight()) / 2;
        _cx = profile.cx;
        _cy = profile.cy;
        _lume = lume;
        if (lume != null) {
            var inserts = Shapes.markerLume(theme.markerLume[markerStyle]);
            for (var i = 0; i < inserts.size(); i++) {
                inserts[i] = Geometry.scale(inserts[i], profile.radius);
            }
            _inserts = inserts;
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.drawBitmap(_x, _y, _dial);
        var inserts = _inserts;
        var lume = _lume;
        if (inserts != null && lume != null) {
            Paint.solid(dc, lume);
            for (var i = 0; i < inserts.size(); i++) {
                var points = Geometry.sharedBuffer(inserts[i]);
                Geometry.transform(inserts[i], points, 0.0, 1.0, _cx, _cy);
                dc.fillPolygon(points);
            }
        }
    }
}

//! Draws the cap over the center of the hands.
class CapRenderer {
    private var _cap as Graphics.BitmapType;
    private var _x as Number;
    private var _y as Number;

    function initialize(profile as DeviceProfile, theme as Theme) {
        _cap = WatchUi.loadResource(theme.cap as ResourceId) as Graphics.BitmapType;
        _x = (profile.width - _cap.getWidth()) / 2;
        _y = (profile.height - _cap.getHeight()) / 2;
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.drawBitmap(_x, _y, _cap);
    }
}
