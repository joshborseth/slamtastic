shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_occlusion_disabled, alpha_to_coverage;
// Banners, awnings and strings of flags in the wind (client/gfx/cloth.ts). CUSTOM0: how loose a spot is, where in the gusts the cloth begins, how far the wind pushes it
// (below zero there is a wall behind it), how much it ripples. UV2: metres across and down. TANGENT: the way across.
#include "wind.gdshaderinc"
uniform sampler2D picture : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D weave : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 sun = vec3(0.5789, 0.668, 0.4676);

void vertex() {
	vec4 c = CUSTOM0;
	float g = gust(VERTEX.xz, TIME), k = 0.35 + 0.65 * g, a = UV2.y * 3.1 - TIME * 3.6 + c.y + UV2.x * 0.9, b = UV2.x * 5.3 + UV2.y * 2.1 - TIME * 5.7 + c.y * 2.0;
	float lean = dot(WIND.xy, NORMAL.xz) * g, d = (c.z < 0.0 ? -c.z * 0.55 * abs(lean) : c.z * lean) + c.w * k * (sin(a) * 0.65 + sin(b) * 0.35), slope = 1.0;
	// With a wall right behind it cloth lifts off and falls back, but never goes through.
	if (c.z < 0.0) { float s = sqrt(d * d + 0.003); slope = 0.5 + 0.5 * d / s; d = 0.5 * (d + s); }
	vec2 tilt = slope * c.x * c.w * k * vec2(cos(a) * 0.585 + cos(b) * 1.85, cos(a) * 2.0 + cos(b) * 0.735);
	vec3 down = cross(TANGENT, NORMAL), out1 = NORMAL;
	VERTEX += out1 * d * c.x;
	VERTEX.y += abs(d * c.x) * c.x * 0.25;
	NORMAL = normalize(out1 - TANGENT * tilt.x - down * tilt.y);
	TANGENT = normalize(TANGENT + out1 * tilt.x); BINORMAL = -cross(NORMAL, TANGENT);
}

void fragment() {
	vec4 seen = texture(picture, UV);
	ALBEDO = seen.rgb;
	ROUGHNESS = 0.86;
	NORMAL_MAP = vec3(texture(weave, UV2 * 2.2).xy, 1.0);
	NORMAL_MAP_DEPTH = 0.8;
	ALPHA = seen.a;
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	ALPHA_ANTIALIASING_EDGE = 0.35;
	ALPHA_TEXTURE_COORDINATE = UV * vec2(textureSize(picture, 0));
	// The sun shines through, and the shadow of a cloth must not fall on its own back, or none could.
	BACKLIGHT = 0.62 * (0.35 + 0.65 * seen.rgb / max(max(seen.r, seen.g), max(seen.b, 0.02)));
	LIGHT_VERTEX += (VIEW_MATRIX * vec4(sun, 0.0)).xyz * 0.16;
}
