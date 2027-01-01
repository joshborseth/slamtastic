shader_type spatial;
render_mode blend_mix, depth_draw_never, diffuse_lambert, specular_occlusion_disabled;
// Paint, signs and posters on walls and floors. UV2 is the place in the light map of the wall they are on.
#include "res://shaders/place_light.gdshaderinc"
varying vec2 place_at;
uniform sampler2D picture : source_color, filter_linear_mipmap_anisotropic, repeat_disable;

void vertex() { place_at = place_uv(UV2, light_patch); }

void fragment() {
	vec4 c = texture(picture, UV);
	ALBEDO = c.rgb * COLOR.rgb;
	ALPHA = c.a * COLOR.a;
	ROUGHNESS = 0.72;
	if (light_patch.z > 0.0) { PlaceLit l = place_lit(place_at, NORMAL, NORMAL, VIEW_MATRIX); IRRADIANCE = l.irradiance; RADIANCE = l.radiance; }
}
