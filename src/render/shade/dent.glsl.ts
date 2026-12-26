/**
 * Foam that a robot has pressed in. The place and the direction come with every piece; from them each
 * vertex moves, and each pixel gets its slope, so that a dent of a millimetre shows by its light.
 */

/** Metres around the place where the foam lies flat against what presses, and where the dent ends. */
const FLAT = 0.011;
const END = 0.021;

export const DENT = /* glsl */ `
	/** Metres that the foam is pressed in at this place of its untouched surface. */
	float dentAt( vec3 place, vec3 at, vec3 by ) {
		float deep = length( by );
		vec3 into = deep > 0.0 ? by / deep : vec3( 0.0, 1.0, 0.0 );
		vec3 from = place - at;
		float along = dot( from, into );
		float beyond = deep - along;
		// Foam has no sharp folds.
		float cut = 0.5 * ( beyond + sqrt( beyond * beyond + deep * deep * 0.06 ) );
		return min( cut, deep ) * ( 1.0 - smoothstep( ${FLAT}, ${END}, length( from - along * into ) ) );
	}
`;

/** Turns the normal by the slope of the dent (Mikkelsen, as above, for a height instead of a map). */
export const DENT_SLOPE = /* glsl */ `
	{
		float dent = dentAt( vFoam, vDentPlace, vDentPush );
		vec3 dx = dFdx( - vViewPosition );
		vec3 dy = dFdy( - vViewPosition );
		vec3 r1 = cross( dy, normal );
		vec3 r2 = cross( normal, dx );
		float det = dot( dx, r1 );
		vec3 slope = sign( det ) * ( dFdx( dent ) * r1 + dFdy( dent ) * r2 );
		normal = normalize( abs( det ) * normal + slope );
	}
`;
