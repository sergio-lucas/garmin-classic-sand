import Toybox.Lang;

//! A resolved visual theme. generated/Themes.mc fills it from the JSON files in assets/.
//! Positions and sizes are fractions of the dial radius.
class Theme {
    // Bitmaps: one dial per marker style, and the center cap
    var dials as Array<ResourceId> = [] as Array<ResourceId>;
    var cap as ResourceId? = null;
    //! Plain dial that covers the logo under the status row.
    var plate as ResourceId? = null;
    var capRadius as Float = 0.0;

    // Hands
    var hourShape as Number = 0;
    var minuteShape as Number = 0;
    var bodyRamp as Array<Number> = [] as Array<Number>;
    var edgeRamp as Array<Number> = [] as Array<Number>;
    var border as Number = 0;
    var lume as Number = 0;
    var seconds as Number = 0;
    var secondLength as Float = 0.0;
    var secondWidth as Float = 0.0;
    var secondTail as Float = 0.0;
    var weightRadius as Float = 0.0;
    var weightHole as Float = 0.0;

    // Light: compass bearing in radians, shadow offsets as fractions of the radius
    var light as Float = 0.0;
    var shadowX as Float = 0.0;
    var shadowY as Float = 0.0;
    var shadowColor as Number = 0;
    var shadowAlpha as Number = 0;
    var hourHeight as Float = 1.0;
    var minuteHeight as Float = 1.0;
    var secondHeight as Float = 1.0;

    // Complications
    var showDate as Boolean = true;
    var dateX as Float = 0.0;
    var dateText as Number = 0;
    var statusY as Float = 0.0;
    var iconGap as Float = 0.0;
    var infoY as Float = 0.0;
    var infoText as Number = 0;
    var infoLine as Number = 0;
    var infoLineGap as Float = 0.0;
    var infoLineWidth as Float = 0.0;

    // Always-On Display
    var aodBackground as Number = 0;
    var aodForeground as Number = 0;
    var aodMarkers as Number = 12;
    var aodInner as Float = 0.0;
    var aodTwelveInner as Float = 0.0;
    var aodOuter as Float = 0.0;
    var aodWidth as Float = 0.0;
    var aodShift as Float = 0.0;
    var aodHourShape as Number = 0;
    var aodMinuteShape as Number = 0;

    // Luminous inserts of the hour markers, one shape per marker style
    var markerLume as Array<Number> = [] as Array<Number>;

    function initialize() {
    }
}
