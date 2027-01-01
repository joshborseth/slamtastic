shader_type spatial;
render_mode unshaded;
// The screen of the device that arms and cuts the bomb: a bar that fills, a row of numbers settling one by one, and a line that beats faster toward the end.
// client/gfx/hands/kit.ts.
#include "lens.gdshaderinc"
uniform float done = 0.0;
/** 1 cuts the bomb, 0 arms it. */
uniform float cut = 0.0;

void vertex() {
	POSITION = through_lens((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, PROJECTION_MATRIX);
}
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
// Which strokes make which figure: bottom, middle, top, then both on the left and both on the right.
const int FIGURES[10] = { 125, 96, 55, 103, 106, 79, 95, 100, 127, 111 };
float figure(vec2 p, float n) {
	p = (p - 0.5) * vec2(1.5, 1.15);
	float on = 0.0, w = 0.08;
	int bits = FIGURES[int(h(vec2(n, 3.0)) * 9.99)];
	for (int i = 0; i < 7; i++) {
		if (((bits >> i) & 1) == 0) continue;
		vec2 c = i < 3 ? vec2(0.0, float(i - 1) * 0.4) : vec2(i < 5 ? -0.27 : 0.27, i == 3 || i == 5 ? 0.2 : -0.2);
		vec2 d = abs(p - c) - (i < 3 ? vec2(0.2, w * 0.4) : vec2(w * 0.4, 0.14));
		on = max(on, 1.0 - smoothstep(0.0, 0.05, max(d.x, d.y)));
	}
	return on;
}
void fragment() {
	vec3 ink = mix(vec3(3.4, 0.62, 0.1), vec3(0.35, 2.6, 1.2), cut), c = vec3(0.012, 0.016, 0.018) + ink * 0.02;
	vec2 p = UV;
	if (p.y > 0.42 && p.y < 0.9) {
		vec2 g = vec2((p.x - 0.07) / 0.86 * 6.0, (p.y - 0.42) / 0.48);
		float i = floor(g.x);
		if (i >= 0.0 && i < 6.0) { bool set = done >= (i + 0.7) / 6.5; c += ink * figure(vec2(fract(g.x), g.y), set ? i + 11.0 : floor(TIME * 14.0) + i * 7.0) * (set ? 1.0 : 0.32); }
	}
	if (p.y > 0.2 && p.y < 0.32 && p.x > 0.07 && p.x < 0.93) { float x = (p.x - 0.07) / 0.86; c += ink * (x < done ? 0.9 : 0.09) * step(0.2, fract(x * 24.0)); }
	if (p.y < 0.14 && p.y > 0.06) c += ink * 0.5 * step(0.5, fract(TIME * (2.0 + done * 7.0))) * step(0.07, p.x) * step(p.x, 0.16);
	ALBEDO = c * (0.85 + 0.15 * sin(UV.y * 220.0));
}
