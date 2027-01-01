// A prop that came with pictures of its own. LEAF lets light through and is cut out along the picture's alpha, WIND_TREE and WIND_PLANT bend it.
#include "prop.gdshaderinc"
uniform sampler2D paint : source_color, hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D slopes : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D matter : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D shine : source_color, hint_default_white, filter_linear_mipmap, repeat_enable;
uniform vec3 hue = vec3(1.0);
uniform vec3 light = vec3(0.0);
uniform float metal = 0.0;
uniform float rough = 0.8;
/** 1 where the red of `matter` says how deep a corner lies. */
uniform float shaded = 0.0;
/** What is less solid than this is a hole. 0: nothing is. */
uniform float cut = 0.0;
/** The way to the sun, for leaves. */
uniform vec3 sun = vec3(0.5787, 0.6677, 0.4674);

void vertex() {
#ifdef WIND_TREE
	#ifdef LEAF
	VERTEX += bend(VERTEX, MODEL_MATRIX, TIME, true, true);
	#else
	VERTEX += bend(VERTEX, MODEL_MATRIX, TIME, true, false);
	#endif
#endif
#ifdef WIND_PLANT
	VERTEX += bend(VERTEX, MODEL_MATRIX, TIME, false, false);
#endif
	COLOR.rgb *= mix(vec3(1.0), tint, COLOR.a);
#ifdef BAKED
	light_uv = patch.xy + UV2 * patch.zw;
#endif
}

void fragment() {
	vec4 seen = texture(paint, UV);
	vec3 arm = texture(matter, UV).rgb;
	ALBEDO = seen.rgb * hue * COLOR.rgb;
	ROUGHNESS = arm.g * rough; METALLIC = arm.b * metal; AO = mix(1.0, arm.r, shaded);
	EMISSION = light * texture(shine, UV).rgb;
	vec3 flat_normal = NORMAL;
	NORMAL = relief(texture(slopes, UV).rgb, 1.0, NORMAL, TANGENT, BINORMAL);
#ifdef LEAF
	if (cut > 0.0) {
		ALPHA = seen.a; ALPHA_SCISSOR_THRESHOLD = cut; ALPHA_ANTIALIASING_EDGE = cut * 0.75; ALPHA_TEXTURE_COORDINATE = UV * vec2(textureSize(paint, 0));
	}
	// Light shines through from behind, and leaves do not shade themselves, or none could.
	BACKLIGHT = vec3(0.62, 0.68, 0.23);
	LIGHT_VERTEX += (VIEW_MATRIX * vec4(sun, 0.0)).xyz * 0.14;
	// They shade each other from most of the sky they would mirror. Without this they turn pale blue.
	SPECULAR = 0.15;
#endif
	#include "lit.gdshaderinc"
}
