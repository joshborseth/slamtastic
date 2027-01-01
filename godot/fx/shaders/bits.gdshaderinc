// What floats and flies, on the graphics card: client/gfx/fx/bits.ts, line for line. Each bit is written down once, when it is born, as eight times four numbers:
//   place, born | speed, life | fall, drag, floor, bounce | size born, size at the end, turn, spin | colour, opacity | picture, how many, how, long | rise, fade, glow, heat | sun, windy, wobble, soft
// A file that includes this says what it is first: MATTER (smoke, fire, blood: lit and covering) or not (light that adds), and HELD for what happens at the gun in our hands.
#include "res://fx/shaders/fx_light.gdshaderinc"

uniform sampler2D deep : hint_depth_texture, filter_nearest, repeat_disable;

varying vec2 in_a;
varying vec2 in_b;
/** From -1 to 1 across the square. */
varying vec2 on;
varying vec4 tint;
/** How much of it is left, heat, how far between two pictures. */
varying vec3 more;
varying float melts;
varying float round_;
#ifdef MATTER
uniform sampler2D blast_a : filter_linear_mipmap, repeat_disable;
uniform sampler2D blast_b : filter_linear_mipmap, repeat_disable;
uniform sampler2D smoke_a : filter_linear_mipmap, repeat_disable;
uniform sampler2D smoke_b : filter_linear_mipmap, repeat_disable;
uniform sampler2D wet : filter_linear_mipmap, repeat_disable;
varying flat int book;
varying flat vec2 rim;
varying float base;
varying vec3 to_sun;
varying vec3 sunny;
varying vec3 sky;
varying vec3 leans;
varying vec3 to_lamp;
varying vec3 lamp;
#else
uniform sampler2D spark : filter_linear_mipmap, repeat_disable;
varying float cools;
varying flat vec2 kind;
#endif
#ifdef HELD
/** The hands are drawn through a longer lens than the world: how much larger things get by that. */
uniform float lens = 1.0;
#endif

