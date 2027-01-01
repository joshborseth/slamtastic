shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, depth_test_disabled, cull_front, shadows_disabled, fog_disabled;
// What is marked on the ground: the border of the hill, the next one, the zones of Control and the bomb sites. client/gfx/things/ground.ts.
// It is painted onto the finished picture by its depth, so it lies on stairs, slopes and kerbs alike, and from anywhere its line is sharp and at least as wide as a pixel.
// The mesh is a box around the place, seen from within.

const float HIGH = 1.7;
const int KNOWN = 64;

uniform sampler2D deep : hint_depth_texture, filter_nearest, repeat_disable;
/** 0 the hill, 1 the next hill, 2 a zone that is taken in three parts, 3 a bomb site. */
uniform int kind = 0;
uniform vec3 middle;
uniform vec3 half_;
/** Who has it, and who takes it. */
uniform vec3 ink = vec3(0.75, 0.75, 0.72);
uniform vec3 theirs = vec3(0.75, 0.75, 0.72);
uniform vec2 up_ = vec2(0.0, 1.0);
/** Where people stand, and 1 for each that is there. */
uniform vec4 men[8];
/** The bomb where it stands, and 1 while it does: the sign on the floor is not painted onto it. */
uniform vec4 bomb;
/** The height of the floor at so many places around the border. */
uniform vec4 floors[16];
uniform float now = 0.0;
uniform float kick = 0.0;
uniform float fight = 0.0;
uniform float done = 0.0;
uniform float letter_ = 0.0;
uniform float dim = 1.0;
uniform float lit = 1.0;
uniform float shine = 1.0;

varying vec3 at;

void vertex() { at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }

