// Light on small solid things, for shaders that Godot does not light.
vec3 on_solid(vec3 n, vec3 e, vec3 c, float shine, float sun, vec3 mean, vec3 lean, vec3 lamp, vec3 to_lamp) {
	vec3 h = normalize(e + sun_way), light = sun_tint * sun;
	vec3 o = c * (light * max(dot(n, sun_way), 0.0) + mean * (1.0 + dot(n, lean)) + lamp * max(dot(n, to_lamp) * 0.8 + 0.2, 0.0) * 1.6);
	return o + shine * (light * 4.7 * pow(max(dot(n, h), 0.0), 50.0) + mean * 0.5 * pow(1.0 - clamp(dot(n, e), 0.0, 1.0), 3.0));
}
