shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
// The beam that shows everyone where the bomb stands. Not to whoever is beside it: so near it only hides who comes.
uniform sampler2D deep : hint_depth_texture, filter_nearest, repeat_disable;
uniform float now = 0.0;
uniform float beat = 0.0;
varying vec3 at;
varying vec3 out_;

void vertex() { at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; out_ = normalize(mat3(MODEL_MATRIX) * NORMAL); }

void fragment() {
	vec4 b4 = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, texture(deep, SCREEN_UV).r, 1.0);
	float gap = -b4.z / b4.w + VERTEX.z;
	vec3 to = normalize(vec3(CAMERA_POSITION_WORLD.x - at.x, 0.0, CAMERA_POSITION_WORLD.z - at.z));
	if (gap <= 0.0 || dot(out_, to) < 0.0) discard;
	float h = 1.0 - UV.y * 2.0, f = abs(dot(normalize(out_), to)), run = fract(h * 5.0 - now * 0.9);
	h = clamp(h, 0.0, 1.0);
	float k = pow(f, 3.0) * (0.22 + 0.4 * beat) + pow(f, 22.0) * (1.1 + beat * 2.0) + pow(f, 4.0) * smoothstep(0.8, 1.0, run) * 0.35;
	vec3 c = (vec3(2.6, 0.26, 0.08) + vec3(0.5) * pow(f, 18.0) * beat) * k * pow(1.0 - h, 1.8) * smoothstep(0.0, 0.4, gap) * smoothstep(1.0, 8.0, length(VERTEX));
	ALBEDO = c;
	ALPHA = min(0.5, dot(c, vec3(0.16)));
}
