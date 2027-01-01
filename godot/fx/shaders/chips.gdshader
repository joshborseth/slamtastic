shader_type spatial;
render_mode unshaded, shadows_disabled, skip_vertex_transform;
// Solid bits that fly, tumble, bounce and lie: gravel, splinters, shards, scraps. client/gfx/fx/chips.ts.
//   place, born | speed, life | fall, drag, floor, bounce | long, thick, flat, turns | colour, shine (ten more in the shade)
#include "res://fx/shaders/fx_light.gdshaderinc"
#include "res://fx/shaders/solid.gdshaderinc"

varying vec3 normal_;
varying vec3 eye_;
varying vec3 ink;
varying vec3 mean;
varying vec3 lean;
varying vec3 way;
varying vec3 near_tint;
varying float shine;
varying float sun;

mat3 turned(vec3 a, float t) {
	float c = cos(t), s = sin(t), k = 1.0 - c;
	return mat3(vec3(a.x * a.x * k + c, a.x * a.y * k + a.z * s, a.x * a.z * k - a.y * s), vec3(a.x * a.y * k - a.z * s, a.y * a.y * k + c, a.y * a.z * k + a.x * s), vec3(a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, a.z * a.z * k + c));
}

void vertex() {
	vec4 a_at = row(INSTANCE_ID, 0), a_go = row(INSTANCE_ID, 1);
	float t = now - a_at.w, part = t / a_go.w;
	vec3 corner = VERTEX, flat_ = NORMAL;
	if (part < 0.0 || part >= 1.0) { VERTEX = vec3(0.0); }
	else {
		vec4 move = row(INSTANCE_ID, 2), a_size = row(INSTANCE_ID, 3), a_tint = row(INSTANCE_ID, 4);
		vec3 p, v;
		fly(a_at.xyz, a_go.xyz, move, 0.6, t, p, v);
		// It stops turning about when it comes to rest.
		float roll = move.w > 0.0 ? 1.1 * (1.0 - exp(-t / 1.1)) : t;
		vec3 seed = fract(a_at.xyz * 7.31 + a_go.xyz * 3.17) - 0.5;
		mat3 m = turned(normalize(seed + 0.01), seed.x * 40.0 + a_size.w * roll);
		// What flies past the eye must not hide whoever is behind it.
		vec3 at = p + m * (corner * a_size.xyz * min(1.0, (1.0 - part) * 6.0) * smoothstep(0.3, 1.1, distance(p, CAMERA_POSITION_WORLD)));
		normal_ = normalize(m * (flat_ / a_size.xyz)); eye_ = CAMERA_POSITION_WORLD - at;
		sun = a_tint.w < 5.0 ? 1.0 : 0.05; shine = mod(a_tint.w, 10.0); ink = a_tint.rgb;
		vec3 m0, m1, l0, l1;
	sky_at(p, m0, m1); lamps_at(p, l0, l1);
	mean = m0; lean = m1; near_tint = l0; way = l1;
		VERTEX = (VIEW_MATRIX * vec4(at, 1.0)).xyz;
	}
}

void fragment() {
	ALBEDO = on_solid(normalize(normal_), normalize(eye_), ink, shine, sun, mean, lean, near_tint, way);
}
