// One field of gusts for everything that bends, so neighbours move together (client/gfx/wind.ts).

/** Which way it blows, over x and z, and how hard. */
const vec3 WIND = vec3(0.8, 0.6, 1.0);
/** How hard it blows at a place just now, 0 to about 1.6. */
float gust(vec2 p, float time) {
	float along = dot(p, WIND.xy);
	return WIND.z * (0.55 + 0.3 * sin(along * 0.11 - time * 1.1) + 0.22 * sin(along * 0.37 + p.x * 0.13 - time * 2.3) + 0.12 * sin(p.y * 0.9 - time * 3.7));
}
/** How far the wind moves a corner that stands at `at` in the thing's own space, in that space. */
vec3 sway(vec3 at, mat4 model, float time, bool tree, float leaf) {
	vec3 root = model[3].xyz, w = mat3(model) * at, push = vec3(0.0);
	float big = length(model[1].xyz), up = max(w.y, 0.0), out1 = length(w.xz), g = gust(root.xz + w.xz * 0.5, time), phase = dot(root.xz, vec2(1.7, 2.9));
	if (tree) {
		push.xz = WIND.xy * (up * up * 0.0024 / max(big, 0.4)) * (g + 0.25 * sin(time * 1.3 + phase));
		push.y = -out1 * 0.018 * sin(time * 1.9 + phase + atan(w.z, w.x) * 2.0) * g;
		push += vec3(sin(time * 5.3 + w.x * 2.1 + w.y * 1.7), sin(time * 6.1 + w.z * 2.7 + w.x), cos(time * 4.7 + w.z * 1.9 + w.y * 2.3)) * leaf * 0.018 * (0.4 + g) * min(out1, 1.5);
	} else {
		float part = clamp(up * 1.6, 0.0, 1.0);
		push.xz = WIND.xy * part * (0.05 * g + 0.03 * sin(time * 3.1 + phase + w.x * 3.0));
		push.y = sin(time * 4.3 + phase + (w.x + w.z) * 5.0) * 0.012 * out1 * g;
	}
	// Back into the space of the copy: its turn is a rotation times its size.
	return push * mat3(model) / dot(model[0].xyz, model[0].xyz);
}
