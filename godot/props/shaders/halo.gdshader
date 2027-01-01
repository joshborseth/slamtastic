shader_type spatial;
render_mode unshaded, fog_disabled, blend_add, cull_disabled, depth_draw_never, depth_test_disabled, shadows_disabled, skip_vertex_transform;
// The glow around a lamp, as air and a lens show it (client/gfx/halos.ts). How much of the lamp the eye sees is asked of the depth of the picture, so a glow fades as its lamp goes behind something, and is never cut.
#include "air.gdshaderinc"
instance uniform vec3 shine = vec3(1.0);
instance uniform float size = 1.7;
varying flat vec4 mid;
varying flat float near;

void vertex() {
	vec4 at = MODELVIEW_MATRIX * vec4(0.0, 0.0, 0.0, 1.0);
	mid = PROJECTION_MATRIX * at; near = -at.z;
	// Far lamps keep a glow one can see.
	at.xy += VERTEX.xy * size * max(1.0, near * 0.03);
	VERTEX = at.xyz;
}

void fragment() {
	vec2 q = UV * 2.0 - 1.0, p = mid.xy / mid.w * 0.5 + 0.5, r0 = vec2(PROJECTION_MATRIX[0][0], abs(PROJECTION_MATRIX[1][1])) * 0.07 / near; float seen = 0.0;
	for (int i = 0; i < 5; i++) {
		float a = float(i) * 2.4; vec2 s = p + vec2(cos(a), sin(a)) * sqrt(float(i) / 4.0) * r0;
		if (near > 0.2 && s.x >= 0.0 && s.y >= 0.0 && s.x < 1.0 && s.y < 1.0) seen += step(near - 0.35, metres(s, INV_PROJECTION_MATRIX)) / 5.0;
	}
	float r = length(q), edge = max(1.0 - r, 0.0);
	ALBEDO = shine * seen * smoothstep(0.4, 2.0, near) * (edge * edge * (0.035 / (r * r * 5.0 + 0.045) + 0.05) + exp(-abs(q.y) * 70.0) * exp(-abs(q.x) * 5.0) * edge * 0.35);
}
