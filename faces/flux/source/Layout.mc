import Toybox.Lang;

//! Positions and sizes as fractions of the dial radius, from the center, y down.
//! The pictures are painted with the same GAUGE_R and NUMERAL_R in tools/generate.js.
module Layout {
    const GAUGE_R = 0.247;
    const GAUGE_X = 0.394;
    const GAUGE_Y = -0.02;
    const HEART_Y = 0.372;
    const NUMERAL_R = 0.903;

    const TICK_INNER = 0.749;
    const TICK_OUTER = 0.801;
    const TICK_WIDTH = 0.026;

    const VALUE_DY = -0.012;
    const ICON_DY = 0.125;
    //! The longest value in the large font. Longer ones use the small font.
    const VALUE_WIDTH = 0.33;
}

//! The outlines the engine's Always-On Display asks every face for.
module Shapes {
    const AOD_HOUR = 0;
    const AOD_MINUTE = 1;

    //! Right half of a hand. The left half is its mirror image, shown in the next minute.
    function aodHand(id as Number) as Array<Float> {
        return ((id == AOD_HOUR)
            ? [0.034, 0.15, 0.034, 0.518, 0.022, 0.538, 0.008, 0.538, 0.008, 0.15]
            : [0.028, 0.15, 0.028, 0.719, 0.018, 0.739, 0.008, 0.739, 0.008, 0.15]) as Array<Float>;
    }
}
