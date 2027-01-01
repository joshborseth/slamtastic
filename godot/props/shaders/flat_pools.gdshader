shader_type spatial;
render_mode blend_mix, depth_draw_never, diffuse_lambert, specular_occlusion_disabled;
// Rain that has not dried yet: a damp rim, and in the middle still water (PUDDLE and DRY in client/gfx/decals.ts).
#include "res://shaders/place_light.gdshaderinc"
varying vec2 place_at;
varying vec3 world;
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;

void vertex() { place_at = place_uv(UV2, light_patch); world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }

void fragment() {
	float still = 1.0 - length(UV * 2.0 - 1.0) + (texture(noise, world.xz * 0.19).r * 0.75 + texture(noise, world.zx * 0.061).r * 0.6 - 0.66) * 0.95;
	float damp = smoothstep(0.04, 0.42, still), pool = smoothstep(0.34, 0.52, still);
	ALBEDO = vec3(0.022, 0.023, 0.022);
	ALPHA = (damp + pool) * 0.42 * COLOR.a;
	ROUGHNESS = mix(0.75, 0.03, pool);
	if (light_patch.z > 0.0) {
		PlaceLit l = place_lit(place_at, NORMAL, NORMAL, VIEW_MATRIX);
		IRRADIANCE = l.irradiance;
		// Far off it hardly ever mirrors the sky but what stands around, in the light of the place, and only near one's feet the sky.
		vec3 go = (INV_VIEW_MATRIX * vec4(reflect(-VIEW, NORMAL), 0.0)).xyz;
		float level = max(length(go.xz), 0.01), sky = smoothstep(-0.08, 0.12, go.y / level - 0.3 - 0.4 * textureLod(noise, go.xz / level * 0.3, 2.0).r);
		RADIANCE = vec4(l.irradiance.rgb * 0.55, 1.0 - sky * (1.0 - l.radiance.a));
	}
}
