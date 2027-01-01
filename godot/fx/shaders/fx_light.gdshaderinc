// What light and motion do to things in the air, shared by every batch of effects. client/gfx/fx/air.ts.
// None of these things is lit by Godot: a batch is one mesh all over the map, and Godot gives a mesh one light. They ask the baked probes, the sun and the flashes themselves.

/** The time of the picture. Whatever is born carries the time it was born at, and the card works out the rest. */
uniform float now = 0.0;
uniform vec3 wind = vec3(0.12, 0.0, 0.06);
/** Toward the sun, and its light as Godot's lamp has it. */
uniform vec3 sun_way = vec3(0.0, 1.0, 0.0);
uniform vec3 sun_tint = vec3(1.0);
/** The probes of the map, one picture for each colour: the mean light, and which way it leans. */
uniform sampler3D sky_r : filter_linear, repeat_disable, hint_default_white;
uniform sampler3D sky_g : filter_linear, repeat_disable, hint_default_white;
uniform sampler3D sky_b : filter_linear, repeat_disable, hint_default_white;
uniform vec3 grid_from = vec3(0.0);
uniform vec3 grid_step = vec3(2.0);
uniform vec3 grid_count = vec3(1.0);
/** Without probes: the light of an empty place. */
uniform vec3 plain_sky = vec3(0.0);
/** The flashes that burn now: where, how far they reach, and their light. */
uniform int lamps = 0;
uniform vec4 lamp_at[8];
uniform vec3 lamp_tint[8];

/** What was written down when things were born: a row for each, 64 rows to a layer. */
uniform sampler2DArray rows : filter_nearest, repeat_disable;

vec4 row(int i, int c) { return texelFetch(rows, ivec3(c, i & 63, i >> 6), 0); }

void sky_at(vec3 p, out vec3 mean, out vec3 lean) {
	if (plain_sky.r > 0.0) { mean = plain_sky; lean = vec3(0.0, 0.3, 0.0); return; }
	vec3 at = ((p - grid_from) / grid_step + 0.5) / grid_count;
	vec4 r = textureLod(sky_r, at, 0.0), g = textureLod(sky_g, at, 0.0), b = textureLod(sky_b, at, 0.0);
	mean = max(vec3(r.x, g.x, b.x), vec3(0.004));
	lean = (r.yzw + g.yzw + b.yzw) / (mean.r + mean.g + mean.b);
}

void lamps_at(vec3 p, out vec3 tint, out vec3 way) {
	tint = vec3(0.0); way = vec3(0.0, 0.0001, 0.0);
	for (int i = 0; i < lamps; i++) {
		vec3 to = lamp_at[i].xyz - p;
		float d2 = dot(to, to), e = 1.0 - d2 / (lamp_at[i].w * lamp_at[i].w);
		if (e <= 0.0) continue;
		vec3 c = lamp_tint[i] * e * e / (d2 + 0.8);
		tint += c; way += to * inversesqrt(d2 + 0.01) * (c.r + c.g + c.b);
	}
	way = normalize(way); tint *= 0.318; tint /= 1.0 + dot(tint, vec3(0.12));
}

// Where something thrown is after t seconds. move: fall, drag, height of the floor, bounce.
void fly(vec3 p0, vec3 v0, vec4 move, float windy, float t, out vec3 p, out vec3 v) {
	float k = max(move.y, 0.001), e = exp(-k * t), run = (1.0 - e) / k;
	if (move.w > 0.0) {
		p = p0 + v0 * run; v = v0 * e;
		float y = max(p0.y - move.z, 0.0), vy = v0.y, g = move.x, left = t; bool rests = true;
		for (int i = 0; i < 4; i++) {
			float hit = (vy + sqrt(vy * vy + 2.0 * g * y)) / g;
			if (left < hit) { rests = false; break; }
			left -= hit; vy = (g * hit - vy) * move.w; y = 0.0;
		}
		if (rests) { p.y = move.z; v.y = 0.0; } else { p.y = move.z + y + vy * left - 0.5 * g * left * left; v.y = vy - g * left; }
	} else {
		vec3 end = vec3(0.0, -move.x / k, 0.0) + wind * windy;
		p = p0 + end * t + (v0 - end) * run; v = end + (v0 - end) * e;
	}
}
