// The hands' own lens, for every material on them: they are drawn through a longer lens than the world (54 degrees from the hip, 36 on the sights), so a wide field
// of view does not stretch them, and nearer than anything else, so they never poke through a wall and are never cut off close to the eye.
//
// `lens` is half the height of the picture one metre ahead: tan(fov / 2). Everything that has to do with light keeps the real place, so sun, shadows and probes fall on
// the hands as on anything else there. Only where a corner lands in the picture changes.

uniform float lens = 0.5095;

/** What is nearer to the eye than this is cut off, in metres. */
const float LENS_NEAR = 0.008;
/** The hands have this much of the depth, from the eye on. The world begins behind it: 6 cm in front of the camera is 1.0, 20 cm is 0.3. */
const float LENS_KEPT = 0.55;

/** A place as the eye sees it, to a place in the picture. `at` is the camera's own way of doing it: it says how wide the picture is and which way is up in it. */
vec4 through_lens(vec3 seen, mat4 at) {
	// Without a lens it is a thing of the world like any other: a magazine that fell.
	if (lens <= 0.0) return at * vec4(seen, 1.0);
	float far = -seen.z, wide = abs(at[1][1] / at[0][0]);
	// Near is 1 and far is 0.
	return vec4(seen.x / (lens * wide), seen.y * sign(at[1][1]) / lens, LENS_KEPT * far + (1.0 - LENS_KEPT) * LENS_NEAR, far);
}
