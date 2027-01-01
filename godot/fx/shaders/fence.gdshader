shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// A low breath of light above the line around a place, for whoever looks along the ground from far away. Nothing of it is left near the eye.
uniform sampler2D deep : hint_depth_texture, filter_nearest, repeat_disable;
uniform vec3 ink = vec3(0.75);
uniform float now = 0.0;
uniform float kick = 0.0;
uniform float fight = 0.0;
uniform float dim = 1.0;
uniform float lit = 1.0;

void fragment() {
	vec4 b4 = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, texture(deep, SCREEN_UV).r, 1.0);
	float gap = -b4.z / b4.w + VERTEX.z;
	if (gap <= 0.0) discard;
	float h = max(UV.y, 0.0), k = exp(-h * 7.0) * (1.0 - smoothstep(0.2, 0.6, h)) * (0.5 + kick * 1.2 + fight * 0.25 * sin(now * 9.0 + UV.x * 2.0)) * smoothstep(2.5, 9.0, length(VERTEX)) * smoothstep(0.0, 0.12, gap);
	vec3 c = ink * (1.0 - 0.6 * min(ink.r, min(ink.g, ink.b))) * k * dim * lit;
	ALBEDO = c;
	ALPHA = min(0.5, dot(c, vec3(0.16)));
}
