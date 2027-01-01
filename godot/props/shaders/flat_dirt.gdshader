shader_type spatial;
render_mode unshaded, blend_mul, depth_draw_never, shadows_disabled, fog_disabled, ambient_light_disabled;
// Stains, leaks, cracks: they only darken what is under them. The alpha of the corners says how much.
uniform sampler2D picture : source_color, filter_linear_mipmap_anisotropic, repeat_disable;

void fragment() {
	vec3 c = texture(picture, UV).rgb;
	c = mix(c, c * COLOR.rgb, 1.0 - dot(c, vec3(0.3333)));
	ALBEDO = mix(vec3(1.0), c, COLOR.a);
}
