// What every prop's shader begins with: its tint, its own relief, the wind, and the light that has bounced around in the place.
#include "light.gdshaderinc"

/** What the map paints it with, in linear light. Each vertex says with its alpha how much of it it takes. */
instance uniform vec3 tint = vec3(1.0);
#ifdef BAKED
/** The part of the baked light picture that is this one's own: corner and size. */
instance uniform vec4 patch = vec4(0.0, 0.0, 1.0, 1.0);
varying vec2 light_uv;
#endif

/** Lays the relief of a normal map over the surface, both seen from the eye. Done here and not by NORMAL_MAP, because the baked light wants to know the result. */
vec3 relief(vec3 map, float strength, vec3 normal, vec3 tangent, vec3 binormal) {
	vec2 lie = (map.xy * 2.0 - 1.0) * strength;
	return normalize(tangent * lie.x + binormal * lie.y + normal * sqrt(max(1.0 - dot(map.xy * 2.0 - 1.0, map.xy * 2.0 - 1.0), 0.0025)));
}

// --- Wind: one field of gusts, so neighbours move together (client/gfx/wind.ts). ---
const vec3 WIND = vec3(0.8, 0.6, 1.0);
float gust(vec2 p, float time) {
	float along = dot(p, WIND.xy);
	return WIND.z * (0.55 + 0.3 * sin(along * 0.11 - time * 1.1) + 0.22 * sin(along * 0.37 + p.x * 0.13 - time * 2.3) + 0.12 * sin(p.y * 0.9 - time * 3.7));
}
/** How far the wind moves a corner that stands at `at` in the thing's own space, in that space. */
vec3 bend(vec3 at, mat4 model, float time, bool tree, bool leaf) {
	vec3 root = model[3].xyz, w = mat3(model) * at, push = vec3(0.0);
	float big = length(model[1].xyz), up = max(w.y, 0.0), out1 = length(w.xz), g = gust(root.xz + w.xz * 0.5, time), phase = dot(root.xz, vec2(1.7, 2.9));
	if (tree) {
		push.xz = WIND.xy * (up * up * 0.0024 / max(big, 0.4)) * (g + 0.25 * sin(time * 1.3 + phase));
		push.y = -out1 * 0.018 * sin(time * 1.9 + phase + atan(w.z, w.x) * 2.0) * g;
		if (leaf) push += vec3(sin(time * 5.3 + w.x * 2.1 + w.y * 1.7), sin(time * 6.1 + w.z * 2.7 + w.x), cos(time * 4.7 + w.z * 1.9 + w.y * 2.3)) * 0.018 * (0.4 + g) * min(out1, 1.5);
	} else {
		float part = clamp(up * 1.6, 0.0, 1.0);
		push.xz = WIND.xy * part * (0.05 * g + 0.03 * sin(time * 3.1 + phase + w.x * 3.0));
		push.y = sin(time * 4.3 + phase + (w.x + w.z) * 5.0) * 0.012 * out1 * g;
	}
	// Back into the space of the copy: its turn is a rotation times its size.
	return push * mat3(model) / dot(model[0].xyz, model[0].xyz);
}
