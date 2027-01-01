shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
// What guns are made of: steel, polymer and paint out of each gun's own sheet. client/gfx/gunskin.ts, without the camouflages.
#include "lens.gdshaderinc"

/** Alpha: where the paint goes. */
uniform sampler2D base : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D nor : hint_normal, filter_linear_mipmap_anisotropic, repeat_disable;
/** Corners in red, roughness in green, metal in blue, rubbed edges in the alpha. */
uniform sampler2D arm : hint_default_white, filter_linear_mipmap_anisotropic, repeat_disable;
/** Grain and clouds for all guns: fine relief in red and green, grain in blue, clouds in the alpha. */
uniform sampler2D fine : filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec3 paint : source_color = vec3(0.231, 0.255, 0.286);
varying vec3 gun_at;
varying vec3 gun_up;

void vertex() {
	gun_at = VERTEX;
	gun_up = NORMAL;
	POSITION = through_lens((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, PROJECTION_MATRIX);
}

vec2 lay(vec3 p, int a) { return a == 0 ? p.zy : a == 1 ? p.zx : p.xy; }
vec3 across(vec2 d, int a) { return a == 0 ? vec3(0.0, d.y, d.x) : a == 1 ? vec3(d.y, 0.0, d.x) : vec3(d.x, d.y, 0.0); }

void fragment() {
	// The grain is laid on from the side, from above or from the front, whichever a spot faces most. The two best melt into each other where they meet.
	vec3 n = normalize(gun_up), a = abs(n) * vec3(1.12, 1.0, 1.0), dx = dFdx(gun_at), dy = dFdy(gun_at);
	int one = a.x > a.y ? (a.x > a.z ? 0 : 2) : (a.y > a.z ? 1 : 2);
	float top = max(a.x, max(a.y, a.z));
	a[one] = -1.0;
	int two = a.x > a.y ? (a.x > a.z ? 0 : 2) : (a.y > a.z ? 1 : 2);
	float both = 0.5 - 0.5 * smoothstep(0.0, 0.14, top - a[two]);
	vec4 grain = mix(textureGrad(fine, lay(gun_at, one) * 15.0, lay(dx, one) * 15.0, lay(dy, one) * 15.0), textureGrad(fine, lay(gun_at, two) * 15.0, lay(dx, two) * 15.0, lay(dy, two) * 15.0), both);
	vec4 cloud = mix(textureGrad(fine, lay(gun_at, one) * 3.3 + 0.37, lay(dx, one) * 3.3, lay(dy, one) * 3.3), textureGrad(fine, lay(gun_at, two) * 3.3 + 0.37, lay(dx, two) * 3.3, lay(dy, two) * 3.3), both);

	vec4 sheet = texture(base, UV), kind = texture(arm, UV);
	float rough = kind.g, metal = kind.b, rubbed = kind.a;
	vec3 color = sheet.rgb * vec3(1.02, 1.0, 0.97), ratio = clamp(sheet.rgb / 0.2159, 0.3, 2.2);
	vec3 tone = mix(vec3(dot(paint, vec3(0.3, 0.6, 0.1))), paint, 0.8) * vec3(1.35, 1.29, 1.2) + 0.006;
	// Bare steel and black polymer: rubbed edges shine, and hands have polished what they touch.
	float worn = smoothstep(0.35, 1.1, rubbed + (grain.b - 0.5) * 0.9 + (cloud.a - 0.5) * 0.9);
	bool steel = metal > 0.5;
	color = mix(color, steel ? vec3(0.3, 0.295, 0.285) : color * 1.7 + 0.008, worn * (steel ? 0.75 : 0.5));
	rough = clamp(rough + (grain.b - 0.5) * 0.22 + (cloud.a - 0.5) * 0.2 - worn * 0.14, 0.12, 1.0);
	// Paint chips off along the edges: first a dark rim of primer, then steel. On plastic it only gets paler.
	float chip = rubbed * 0.95 + (grain.b - 0.5) * 0.75 + (cloud.a - 0.5) * 1.1, bare = smoothstep(0.62, 0.74, chip), rim = smoothstep(0.45, 0.62, chip) - bare;
	vec3 c = tone * ratio;
	c = mix(c * (1.0 - rim * 0.4), steel ? vec3(0.34, 0.33, 0.315) : c * 1.5 + 0.02, bare);
	float r = mix(0.42 + (grain.b - 0.5) * 0.2 + (cloud.a - 0.5) * 0.16, 0.32 + (grain.b - 0.5) * 0.3, bare);
	color = mix(color, c, sheet.a);
	metal = mix(metal, steel ? bare : 0.0, sheet.a);
	rough = mix(rough, r, sheet.a);

	// Oil and dust sit where nothing rubs.
	ALBEDO = color * mix(0.72, 1.0, kind.r);
	ROUGHNESS = rough;
	METALLIC = metal;
	SPECULAR = 0.4;
	AO = kind.r;
	vec2 s = texture(nor, UV).xy * 2.0 - 1.0;
	vec3 bump = across(grain.xy - 0.5, one) * 0.22;
	NORMAL = normalize(TANGENT * s.x + BINORMAL * s.y + NORMAL * sqrt(max(0.0, 1.0 - dot(s, s))) + mat3(VIEW_MATRIX * MODEL_MATRIX) * bump);
}
