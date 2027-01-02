// A prop that came with pictures of its own. SWAY: both sides are drawn, and the wind may bend it. LEAF, on top of that: cut out along the picture's alpha, and light shines through.
#include "res://shaders/place_light.gdshaderinc"
#include "own_light.gdshaderinc"
varying vec2 place_at;
uniform sampler2D picture : source_color, hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D slopes : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
/** Red is how open a spot is (where `shaded` says so), green how rough, blue how much of it is bare metal. */
uniform sampler2D arm : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D shine : source_color, hint_default_white, filter_linear_mipmap, repeat_enable;
uniform vec3 colour = vec3(1.0);
/** Light of its own, times `shine`. */
uniform vec3 glow = vec3(0.0);
uniform float metal = 0.0;
uniform float rough = 0.8;
uniform float shaded = 0.0;
#ifdef SWAY
/** 0 stands still, 1 is a small plant, 2 a tree. */
uniform int wind = 0;
/** Leaves tremble. */
uniform float trembles = 0.0;
#include "wind.gdshaderinc"
#endif
#ifdef LEAF
/** What is less solid than this is a hole. 0: nothing is. */
uniform float cut = 0.4;
/** The way to the sun. */
uniform vec3 sun = vec3(0.5789, 0.668, 0.4676);
#endif

void vertex() {
	place_at = place_uv(UV2, light_patch);
#ifdef SWAY
	if (wind > 0) VERTEX += sway(VERTEX, MODEL_MATRIX, TIME, wind == 2, trembles);
#endif
	COLOR.rgb *= mix(vec3(1.0), tint.rgb, COLOR.a);
}

void fragment() {
	vec4 seen = texture(picture, UV);
	vec3 a = texture(arm, UV).rgb;
	vec2 slope = texture(slopes, UV).xy;
	ALBEDO = seen.rgb * colour * COLOR.rgb;
	ROUGHNESS = a.g * rough;
	METALLIC = a.b * metal;
	AO = mix(1.0, a.r, shaded);
	EMISSION = glow * texture(shine, UV).rgb;
	NORMAL_MAP = vec3(slope, 1.0);
#ifdef LEAF
	ALPHA = seen.a;
	ALPHA_SCISSOR_THRESHOLD = cut;
	ALPHA_ANTIALIASING_EDGE = cut * 0.75;
	ALPHA_TEXTURE_COORDINATE = UV * vec2(textureSize(picture, 0));
	// Light comes through from behind, and leaves do not shade themselves, or none could.
	BACKLIGHT = vec3(0.62, 0.68, 0.23);
	LIGHT_VERTEX += (VIEW_MATRIX * vec4(sun, 0.0)).xyz * 0.14;
	// They shade each other from most of the sky they would mirror. Without this they turn pale blue.
	SPECULAR = 0.15;
#endif
	if (light_patch.z > 0.0 || own_sky >= 0.0) {
		vec3 bent = bend(NORMAL, TANGENT, BINORMAL, slope, 1.0);
		PlaceLit l = light_patch.z > 0.0 ? place_lit(place_at, NORMAL, bent, VIEW_MATRIX) : own_lit(bent, VIEW, INV_VIEW_MATRIX);
#ifdef LEAF
		// What reaches a leaf in the shade has come through other leaves: less blue than the open sky. And the light of the sky comes through as well, so nothing green looks grey from below.
		l.irradiance.rgb = mix(l.irradiance.rgb, dot(l.irradiance.rgb, vec3(0.3, 0.55, 0.15)) * vec3(1.0, 1.06, 0.72), 0.6) * vec3(1.4, 1.44, 1.2);
#endif
		IRRADIANCE = l.irradiance;
		RADIANCE = l.radiance;
	}
}
