shader_type spatial;
render_mode unshaded, shadows_disabled;
// The front of the bomb: a clock on the left, a bar of what is left under it, and twelve keys on the right. client/gfx/things/bomb.ts.
uniform float now = 0.0;
/** Seconds left, or below 0 while it is not set. */
uniform float left = -1.0;
/** 1 at every beep, and dying away. */
uniform float beat = 0.0;

float bar(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; return smoothstep(0.075, 0.045, length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0))); }
// Seven bars, lit by the bits of a number.
float digit(vec2 p, int n) {
	const int LIT[11] = {119, 36, 93, 109, 46, 107, 123, 37, 127, 111, 8};
	int s = LIT[n < 0 ? 10 : n];
	float k = float(s & 1) * bar(p, vec2(-0.3, 0.8), vec2(0.3, 0.8)) + float((s >> 1) & 1) * bar(p, vec2(-0.4, 0.12), vec2(-0.4, 0.7)) + float((s >> 2) & 1) * bar(p, vec2(0.4, 0.12), vec2(0.4, 0.7)) + float((s >> 3) & 1) * bar(p, vec2(-0.3, 0.0), vec2(0.3, 0.0));
	k += float((s >> 4) & 1) * bar(p, vec2(-0.4, -0.7), vec2(-0.4, -0.12)) + float((s >> 5) & 1) * bar(p, vec2(0.4, -0.7), vec2(0.4, -0.12)) + float((s >> 6) & 1) * bar(p, vec2(-0.3, -0.8), vec2(0.3, -0.8));
	return min(k, 1.0);
}

void fragment() {
	vec2 p = vec2(UV.x, 1.0 - UV.y) * vec2(1.5, 1.0);
	vec3 c = vec3(0.012);
	bool on = left >= 0.0;
	vec2 d = (p - vec2(0.4, 0.68)) / 0.17;
	float s = max(left, 0.0);
	int n[3] = {int(mod(floor(s / 10.0), 10.0)), int(mod(floor(s), 10.0)), int(mod(floor(s * 10.0), 10.0))};
	float glass = step(abs(p.x - 0.42), 0.36) * step(abs(p.y - 0.68), 0.23), k = 0.0, ghost = 0.0;
	for (int i = 0; i < 3; i++) {
		vec2 q = d - vec2(float(i) * 1.32 - 1.25 + (i == 2 ? 0.22 : 0.0), 0.0);
		q.x -= q.y * 0.08;
		k += digit(q, on ? n[i] : -1);
		ghost += digit(q, 8);
	}
	k += smoothstep(0.13, 0.08, length(d - vec2(0.78, -0.8)));
	vec3 ink = on ? vec3(9.0, 0.7, 0.16) : vec3(0.7, 2.6, 0.5);
	c += glass * (ink * k * (on ? 1.0 : 0.6 + 0.4 * step(0.5, fract(now * 0.7))) + ink * ghost * 0.012 + 0.01);
	float part = p.x < 0.78 && p.x > 0.06 && abs(p.y - 0.3) < 0.055 ? step((p.x - 0.06) / 0.72, on ? s / 40.0 : 1.0) : 0.0;
	c += ink * part * 0.5 * step(0.25, fract(p.x * 22.0));
	vec2 g = (p - vec2(0.87, 0.1)) / vec2(0.185, 0.2), id = floor(g), f = fract(g) - 0.5;
	if (id.x >= 0.0 && id.x < 3.0 && id.y >= 0.0 && id.y < 4.0) {
		float e = max(abs(f.x), abs(f.y)), key = smoothstep(0.42, 0.36, e), rim = smoothstep(0.05, 0.0, abs(e - 0.37));
		vec3 tone = id.y == 0.0 && id.x == 0.0 ? vec3(3.0, 0.2, 0.05) : id.y == 0.0 && id.x == 2.0 ? vec3(0.2, 2.4, 0.4) : vec3(1.5, 1.7, 1.8);
		c += key * 0.05 + tone * (rim * 0.35 + key * 0.22);
	}
	ALBEDO = c + vec3(3.0, 0.15, 0.03) * beat * 0.25;
}
