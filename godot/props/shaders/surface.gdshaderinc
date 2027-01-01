// A surface of the map on a prop: its picture, and the same picture much larger over it, so nobody sees it repeat (VARIED in client/gfx/materials.ts).
#include "prop.gdshaderinc"
uniform sampler2D paint : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D slopes : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D matter : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
/** How much brighter than its picture it is, how much of the metal in `matter` counts, and how often the picture repeats where the prop says once. */
uniform float gain = 1.0;
uniform float metal = 1.0;
uniform float often = 1.0;
varying flat float mean;

void vertex() {
	UV *= often;
	mean = max(dot(textureLod(paint, vec2(0.5), 12.0).rgb, vec3(0.333)), 0.02);
	COLOR.rgb *= mix(vec3(1.0), tint, COLOR.a);
#ifdef BAKED
	light_uv = patch.xy + UV2 * patch.zw;
#endif
}

void fragment() {
	vec3 near = texture(paint, UV).rgb, large = texture(paint, UV * 0.173 + 0.37).rgb, arm = texture(matter, UV).rgb;
	ALBEDO = near * mix(1.0, clamp(dot(large, vec3(0.333)) / mean, 0.55, 1.5), 0.55) * COLOR.rgb * gain;
	ROUGHNESS = arm.g; METALLIC = arm.b * metal; AO = mix(1.0, arm.r, 0.9);
	vec3 flat_normal = NORMAL;
	NORMAL = relief(texture(slopes, UV).rgb, 1.15, NORMAL, TANGENT, BINORMAL);
	#include "lit.gdshaderinc"
}