float seg(vec2 p, vec2 a, vec2 b) { vec2 d = b - a, q = p - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
float letter(vec2 p) {
	if (letter_ < 1.5) return min(min(seg(p, vec2(-0.55, -0.8), vec2(0.0, 0.8)), seg(p, vec2(0.55, -0.8), vec2(0.0, 0.8))), seg(p, vec2(-0.34, -0.24), vec2(0.34, -0.24)));
	vec2 q = vec2(p.x, abs(p.y));
	float d = min(seg(p, vec2(-0.42, -0.8), vec2(-0.42, 0.8)), min(seg(q, vec2(-0.42, 0.8), vec2(0.2, 0.8)), seg(p, vec2(-0.42, 0.0), vec2(0.24, 0.0))));
	return min(min(d, seg(q, vec2(0.2, 0.8), vec2(0.42, 0.6))), min(seg(q, vec2(0.42, 0.6), vec2(0.42, 0.24)), seg(q, vec2(0.42, 0.24), vec2(0.24, 0.0))));
}
// A stripe pattern: `on` of every part is lit. Where the stripes get finer than a pixel it is an even tone.
float stripes(float s, float on, float foot) { float w = clamp(foot, 0.01, 1.0); return mix(1.0 - smoothstep(on - w, on + w, abs(fract(s) - 0.5) * 2.0), on, smoothstep(0.35, 0.9, w)); }
// The floor under the border, `t` of the way round it. What stands on the border is no floor.
float floor_at(int i) { i = i % KNOWN; return floors[i / 4][i % 4]; }
float under(float t) { t *= float(KNOWN); return mix(floor_at(int(t)), floor_at(int(t) + 1), fract(t)); }
// The way round the border from one corner, in metres.
float way_at(vec2 q, vec2 e) { vec2 h = half_.xz; return clamp(e.x > e.y ? (q.x > 0.0 ? 2.0 * h.x + h.y + q.y : 4.0 * h.x + 3.0 * h.y - q.y) : (q.y > 0.0 ? 3.0 * h.x + 2.0 * h.y - q.x : h.x + q.x), 0.0, 4.0 * (h.x + h.y)); }

void fragment() {
	float raw = texture(deep, SCREEN_UV).r;
	vec4 seen4 = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, max(raw, 1e-7), 1.0);
	vec3 p = (INV_VIEW_MATRIX * vec4(seen4.xyz / seen4.w, 1.0)).xyz, ray = normalize(at - CAMERA_POSITION_WORLD), q = p - middle;
	vec2 e = abs(q.xz) - half_.xz;
	vec3 up = normalize(cross(dFdx(p), dFdy(p)) + vec3(0.0, 1e-9, 0.0));
	float pixel = length(dFdy(ray)) * length(p - CAMERA_POSITION_WORLD);
	// Outside of its room, too far from its line, or on our own hands, which are nearer than anything else can be.
	float d = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0), whole = 4.0 * (half_.x + half_.z);
	if (raw > 0.5 || raw <= 0.0 || d > 0.6 || q.y < -1.1 || q.y > HIGH) discard;
	// How much of the ground one pixel covers, across the line and along it.
	vec2 ahead = normalize(ray.xz + 1e-5), across = e.x > e.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
	float steep = max(abs(dot(ray, up)), 0.02), side = abs(dot(across, vec2(-ahead.y, ahead.x))), front = abs(dot(across, ahead));
	float foot = pixel * (front / steep + side), along = pixel * (side / steep + front), any2 = pixel / steep;
	float way = way_at(q.xz, e), over = q.y - under(way / whole) * smoothstep(-1.2, -0.5, d);
	// Nobody who stands on it is painted, nor the foot they run ahead with. That far out only what is above the floor counts, or stairs would lose their paint.
	for (int i = 0; i < 8; i++) { vec3 m = p - men[i].xyz; float r = dot(m.xz, m.xz); if (men[i].w > 0.0 && m.y > 0.05 && m.y < 2.1 && (r < 0.3 || (r < 0.65 && over > 0.05))) discard; }
	vec3 on = p - bomb.xyz;
	if (bomb.w > 0.0 && on.y > 0.012 && on.y < 0.5 && dot(on.xz, on.xz) < 0.14) discard;
	float corner = 1.0 - smoothstep(0.0, 0.05, max(-e.x, -e.y) - 0.95), thick = 0.05, strong = 1.0, veil = 0.17, more = 0.0;
	vec3 hue = ink;
	float march = stripes(way * 0.75 - now * 0.8, 0.62, along * 1.5);
	if (kind == 0) { thick = mix(0.05, 0.085, corner); strong = mix(1.0, march, fight); }
	if (kind == 1) { thick = mix(0.03, 0.05, corner); strong = max(stripes(way * 0.9, 0.5, along * 1.8) * 0.62, corner * 0.8); veil = 0.05; }
	if (kind == 2) {
		// What is taken is thick and theirs, the rest thin and still ours. A gap says where one part ends.
		float third = way / whole * 3.0, full = step(third, done * 3.0), notch = min(fract(third), 1.0 - fract(third)) * whole / 3.0, tip = exp(-abs(third - done * 3.0) * whole * 0.5) * step(0.001, done) * step(done, 0.999);
		hue = mix(ink, theirs, full); thick = mix(0.034, 0.085, full); strong = (mix(0.8, 1.0, full) + tip * 1.5) * smoothstep(0.1, 0.1 + max(along, 0.02), notch) * mix(1.0, 0.35 + 0.65 * march, fight);
	}
	if (kind == 3) { strong = mix(max(corner, 0.3), march, fight); thick = mix(0.024, 0.07, max(corner, fight)); veil = 0.07 + 0.1 * fight; }
	float wide = max(thick, foot * 0.8), from = abs(d + wide), line = (1.0 - smoothstep(wide - foot * 0.5, wide + foot * 0.5, from)) * strong * min(1.0, 0.45 + thick / max(foot, 1e-4) * 4.0);
	// A thin dark rim keeps it readable on a floor of its own colour. Light runs in from the line, so one sees which side of it counts.
	float rim = (1.0 - smoothstep(wide, wide + 0.05 + foot, from)) * 0.4 * min(1.0, strong), inside = step(d, 0.0);
	veil *= inside * exp(d * 1.9) * (1.0 + fight * 0.5 * sin(now * 9.0));
	vec2 l = vec2(dot(q.xz, vec2(-up_.y, up_.x)), dot(q.xz, up_));
	if (letter_ > 0.0) more = (1.0 - smoothstep(0.1 - any2 * 1.2, 0.1 + any2 * 1.2, letter(l / 0.8))) * 0.62;
	if (kind == 2 && dim > 0.9) {
		// Three bars in the middle, filled one after the other.
		float id = floor(l.x / 0.5 + 1.5);
		if (id >= 0.0 && id < 3.0) {
			vec2 c = abs(vec2(l.x - (id - 1.0) * 0.5, l.y)) - vec2(0.19, 0.55);
			float b = max(c.x, c.y), on = 1.0 - smoothstep(-any2 * 0.6, any2 * 0.6, b), edge2 = on * smoothstep(-0.05 - any2, -0.05 + any2, b), fill = on * (1.0 - smoothstep(-any2 * 0.6, any2 * 0.6, l.y + 0.55 - clamp(done * 3.0 - id, 0.0, 1.0) * 1.1));
			if (on > 0.0) { hue = fill > 0.5 ? theirs : ink; more = max(edge2 * 0.6, fill * 0.8); }
		}
	}
	line = max(line, more) * (1.0 + kick * 1.2); veil += inside * kick * 0.25 * exp(d * 0.8);
	// The line lies on the floor. It does not climb what stands on it, be it the tyres of a truck or a pallet. The light inside does, weaker the higher, so a room shows whose it is.
	float lies = smoothstep(0.3, 0.65, abs(up.y)), climbs = mix(0.35 * (1.0 - smoothstep(0.0, 0.45, over)) * smoothstep(-0.3, 0.0, over), 1.0 - smoothstep(0.36, 0.44, abs(over)), lies);
	line *= climbs; rim *= climbs; veil *= mix(0.6 * exp(-1.1 * max(over, 0.0)) * smoothstep(-0.4, 0.0, over), 1.0, lies);
	if (line + rim + veil < 0.004) discard;
	float seen = (1.0 - smoothstep(1.2, HIGH, q.y)) * dim * lit, k = min(1.0, line) * 0.92;
	if ((line + rim + veil) * seen < 0.004) discard;
	// White is brighter to the eye than any colour, so it gets less.
	vec3 c = mix(hue, vec3(dot(hue, vec3(0.4))), 0.08) * (1.0 - 0.45 * min(hue.r, min(hue.g, hue.b))) * shine;
	ALBEDO = c * (line * 1.25 + veil) * seen;
	ALPHA = (k + (1.0 - k) * max(rim, veil * 0.35)) * seen;
}
