shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
// Cloth, leather, armour and lamps in one material: `cloth()` of client/gfx/hands/arms.ts. The pictures only hold folds, stitches and wear; every colour is given.
#include "lens.gdshaderinc"

/** Folds in red, roughness in green, corners in blue. */
uniform sampler2D folds : filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D nor : hint_normal, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D weave : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
/** Which tone of the cloth goes where: dark in red, second in green, pale in blue. */
uniform sampler2D pattern : hint_default_black, filter_linear_mipmap, repeat_enable;
uniform vec3 sleeve : source_color = vec3(0.357, 0.373, 0.271);
uniform vec3 glove : source_color = vec3(0.133, 0.149, 0.165);
uniform vec3 strap : source_color = vec3(0.231, 0.255, 0.286);
/** The colour of our side, on the knuckles. */
uniform vec3 team = vec3(0.16, 0.9, 2.6);
/** The badge on the outside of both forearms, and how it lies there: x across it, y toward the hand, z away from the arm. */
uniform sampler2D badge : source_color, hint_default_transparent, filter_linear_mipmap_anisotropic, repeat_disable;
uniform mat4 badge_from;
/** As wide as this, in metres. */
const float BADGE = 0.056;
varying vec3 kind;
varying vec3 rest;

void vertex() {
	kind = COLOR.rgb * 255.0;
	rest = VERTEX;
	POSITION = through_lens((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, PROJECTION_MATRIX);
}

vec3 camouflage(vec3 c, vec3 tones) {
	vec3 dark = c * 0.22 + 0.003, second = c * vec3(0.5, 0.56, 0.48), pale = c * 1.7 + vec3(0.035, 0.03, 0.02);
	return c * max(0.0, 1.0 - tones.r - tones.g - tones.b) + dark * tones.r + second * tones.g + pale * tones.b;
}
bool is(float k) { return abs(kind.x - k) < 0.5; }

void fragment() {
	vec3 print = texture(folds, UV).rgb, color = vec3(0.0), lamp = vec3(0.0);
	float tone = print.r * 2.2, rough = print.g, shade = print.b, metal = 0.0, threads = 0.0;
	if (is(0.0)) { color = camouflage(sleeve, texture(pattern, UV * vec2(1.57, 2.16)).rgb) * mix(1.0, tone, 0.9); threads = 1.0; rough = 0.86;
		vec3 b = (badge_from * vec4(abs(rest.x), rest.yz, 1.0)).xyz;
		vec2 q = vec2(rest.x < 0.0 ? -b.x : b.x, b.y) / BADGE + 0.5;
		vec4 patch = textureGrad(badge, vec2(q.x, 1.0 - q.y), dFdx(q), dFdy(q));
		if (b.z > 0.0 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) {
			float stitch = 0.82 + 0.18 * sin((q.x + q.y) * 260.0);
			color = mix(color, patch.rgb * stitch * mix(1.0, tone, 0.5), smoothstep(0.4, 0.6, patch.a));
			rough = mix(rough, 0.7, patch.a);
		}
	}
	else if (is(1.0)) { color = glove * mix(1.0, tone, 0.8); threads = 0.45; rough = mix(rough, 0.78, 0.5); }
	else if (is(2.0)) { color = glove * 0.5 * tone + 0.006; rough *= 0.9; }
	else {
		shade = 1.0;
		if (is(3.0)) {
			// Hard armour: edges rubbed bright, and on the knuckles a hair of light in the side's colour.
			float up = kind.y / 255.0, rub = smoothstep(0.36, 0.1, up) * 0.5, line = kind.z / 255.0 * smoothstep(0.03, 0.0, abs(up - 0.42) - 0.05);
			color = mix(mix(vec3(0.02, 0.022, 0.025), glove, 0.12), vec3(0.2), rub * 0.6); rough = 0.44; metal = rub * 0.5; lamp = team * line * 0.55;
		}
		if (is(4.0)) { color = vec3(0.42); rough = 0.3; metal = 1.0; }
		if (is(5.0)) { color = strap * 0.7; rough = 0.8; threads = 1.0; }
		// The computer on the wrist: a dark glass with a few amber lines.
		if (is(6.0)) { vec2 p = 1.0 - UV; color = vec3(0.008); rough = 0.12; lamp = vec3(1.0, 0.45, 0.09) * step(0.62, fract(p.y * 7.0)) * step(0.1, p.x) * step(p.x, 0.35 + 0.5 * fract(sin(floor(p.y * 7.0) * 12.9) * 43.7)) * 0.9; }
	}
	shade = mix(1.0, shade, 0.9);
	color *= mix(0.55, 1.0, shade);
	vec3 n = NORMAL;
	if (kind.x < 2.5) {
		vec2 s = texture(nor, UV).xy * 2.0 - 1.0;
		float z = sqrt(max(0.0, 1.0 - dot(s, s)));
		s = s * 1.5 + (texture(weave, UV * vec2(17.0, 23.0)).xy - 0.5) * threads * 1.5;
		n = normalize(TANGENT * s.x + BINORMAL * s.y + NORMAL * z);
	}
	ALBEDO = color;
	ROUGHNESS = clamp(rough, 0.05, 1.0);
	METALLIC = metal;
	AO = shade;
	NORMAL = n;
	float rim = 1.0 - max(dot(VIEW, n), 0.0);
	EMISSION = lamp + color * (0.1 + 0.35 * rim * rim * rim) * shade;
}
