shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
// Lines from one place to another: tracers, the glow they leave, and the trail of vapour behind a heavy round. client/gfx/fx/beams.ts.
//   from, born | to, life | colour, width | speed (0: the whole line at once), length, vapour, strength
#include "res://fx/shaders/fx_light.gdshaderinc"

uniform sampler2D deep : hint_depth_texture, filter_nearest, repeat_disable;
varying vec2 on;
varying vec4 ink;
varying vec2 how;
varying float along;

void vertex() {
	vec4 from = row(INSTANCE_ID, 0), to = row(INSTANCE_ID, 1), a_ink = row(INSTANCE_ID, 2), a_how = row(INSTANCE_ID, 3);
	float t = now - from.w, part = t / to.w;
	vec2 corner = VERTEX.xy;
	ink = vec4(0.0);
	if (part < 0.0 || part >= 1.0) { VERTEX = vec3(0.0); }
	else {
		vec3 way = to.xyz - from.xyz;
		float far = length(way); way /= max(far, 0.001);
		float u = corner.x + 0.5, head = far, tail = 0.0;
		if (a_how.x > 0.0) { head = min(far, a_how.x * t + a_how.y * 0.6); tail = clamp(a_how.x * t - a_how.y * 0.4, 0.0, far); }
		float s = mix(tail, head, u); vec3 p = from.xyz + way * s; float wide = a_ink.w;
		if (a_how.z > 0.0) { wide *= 1.0 + part * 5.0; p += (vec3(sin(s * 1.7 + 3.0), sin(s * 2.3) + 0.4, cos(s * 1.9)) * 0.05 + wind * 0.25) * t; }
		vec3 v = (VIEW_MATRIX * vec4(p, 1.0)).xyz;
		vec3 side = normalize(cross(mat3(VIEW_MATRIX) * way, v) + vec3(1e-6));
		// Never thinner than a pixel or so: far lines get fainter instead. And never a bar across the picture, however close it passes.
		if (a_how.z <= 0.0) wide = min(wide, 0.012 - v.z * 0.012);
		float w = max(wide, -v.z * (a_how.x > 0.0 ? 0.0095 : 0.0045));
		VERTEX = v + side * corner.y * w;
		on = vec2(u, corner.y * 2.0); along = s; how = vec2(a_how.z, part);
		float near = smoothstep(0.2, 1.2, -v.z);
		ink = vec4(a_ink.rgb, a_how.w * near * sqrt(wide / w));
		if (a_how.z > 0.0) { vec3 mean, lean; sky_at(p, mean, lean); ink.rgb *= mean * 1.3 + sun_tint * 0.45; }
	}
}

float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(fract(sin(i * 12.9898) * 43758.5453), fract(sin((i + 1.0) * 12.9898) * 43758.5453), f); }

void fragment() {
	vec4 b4 = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, texture(deep, SCREEN_UV).r, 1.0);
	float y = abs(on.y), seen = clamp((-b4.z / b4.w + VERTEX.z) / 0.06, 0.0, 1.0);
	if (seen <= 0.0) discard;
	if (how.x > 0.0) {
		float n = n1(along * 3.0 + on.y) * 0.6 + n1(along * 9.0 - on.y * 2.0) * 0.4;
		float a = (1.0 - smoothstep(0.1, 1.0, y)) * smoothstep(how.y * 1.1 - 0.15, how.y * 1.1 + 0.25, n + 0.25) * (1.0 - how.y) * ink.a * seen;
		if (a < 0.003) discard;
		ALBEDO = ink.rgb * a; ALPHA = a;
	} else {
		// It also covers a little of what is behind it, or it would drown before a bright wall.
		float core = exp(-y * y * 26.0), glow = exp(-y * y * 4.0) * (1.0 - y), ends = smoothstep(0.0, 0.5, on.x) * (1.0 - smoothstep(0.94, 1.0, on.x));
		float k = seen * ink.a * ends * (1.0 - how.y * how.y);
		ALBEDO = (ink.rgb * glow * 0.55 + (ink.rgb * 0.8 + dot(ink.rgb, vec3(0.1))) * core * 1.6) * k; ALPHA = min(0.8, k) * glow;
	}
}
