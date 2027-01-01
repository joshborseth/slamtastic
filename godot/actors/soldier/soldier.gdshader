shader_type spatial;
render_mode diffuse_lambert, specular_schlick_ggx, cull_back;
// Soldiers, and the guns in their hands. What has to be read at once comes before everything else: which side somebody is on.
// The side's colour is the viewer's own choice, so it is a number of each mesh and never part of a picture.

uniform sampler2D colour : source_color, filter_linear_mipmap, repeat_disable; // alpha: how much of it takes the side's colour
uniform sampler2D slope : hint_normal, filter_linear_mipmap, repeat_disable;
uniform sampler2D stuff : filter_linear_mipmap, repeat_disable, hint_default_white; // open to the sky, rough, metal, glowing
/** Guns take less of a side than people do. */
uniform float people = 1.0;

instance uniform vec4 side : source_color = vec4(0.3, 0.55, 1.0, 1.0);
/** 1 while they live. Their lamps and the light on their edges go out with them. */
instance uniform float live = 1.0;

varying float far;
varying float edge;

float light_of(vec3 c) { return dot(c, vec3(0.25, 0.65, 0.1)); }

void vertex() {
	// By how large they are in the picture, not by metres: looking through a scope brings them near.
	float off = length((MODELVIEW_MATRIX * vec4(0.0, 1.0, 0.0, 1.0)).xyz) * 1.78 / abs(PROJECTION_MATRIX[1][1]);
	far = smoothstep(4.0, 34.0, off);
	edge = mix(0.5, 1.5, far) * smoothstep(3.0, 8.0, off);
}

void fragment() {
	vec4 c = texture(colour, UV);
	vec4 s = texture(stuff, UV);
	vec3 pure = side.rgb / max(light_of(side.rgb), 0.02);
	vec3 bright = side.rgb / max(max(side.r, side.g), max(side.b, 0.02));
	float l = light_of(c.rgb);
	vec3 a = mix(c.rgb, min(pure * l, vec3(0.9)), c.a * step(0.5, people));
	// From afar cloth and gear take on more of the side, light and dark as they are.
	a = mix(a, pure * max(l, 0.03 * far), mix(0.05, 0.48, far) * people);
	ALBEDO = a;
	NORMAL_MAP = texture(slope, UV).xyz;
	ROUGHNESS = s.g;
	METALLIC = s.b * 0.8;
	SPECULAR = mix(0.25, 0.5, s.b);
	AO = s.r;
	AO_LIGHT_AFFECT = 0.25;
	// As if a lamp of the side's colour stood behind them, up on the right. It stays at the edge, and close by there is none.
	float rim = 1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0);
	float from = 0.25 + 0.75 * clamp(dot(NORMAL, vec3(0.45, 0.8, -0.4)) * 1.2 + 0.25, 0.0, 1.0);
	float up = 0.4 + 0.6 * clamp((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).y * NORMAL.y + 0.4, 0.0, 1.0);
	EMISSION = live * (bright * pow(rim, mix(5.0, 3.2, far)) * from * edge * mix(0.5, 1.0, people) + a * mix(0.35, 0.8, far) * up * people + bright * s.a * 1.1 * step(0.5, people));
}
