shader_type spatial;
render_mode unshaded, blend_mix, cull_disabled, depth_draw_never, shadows_disabled, skip_vertex_transform;
// A plume from a far chimney that leans with the wind and thins out (client/gfx/life.ts). CUSTOM0: its colour. UV2: how high and how wide.
#include "air.gdshaderinc"
#include "wind.gdshaderinc"
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;

void vertex() {
	vec3 at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz, side = normalize(vec3(CAMERA_POSITION_WORLD.z - at.z, 0.0, at.x - CAMERA_POSITION_WORLD.x)); float k = UV.y, h = UV2.x, w = UV2.y;
	vec3 p = at + vec3(WIND.x, 0.0, WIND.y) * pow(k, 1.5) * h * 0.75 + vec3(0.0, k * h, 0.0) + side * ((UV.x - 0.5) * w * 2.0 * (0.35 + 3.2 * k) + w * 0.5 * k * sin(k * 5.0 - TIME * 0.25));
	COLOR.rgb = CUSTOM0.rgb;
	VERTEX = (VIEW_MATRIX * vec4(p, 1.0)).xyz;
}

void fragment() {
	float k = UV.y, t = TIME * 0.035; vec2 q = vec2((UV.x - 0.5) * (0.35 + 1.4 * k), pow(k, 0.7) * 1.8 - t);
	float a = texture(noise, q).r, b = texture(noise, q * 2.3 + vec2(0.3, -t * 0.8)).r, x = UV.x * 2.0 - 1.0, body = 1.0 - x * x;
	float thick = smoothstep(0.35, 1.05, a * 0.75 + b * 0.35 + body * 0.55 - k * 0.38) * body * smoothstep(0.0, 0.03, k) * (1.0 - smoothstep(0.45, 1.0, k));
	ALBEDO = COLOR.rgb * (SKY_LIGHT * (0.7 + 0.5 * b) + SUN_LIGHT * (0.25 + 0.7 * UV.x) * (0.4 + a));
	ALPHA = thick * 0.85;
}
