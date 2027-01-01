// The light a prop without a patch in the light map stands in: what the browser game baked for just this one (the last part of public/maps/foundry.light). Godot's probes lie two
// metres apart and mix what is on both sides of a wall, so a trunk by a lamp would be lit from the yard behind. What moves about has none of this and takes Godot's probes.
// For red, green and blue: the mean, and the way it grows over x, y and z.
instance uniform vec4 own_red = vec4(0.0);
instance uniform vec4 own_green = vec4(0.0);
instance uniform vec4 own_blue = vec4(0.0);
/** How much of the sky it sees. Below 0: no light of its own. */
instance uniform float own_sky = -1.0;

/** `bent` is the normal and `view` the way to the eye, both as the eye sees them. */
PlaceLit own_lit(vec3 bent, vec3 view, mat4 to_world) {
	PlaceLit l;
	vec3 n = (to_world * vec4(bent, 0.0)).xyz, away = (to_world * vec4(reflect(-view, bent), 0.0)).xyz, mean = vec3(own_red.x, own_green.x, own_blue.x);
	l.irradiance = vec4(max(mean + 2.0 * vec3(dot(own_red.yzw, n), dot(own_green.yzw, n), dot(own_blue.yzw, n)), mean * 0.5), 1.0);
	// It mirrors the sky as far as it sees it, and the light of the room for the rest.
	l.radiance = vec4(max(mean + 3.0 * vec3(dot(own_red.yzw, away), dot(own_green.yzw, away), dot(own_blue.yzw, away)), mean * 0.4), 1.0 - smoothstep(0.0, 0.6, own_sky));
	return l;
}
