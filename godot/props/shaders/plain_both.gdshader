// res://shaders/plain.gdshader for props. Written by tools/godot/props.py: change that one and run this.
shader_type spatial;
render_mode diffuse_lambert, specular_occlusion_disabled, cull_disabled;
// A surface without a picture, in the colour it is painted: blind panes, bright steel and brass, lamps, glowing iron.
#include "res://shaders/place_light.gdshaderinc"
#include "own_light.gdshaderinc"

varying vec2 place_at;

uniform vec3 colour = vec3(1.0);
uniform float rough = 0.3;
uniform float metal = 0.0;
/** Light of its own, times the paint. */
uniform vec3 shine = vec3(0.0);
uniform sampler2D slopes : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float relief = 0.0;

void vertex() {
	place_at = place_uv(UV2, light_patch);
	COLOR.rgb *= mix(vec3(1.0), tint.rgb, COLOR.a);
}

void fragment() {
	ALBEDO = colour * COLOR.rgb;
	ROUGHNESS = rough;
	METALLIC = metal;
	EMISSION = shine * COLOR.rgb;
	vec3 bent = NORMAL;
	if (relief > 0.0) {
		vec2 slope = texture(slopes, UV).xy;
		NORMAL_MAP = vec3(slope, 1.0);
		NORMAL_MAP_DEPTH = relief;
		bent = bend(NORMAL, TANGENT, BINORMAL, slope, relief);
	}
	if (light_patch.z > 0.0) {
		PlaceLit l = place_lit(place_at, NORMAL, bent, VIEW_MATRIX);
		IRRADIANCE = l.irradiance;
		RADIANCE = l.radiance;
	} else if (own_sky >= 0.0) {
		PlaceLit l = own_lit(bent, VIEW, INV_VIEW_MATRIX);
		IRRADIANCE = l.irradiance;
		RADIANCE = l.radiance;
	}
}
