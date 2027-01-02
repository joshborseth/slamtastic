// res://shaders/molten.gdshader for props. Written by tools/godot/props.py: change that one and run this.
shader_type spatial;
render_mode diffuse_lambert, specular_occlusion_disabled, cull_disabled;
// Liquid iron: it runs along v, brightest where its skin tears.
#include "res://shaders/place_light.gdshaderinc"
#include "own_light.gdshaderinc"

varying vec2 place_at;

uniform sampler2D noise : filter_linear_mipmap, repeat_enable, hint_default_white;
varying vec3 world;

void vertex() {
	place_at = place_uv(UV2, light_patch);
	world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	float slow = texture(noise, UV * vec2(0.5, 0.3) - vec2(0.0, TIME * 0.02)).b;
	float skin = texture(noise, UV * vec2(0.9, 0.5) + vec2(slow * 0.16, slow * 0.1 - TIME * 0.045)).r, thick = skin * 0.8 + slow * 0.32;
	float crust = smoothstep(0.42, 0.66, thick), rim = 1.0 - smoothstep(0.0, 0.14, abs(thick - 0.5));
	vec3 hot = mix(vec3(9.0, 4.1, 0.75), vec3(1.3, 0.17, 0.014), crust) + vec3(5.0, 2.3, 0.4) * rim;
	ALBEDO = vec3(0.0015, 0.001, 0.0006);
	ROUGHNESS = 0.6;
	EMISSION = hot * COLOR.rgb * (0.92 + 0.08 * sin(TIME * 5.0 + world.x * 0.7 + world.z));
	if (light_patch.z > 0.0) {
		PlaceLit l = place_lit(place_at, NORMAL, NORMAL, VIEW_MATRIX);
		IRRADIANCE = l.irradiance;
		RADIANCE = l.radiance;
	} else if (own_sky >= 0.0) {
		PlaceLit l = own_lit(NORMAL, VIEW, INV_VIEW_MATRIX);
		IRRADIANCE = l.irradiance;
		RADIANCE = l.radiance;
	}
}
