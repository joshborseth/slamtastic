shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled;
// The light a blade leaves in the air, brightest at its new end and its outer edge: `Trail` of client/gfx/hands/blade.ts.
// It covers a little of what is behind it, so it keeps its colour before a bright sky.
#include "lens.gdshaderinc"
uniform vec3 inner = vec3(0.03, 0.62, 1.5);
uniform vec3 edge = vec3(1.5, 4.2, 5.6);
instance uniform float much = 1.0;

void vertex() {
	POSITION = through_lens((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, PROJECTION_MATRIX);
}
float h(float n) { return fract(sin(n * 91.7) * 4375.5); }
void fragment() {
	float old = clamp(UV.x, 0.0, 1.0), far = UV.y, lane = floor(far * 17.0), reach = 0.3 + 0.7 * h(lane), fade = pow(1.0 - old, 1.3) * much;
	float rand = smoothstep(0.86, 0.965, far) * (1.0 - smoothstep(0.985, 1.0, far)), glow = smoothstep(0.45, 1.0, far);
	float body = smoothstep(0.0, 0.5, far) * (0.35 + 0.65 * h(lane + 3.0)) * (1.0 - smoothstep(reach * 0.6, reach, old));
	vec2 g = vec2(old * 70.0 - TIME * 9.0, far * 24.0), cell = floor(g), o = fract(g) - 0.5;
	float spark = step(0.965, h(cell.x * 1.7 + cell.y * 31.0)) * smoothstep(0.5, 0.1, length(o)) * smoothstep(0.3, 0.8, far);
	ALBEDO = (inner * (body * 0.75 + glow * glow * 0.8) + edge * (rand + spark)) * fade;
	ALPHA = clamp(body * 0.38 + glow * 0.3 + rand * 0.5, 0.0, 0.85) * fade;
}
