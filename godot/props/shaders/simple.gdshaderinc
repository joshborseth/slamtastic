// Surfaces without a picture, one word each before this is included: GLASS, blind panes with a good part of the sky in them. LAMP shines in the colour it is painted. METAL is bare and takes its colour from its paint: bronze, brass, bright steel. MOLTEN is liquid iron.
#include "prop.gdshaderinc"
#ifdef METAL
uniform sampler2D slopes : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
#endif
#ifdef MOLTEN
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
#endif

void vertex() {
	COLOR.rgb *= mix(vec3(1.0), tint, COLOR.a);
#ifdef BAKED
	light_uv = patch.xy + UV2 * patch.zw;
#endif
}

void fragment() {
	vec3 flat_normal = NORMAL;
#ifdef GLASS
	ALBEDO = vec3(0.1095, 0.162, 0.1878) * COLOR.rgb; ROUGHNESS = 0.08; METALLIC = 0.88;
#endif
#ifdef LAMP
	ALBEDO = vec3(0.0); ROUGHNESS = 1.0; EMISSION = vec3(5.0) * COLOR.rgb;
#endif
#ifdef METAL
	ALBEDO = COLOR.rgb; ROUGHNESS = 0.3; METALLIC = 1.0;
	NORMAL = relief(texture(slopes, UV).rgb, 1.0, NORMAL, TANGENT, BINORMAL);
#endif
#ifdef MOLTEN
	// It runs along v, brightest where its skin tears.
	vec2 uv = vec2(UV.x, 1.0 - UV.y);
	vec3 world = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float slow = texture(noise, uv * vec2(0.5, 0.3) - vec2(0.0, TIME * 0.02)).b, skin = texture(noise, uv * vec2(0.9, 0.5) + vec2(slow * 0.16, slow * 0.1 - TIME * 0.045)).r;
	float crust = smoothstep(0.42, 0.66, skin * 0.8 + slow * 0.32), rim = 1.0 - smoothstep(0.0, 0.14, abs(skin * 0.8 + slow * 0.32 - 0.5));
	vec3 hot = mix(vec3(9.0, 4.1, 0.75), vec3(1.3, 0.17, 0.014), crust) + vec3(5.0, 2.3, 0.4) * rim;
	ALBEDO = vec3(0.0015, 0.0009, 0.0006); ROUGHNESS = 0.6;
	EMISSION = hot * COLOR.rgb * (0.92 + 0.08 * sin(TIME * 5.0 + world.x * 0.7 + world.z));
#endif
	#include "lit.gdshaderinc"
}