void vertex() {
	int id = INSTANCE_ID;
	vec4 a_at = row(id, 0), a_go = row(id, 1);
	float t = now - a_at.w, part = t / a_go.w;
	vec2 corner0 = VERTEX.xy;
	tint = vec4(0.0);
	if (part < 0.0 || part >= 1.0) {
		VERTEX = vec3(0.0);
#ifdef HELD
		POSITION = vec4(0.0);
#endif
	} else {
		vec4 move = row(id, 2), a_size = row(id, 3), a_tint = row(id, 4), a_pic = row(id, 5), a_more = row(id, 6), a_last = row(id, 7);
		vec3 p, v;
		fly(a_at.xyz, a_go.xyz, move, a_last.y, t, p, v);
		p += a_last.z * sqrt(part) * vec3(sin(t * 2.1 + a_at.x * 9.0), sin(t * 1.7 + a_at.z * 7.0) * 0.5, cos(t * 1.9 + a_at.y * 8.0));
#ifdef HELD
		vec3 world = (MODEL_MATRIX * vec4(p * vec3(lens, lens, 1.0), 1.0)).xyz, go = mat3(MODEL_MATRIX) * v;
#else
		vec3 world = p, go = v;
#endif
		vec3 at = (VIEW_MATRIX * vec4(world, 1.0)).xyz;
		mat3 eye = mat3(VIEW_MATRIX);
		float up_scale = abs(PROJECTION_MATRIX[1][1]);
		float size = mix(a_size.x, a_size.y, 1.0 - (1.0 - part) * (1.0 - part) * (1.0 - part)), turn = a_size.z + a_size.w * t, c = cos(turn), s = sin(turn);
#ifdef HELD
		size *= lens;
#endif
		vec2 q = corner0;
		vec3 X, Y;
		float pale = 1.0;
		int how = int(a_pic.z);
		if (how == 1) {
			vec3 d = eye * go * a_pic.w, side = normalize(cross(d, at) + vec3(1e-6));
			float l = length(d);
			// Thinner than two pixels a streak falls between them: it stays that wide and pales instead.
			float w = max(size, -at.z * 4.4 / (up_scale * VIEWPORT_SIZE.y));
			pale = sqrt(size / w); d *= max(l, w) / max(l, 1e-5); X = d; Y = side * w;
		} else if (how == 2) {
			vec3 d = eye * normalize(go + vec3(0.0, 1e-5, 0.0));
			float flatness = length(d.xy); vec2 up = d.xy / max(flatness, 0.001);
			Y = vec3(up, 0.0) * size * a_pic.w * mix(0.45, 1.0, flatness); X = vec3(up.y, -up.x, 0.0) * size * sign(c); at += Y * 0.5 * flatness;
		} else if (how == 3) {
			vec3 n = normalize(a_go.xyz), u = normalize(cross(n, abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), w = cross(n, u);
			world = a_at.xyz + n * 0.02; at = (VIEW_MATRIX * vec4(world, 1.0)).xyz;
			X = eye * (u * c + w * s) * size; Y = eye * (w * c - u * s) * size;
		} else { X = vec3(c, s, 0.0) * size; Y = vec3(-s, c, 0.0) * size; }
		at += X * q.x + Y * q.y;
#ifdef MATTER
		base = (world.y - move.z + dot(VIEW_MATRIX[1].xyz, X * q.x + Y * q.y)) / size;
#endif
		// What flies past the eye must not fill it.
		float near = how == 3 ? 1.0 : smoothstep(0.15, max(0.3, size * 0.7), -at.z);
#ifdef HELD
		near = 1.0;
#endif
		VERTEX = at; melts = a_last.w; round_ = 0.0; on = q * 2.0;
		float come = a_more.x > 0.0 ? min(1.0, part / a_more.x) : 1.0, goes = a_more.y > 0.0 ? min(1.0, (1.0 - part) / a_more.y) : 1.0;
		tint = vec4(a_tint.rgb, a_tint.a * come * near * pale);
		// Too close to be drawn: not a single pixel of it.
		if (tint.a < 0.003) VERTEX = vec3(0.0);
		more = vec3(goes, a_more.w, part);
		vec2 corner = vec2(q.x + 0.5, 0.5 - q.y) * 0.985 + 0.0075;
		float ease = 1.0;
#ifdef MATTER
		// Soot is black while it burns and grey once it has thinned. Only the blackest smoke stays black.
		if (a_pic.x < 400.0 && a_more.w > 0.0) tint.rgb = mix(tint.rgb, vec3(0.33, 0.31, 0.29), smoothstep(0.12, 0.8, part) * smoothstep(0.055, 0.09, a_tint.r) * 0.8);
		// The moments in a sheet are close together at the start, where most happens.
		ease = a_pic.x < 100.0 ? 1.8 : a_pic.x < 228.0 || (a_pic.x >= 324.0 && a_pic.x < 400.0) ? 1.5 : a_pic.x >= 260.0 && a_pic.x < 400.0 ? 1.4 : 1.0;
#endif
		float shot = clamp(a_pic.y * pow(part, 1.0 / ease) - 1.0, 0.0, a_pic.y - 1.0), first = floor(shot);
#ifdef MATTER
		// Three books: big blasts, 8 by 8. Smoke and dust, 16 by 16, from 100. Wet things, 8 by 8, from 400.
		float cell = a_pic.x;
		book = cell >= 400.0 ? 2 : cell >= 100.0 ? 1 : 0; cell -= book == 2 ? 400.0 : book == 1 ? 100.0 : 0.0;
		float wide = book == 1 ? 16.0 : 8.0;
		rim = a_pic.x >= 400.0 ? vec2(0.0) : (a_pic.x >= 164.0 && a_pic.x < 260.0) || a_pic.x >= 324.0 ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
		if (how == 0) round_ = min(size * 0.32, -at.z * 0.5) * rim.y;
		float one = cell + first, two = cell + min(first + 1.0, a_pic.y - 1.0);
		more.z = shot - first;
		in_a = (corner + vec2(mod(one, wide), floor(one / wide))) / wide; in_b = (corner + vec2(mod(two, wide), floor(two / wide))) / wide;
		vec3 x = normalize(X), y = normalize(Y), z = cross(x, y), mean, lean, way, near_tint;
		mat3 local = transpose(mat3(x, y, z));
		sky_at(world, mean, lean); lamps_at(world, near_tint, way);
		to_sun = local * eye * sun_way; sunny = sun_tint * a_last.x; sky = mean; leans = local * eye * lean; to_lamp = local * eye * way; lamp = near_tint;
#else
		if (how == 0 && a_last.w >= 0.3) round_ = min(size * 0.3, -at.z * 0.5);
		float cell = a_pic.x + first;
		in_a = (corner + vec2(mod(cell, 8.0), floor(cell / 8.0))) / vec2(8.0, 4.0); in_b = in_a;
		cools = a_more.w * part; kind = vec2(cell, 1.0 - a_more.z);
#endif
#ifdef HELD
		// As deep as the hands are drawn (actors/hands/shaders/lens.gdshaderinc), so that no wall comes before the flash and the gun does.
		POSITION = PROJECTION_MATRIX * vec4(VERTEX, 1.0);
		POSITION.z = 0.55 * POSITION.w + 0.45 * 0.008;
#endif
	}
}

/** Soft where it meets a surface. A cloud is a ball, so its middle reaches out toward the eye. What belongs to the hands has no surface behind it. */
float melt(float behind, float here) {
#ifdef HELD
	return 1.0;
#else
	return clamp((behind - here + round_ * sqrt(max(0.0, 1.0 - dot(on, on)))) / melts, 0.0, 1.0);
#endif
}

float hill(float x, float w) { x /= w; return exp(-x * x); }

void fragment() {
	float behind = 0.0;
#ifndef HELD
	vec4 b4 = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, texture(deep, SCREEN_UV).r, 1.0);
	behind = -b4.z / b4.w;
#endif
#ifdef MATTER
	// What cannot be seen costs next to nothing: too thin, outside the round of a cloud, or behind a wall.
	float veil = tint.a;
	if (veil < 0.003 || rim.y * dot(on, on) > 1.0) discard;
	veil *= melt(behind, -VERTEX.z);
	if (veil < 0.003) discard;
	vec3 light, shines = vec3(0.0);
	float cover;
	if (book == 2) {
		vec3 w = mix(texture(wet, in_a).rgb, texture(wet, in_b).rgb, more.z);
		cover = smoothstep(0.0, 0.7, w.r - (1.0 - more.x) * 0.8);
		vec3 n = vec3(w.gb * 2.0 - 1.0, 0.0); n.z = sqrt(max(0.05, 1.0 - dot(n.xy, n.xy)));
		light = sunny * (max(dot(n, to_sun), 0.0) * 0.75 + 0.25) + sky * (1.0 + 0.8 * dot(n, leans)) + lamp * (max(dot(n, to_lamp), 0.0) + 0.3);
		vec3 h = normalize(to_sun + vec3(0.0, 0.0, 1.0)), h2 = normalize(to_lamp + vec3(0.0, 0.0, 1.0));
		// Half the original's shine of the sun: with it a small hit in the open read as pink, and a hit has to read as red.
		shines = (sunny * pow(max(dot(n, h), 0.0), 60.0) * 0.8 + lamp * pow(max(dot(n, h2), 0.0), 40.0) + sky * 0.06 * (0.4 + n.y)) * more.y;
		// Thin blood is bright, thick blood nearly black.
		light *= mix(1.7, 0.55, w.r);
	} else {
		vec3 a, b;
		if (book == 0) { a = mix(texture(blast_a, in_a).rgb, texture(blast_a, in_b).rgb, more.z); b = mix(texture(blast_b, in_a).rgb, texture(blast_b, in_b).rgb, more.z); }
		else { a = mix(texture(smoke_a, in_a).rgb, texture(smoke_a, in_b).rgb, more.z); b = mix(texture(smoke_b, in_a).rgb, texture(smoke_b, in_b).rgb, more.z); }
		// Smoke goes in holes, not all at once.
		float dip = 1.0 - smoothstep(0.0, 0.2, base), eat = max((1.0 - more.x) * 0.7, dip);
		cover = clamp((a.r - eat) / (1.0 - eat * 0.9), 0.0, 1.0);
		// Thin dust has soft edges and little shape of its own.
		cover = pow(cover, 1.0 + 1.2 * (1.0 - tint.a));
		// Clouds are round, and never show the square they are drawn on.
		cover *= mix(1.0, smoothstep(1.0, 0.7, abs(on.x)), rim.x) * mix(1.0, smoothstep(1.0, 0.6, length(on)), rim.y);
		vec3 slope = (b - 0.5) * 1.111 * (0.5 + 0.5 * tint.a);
		light = sunny * max(a.b + dot(slope, to_sun), 0.02) + sky * max(a.b * 1.15 + dot(slope, leans) * 1.6, 0.05) + lamp * max(a.b + dot(slope, to_lamp), 0.02);
		// Burning gas: dark orange where it is thin, then yellow, then nearly white. Never red alone, which the film turns to pink.
		float f = pow(a.g, 2.6) * more.y;
		shines = vec3(f * 7.5, pow(f, 1.15) * 2.9, pow(f, 2.3) * 0.55) * more.x * (1.0 - dip);
	}
	float k = cover * veil;
	if (k < 0.003) discard;
	ALBEDO = tint.rgb * light * k + shines * (book == 2 ? k : veil);
	ALPHA = k;
#else
	// Glows and rings can fill the screen, where a picture of them would show its steps: those are worked out.
	vec2 s; float r = length(on), w = fwidth(r);
	if (kind.x == 12.0) { float e = max(0.0, 1.0 - r * r); s = vec2((0.6 * exp(-r * r * 8.0) + 0.4 / (1.0 + r * r * 60.0)) * e * e, exp(-r * r * 60.0)); }
	else if (kind.x == 15.0) { s = vec2((hill(r - 0.8, 0.09) * 0.8 + smoothstep(0.2, 0.8, r) * (1.0 - smoothstep(0.78, 0.82, r)) * 0.25) * (1.0 - smoothstep(0.93, 1.0, r)), hill(r - 0.83, 0.025) * 0.5); }
	else if (kind.x == 18.0) { float t = max(0.022, w * 0.9); s = vec2(hill(r - 0.9, t) * 0.022 / t + hill(r - 0.88, 0.07) * 0.18, hill(r - 0.9, max(0.01, w * 0.6)) * 0.6) * (1.0 - smoothstep(0.97, 1.0, r)); }
	// Squeezed pictures are never quite black, and fire is bright enough to show it as a square.
	else { s = max(texture(spark, in_a).rg - 0.014, 0.0) * 1.014; }
	float k = tint.a * more.x * melt(behind, -VERTEX.z);
	// Hot things turn white in the middle, and red as they cool.
	vec3 c = tint.rgb * s.r + vec3(dot(tint.rgb, vec3(0.4))) * s.g;
	c *= vec3(1.0, max(0.0, 1.0 - cools * 0.75), max(0.0, 1.0 - cools * 1.3));
	if (k * (s.r + s.g) < 0.002) discard;
	ALBEDO = c * k;
	ALPHA = min(1.0, s.r * k * 1.5) * kind.y;
#endif
}
