shader_type spatial;
render_mode unshaded, shadows_disabled;
// Spent cases. Brass mirrors what is about it: the sky of the place from above, and the sun in one hard spot.
#include "res://fx/shaders/fx_light.gdshaderinc"
#include "res://fx/shaders/solid.gdshaderinc"

varying vec3 normal_;
varying vec3 eye_;
varying vec3 mean;
varying vec3 lean;
varying vec3 way;
varying vec3 near_tint;
varying float sun;

void vertex() {
	vec3 at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	normal_ = normalize(mat3(MODEL_MATRIX) * NORMAL); eye_ = CAMERA_POSITION_WORLD - at; sun = INSTANCE_CUSTOM.x;
	vec3 m0, m1, l0, l1;
	sky_at(at, m0, m1); lamps_at(at, l0, l1);
	mean = m0; lean = m1; near_tint = l0; way = l1;
}

void fragment() {
	vec3 n = normalize(normal_), e = normalize(eye_), r = reflect(-e, n);
	vec3 mirrored = mean * (0.45 + 1.5 * smoothstep(-0.2, 0.9, r.y) * (0.6 + 0.4 * n.y)) + near_tint * max(dot(r, way), 0.0) * 2.0 + sun_tint * sun * (0.25 + 3.0 * pow(max(dot(r, sun_way), 0.0), 24.0));
	ALBEDO = COLOR.rgb * (mirrored + mean * 0.15);
}
