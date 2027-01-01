shader_type spatial;
// A scope's lens: a bulging mirror with a violet and green coating, and behind it the dark tube with a small bright round at its end. `darkGlass` of client/gfx/gunglass.ts.
// UV2 says where a corner lies on its own round, -1 to 1.
#include "lens.gdshaderinc"
varying vec3 to_eye;
varying float way;

void vertex() {
	way = NORMAL.z;
	to_eye = (inverse(MODELVIEW_MATRIX) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - VERTEX;
	POSITION = through_lens((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, PROJECTION_MATRIX);
}
void fragment() {
	vec3 eye = normalize(to_eye);
	float r = length(UV2), side = dot(normalize(UV2 + 0.0001), normalize(eye.xy + 0.0001));
	// What lies deep in the tube slides away under the glass as the eye moves off its line.
	vec2 slide = eye.xy / max(abs(eye.z), 0.25);
	float deep = length(UV2 + slide * 1.5), wall = length(UV2 + slide * 0.45);
	float end = 1.0 - smoothstep(0.30, 0.36, deep), lip = smoothstep(0.74, 0.80, wall) * (1.0 - smoothstep(0.84, 0.95, wall));
	EMISSION = vec3(0.05, 0.13, 0.16) * end * (1.0 - 0.6 * smoothstep(0.0, 0.34, deep)) + vec3(0.012, 0.016, 0.026) * lip;
	ALBEDO = mix(vec3(0.075, 0.045, 0.17), vec3(0.02, 0.15, 0.13), smoothstep(0.35, 0.95, r + side * 0.25)) * (1.0 - smoothstep(0.90, 0.98, r));
	METALLIC = 1.0;
	ROUGHNESS = 0.17;
	NORMAL = normalize(mat3(VIEW_MATRIX * MODEL_MATRIX) * vec3(UV2 * 0.62, sign(way)));
}
