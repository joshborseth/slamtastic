// res://shaders/surface.gdshader for props. Written by tools/godot/props.py: change that one and run this.
shader_type spatial;
render_mode diffuse_lambert, specular_occlusion_disabled, cull_disabled;
// A surface of the map that has a picture: brick, concrete, sheet iron, floors. For brushes and props alike. See place_light.gdshaderinc for what each thing can set for itself.
#include "res://shaders/place_light.gdshaderinc"
#include "own_light.gdshaderinc"

varying vec2 place_at;

uniform sampler2D picture : source_color, filter_linear_mipmap_anisotropic, repeat_enable, hint_default_white;
uniform sampler2D slopes : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
/** Red is how open a spot is, green how rough, blue how much of it is bare metal. */
uniform sampler2D arm : filter_linear_mipmap, repeat_enable, hint_default_white;
uniform sampler2D noise : filter_linear_mipmap, repeat_enable, hint_default_white;
uniform float gain = 1.0;
uniform float metal = 1.0;
uniform float repeat = 1.0;

varying flat float mean_light;
varying vec3 world;
/** On brushes: how far along the face and how far up it, in metres, and how wide and high the face is. The last is 0 on floors and on props. */
varying vec4 face;

void vertex() {
	place_at = place_uv(UV2, light_patch);
	UV *= repeat;
	world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	face = light_patch.z >= 1.0 ? CUSTOM0 : vec4(0.0);
	// How bright the picture is on the whole: its smallest copy says so.
	mean_light = max(dot(textureLod(picture, vec2(0.5), 12.0).rgb, vec3(0.333)), 0.02);
	COLOR.rgb *= mix(vec3(1.0), tint.rgb, COLOR.a);
}

void fragment() {
	// Large surfaces repeat. A second, larger look at the picture hides it.
	float tone = dot(texture(picture, UV * 0.173 + 0.37).rgb, vec3(0.333)) / mean_light;
	vec3 c = texture(picture, UV).rgb * gain * COLOR.rgb * mix(1.0, clamp(tone, 0.55, 1.5), 0.55);
	if (face.w > 0.3) {
		// Dirt gathers at the foot of a wall, rain draws lines down from the top, corners are rubbed bare.
		float along = face.x + world.x * 0.7 + world.z * 0.6, up = face.y, down = face.w - up;
		float rim = min(min(face.x, face.z - face.x), min(up, down)), high = min(face.w, 2.6);
		vec4 slow = texture(noise, vec2(along, world.y) * 0.13), fine = texture(noise, vec2(along, world.y) * 0.9);
		float runs = smoothstep(0.42, 0.9, texture(noise, vec2(along * 0.31, world.y * 0.045)).g) * (1.0 - smoothstep(0.0, high, down)) * (0.35 + slow.a);
		float foot = (1.0 - smoothstep(0.0, 0.55 + slow.a * 0.5, up)) * (0.35 + 0.65 * fine.b);
		c *= mix(vec3(1.0), vec3(0.56, 0.5, 0.43), clamp(runs * 0.75 + foot * 0.7, 0.0, 1.0));
		c = mix(c, c * 1.35 + 0.02, (1.0 - smoothstep(0.0, 0.035 * fine.r * fine.r + 0.004, rim - 0.006)) * 0.7);
	}
	vec3 a = texture(arm, UV).rgb;
	vec2 slope = texture(slopes, UV).xy;
	ALBEDO = c;
	ROUGHNESS = a.g;
	METALLIC = a.b * metal;
	AO = 1.0 + (a.r - 1.0) * 0.9;
	NORMAL_MAP = vec3(slope, 1.0);
	NORMAL_MAP_DEPTH = 1.15;
	if (light_patch.z > 0.0) {
		PlaceLit l = place_lit(place_at, NORMAL, bend(NORMAL, TANGENT, BINORMAL, slope, 1.15), VIEW_MATRIX);
		IRRADIANCE = l.irradiance;
		RADIANCE = l.radiance;
	} else if (own_sky >= 0.0) {
		PlaceLit l = own_lit(bend(NORMAL, TANGENT, BINORMAL, slope, 1.15), VIEW, INV_VIEW_MATRIX);
		IRRADIANCE = l.irradiance;
		RADIANCE = l.radiance;
	}
}
