shader_type spatial;
render_mode unshaded, fog_disabled, blend_add, cull_disabled, depth_draw_never, depth_test_disabled, shadows_disabled, skip_vertex_transform;
// Sparks from a tap or a broken cable, and the glow where they come from: worked out on the card alone (client/gfx/hot.ts).
// CUSTOM0: the way they go and how fast, below zero for the glow. CUSTOM1: colour and seconds between bursts. CUSTOM2: dice, and where in its turn the burst is. UV2.x: how far down the floor is.
#include "air.gdshaderinc"
varying flat float glows;
varying vec3 shine;
const vec4 NOWHERE = vec4(0.0, 0.0, -2.0, 1.0);

void vertex() {
	vec3 at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; float deep_floor = UV2.x; vec4 seed = CUSTOM2;
	glows = step(CUSTOM0.w, 0.0);
	vec2 q = UV * 2.0 - 1.0;
	if (glows > 0.5) {
		float lit = burst(TIME, CUSTOM1.w, seed.w) * (0.55 + 0.45 * hash(floor(TIME * 27.0) + seed.w));
		vec4 p = VIEW_MATRIX * vec4(at, 1.0); p.xy += q * (0.7 + 0.12 * -CUSTOM0.w);
		shine = mix(CUSTOM1.rgb, vec3(1.0), 0.35) * lit * 2.2; VERTEX = p.xyz; POSITION = lit > 0.0 ? PROJECTION_MATRIX * p : NOWHERE;
	} else {
		float life = 0.45 + 0.8 * seed.x * seed.x, turn = TIME / life + seed.y * 17.0, age = fract(turn) * life, id = mod(floor(turn), 997.0) + seed.z * 53.0, born = TIME - age;
		vec3 dice = vec3(hash(id), hash(id + 1.7), hash(id + 3.1)) - 0.5, v = normalize(CUSTOM0.xyz + dice * 1.5) * CUSTOM0.w * (0.35 + 0.9 * hash(id + 5.3));
		// Thrown, falling, and once off the floor.
		float hit = (v.y + sqrt(v.y * v.y + 19.6 * max(deep_floor, 0.01))) / 9.8, t = min(age, hit), after = max(age - hit, 0.0);
		vec3 p = at + v * t - vec3(0.0, 4.9 * t * t, 0.0), now = v - vec3(0.0, 9.8 * t, 0.0);
		if (after > 0.0) { vec3 b = vec3(now.x * 0.5, -now.y * 0.36, now.z * 0.5) + dice.zxy * 1.2; p += b * after - vec3(0.0, 4.9 * after * after, 0.0); p.y = max(p.y, at.y - deep_floor + 0.01); now = b - vec3(0.0, 9.8 * after, 0.0); }
		vec4 a = VIEW_MATRIX * vec4(p, 1.0), b = VIEW_MATRIX * vec4(p - now * min(0.022, age), 1.0);
		vec2 along = b.xy - a.xy; along /= max(length(along), 0.0001);
		// Never thinner than a pixel.
		float wide = max(0.0035, -a.z * 0.0011), k = UV.y, cool = age / life; vec4 c = mix(a, b, k);
		c.xy += along * (k * 2.0 - 1.0) * wide + vec2(-along.y, along.x) * q.x * wide;
		shine = mix(mix(CUSTOM1.rgb, vec3(1.0, 0.9, 0.7), 0.65), CUSTOM1.rgb * vec3(1.0, 0.45, 0.25), cool) * (1.0 - cool * cool) * (5.0 - 3.0 * k) * (0.7 + 0.6 * hash(id + 9.0)) * min(1.0, 0.0035 / wide * 2.5);
		VERTEX = c.xyz; POSITION = burst(born, CUSTOM1.w, seed.w) > 0.5 && a.z < -0.1 ? PROJECTION_MATRIX * c : NOWHERE;
	}
}

void fragment() {
	vec2 q = UV * 2.0 - 1.0; float r = length(q), edge = max(1.0 - r, 0.0);
	ALBEDO = shine * (glows > 0.5 ? edge * edge * (0.05 / (r * r * 6.0 + 0.012) + 0.1) * soft(SCREEN_UV, INV_PROJECTION_MATRIX, VERTEX.z, 0.5) : max(1.0 - q.x * q.x, 0.0) * soft(SCREEN_UV, INV_PROJECTION_MATRIX, VERTEX.z, 0.06));
}
