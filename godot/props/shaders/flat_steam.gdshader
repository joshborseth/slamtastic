shader_type spatial;
render_mode unshaded, blend_mix, cull_disabled, depth_draw_never, depth_test_disabled, shadows_disabled, skip_vertex_transform;
// Steam from a pipe or a grate (client/gfx/hot.ts). Thin enough to see a person through: only what somebody throws may hide one.
// CUSTOM0: the way it blows and how wide it is at its end. CUSTOM1: colour and seconds between bursts. UV2: how long it is, and where in its turn the valve is.
#include "air.gdshaderinc"
#include "wind.gdshaderinc"
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
varying vec4 know;
varying vec3 tone;
varying float foot;
varying float away;

void vertex() {
	vec3 at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; float k = UV.y, rises = step(0.95, CUSTOM0.y), one = UV2.y;
	vec3 p = at + CUSTOM0.xyz * UV2.x * (1.0 - pow(1.0 - k, 1.6)) + (vec3(WIND.x, 0.0, WIND.y) * 0.3 + vec3(0.0, 0.35, 0.0)) * UV2.x * k * k;
	vec3 side = normalize(cross(CUSTOM0.xyz + vec3(0.0, 0.3 * k, 0.001), p - CAMERA_POSITION_WORLD));
	p += side * ((UV.x - 0.5) * CUSTOM0.w * (mix(0.12, 0.9, rises) + 1.9 * pow(k, 0.8)) + CUSTOM0.w * 0.12 * k * sin(k * 6.0 - TIME * 1.3 + one * 9.0));
	// What rises from the ground is as wide as its grate and comes out thin; a pipe lets it go in a point.
	foot = mix(0.04, 0.22, rises);
	// An open valve throws a front of steam that runs to the end and thins out.
	float beat = CUSTOM1.w > 0.0 ? fract(TIME / CUSTOM1.w + one) * CUSTOM1.w : 3.0, push = CUSTOM1.w > 0.0 ? smoothstep(k * 1.4, k * 1.4 + 0.35, beat) * (1.0 - smoothstep(1.0 + k, 2.4 + k * 1.6, beat)) : 1.0;
	// Over a grate in the ground people walk through it.
	push *= 1.0 - 0.6 * rises * step(at.y, 1.0);
	know = vec4(UV.x, k, push, one); tone = CUSTOM1.rgb; away = distance(p, CAMERA_POSITION_WORLD);
	VERTEX = (VIEW_MATRIX * vec4(p, 1.0)).xyz;
}

void fragment() {
	float k = know.y, t = TIME * 0.42 + know.w * 7.0, x = know.x * 2.0 - 1.0; vec2 q = vec2(x * (0.12 + 0.3 * k) + know.w, pow(k, 0.75) * 0.6 - t);
	float a = texture(noise, q).r, b = texture(noise, q * 2.1 + vec2(0.3, -t * 0.6)).r, body = 1.0 - x * x;
	float thick = smoothstep(0.4, 1.15, a * 0.7 + b * 0.35 + body * 0.6 - k * 0.45) * body * smoothstep(0.0, foot, k) * (1.0 - smoothstep(0.35, 1.0, k)) * know.z * smoothstep(0.3, 2.5, away);
	ALBEDO = tone * (SKY_LIGHT * (0.75 + 0.4 * b) + SUN_LIGHT * (0.2 + 0.35 * a));
	ALPHA = thick * 0.4 * soft(SCREEN_UV, INV_PROJECTION_MATRIX, VERTEX.z, 0.5);
}
