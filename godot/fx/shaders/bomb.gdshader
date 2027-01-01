shader_type spatial;
// The body of the bomb: each part has its own colour, metal, roughness and glow, written at its corners. client/gfx/things/kit.ts `paint`.
/** What shines on it, and how brightly. */
uniform vec3 lamp = vec3(1.1, 0.11, 0.033);
varying vec3 here;
varying vec3 stuff;

float grain(vec3 p) {
	vec3 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	vec4 a = fract(sin(vec4(0.0, 57.0, 113.0, 170.0) + dot(i, vec3(1.0, 57.0, 113.0))) * 43758.5453), b = fract(sin(vec4(1.0, 58.0, 114.0, 171.0) + dot(i, vec3(1.0, 57.0, 113.0))) * 43758.5453);
	a = mix(a, b, f.x);
	vec2 c = mix(a.xz, a.yw, f.y);
	return mix(c.x, c.y, f.z);
}

void vertex() {
	here = VERTEX;
	stuff = vec3(UV, UV2.x);
}

void fragment() {
	float worn = grain(here * 26.0) * 0.6 + grain(here * 110.0) * 0.4, scuff = smoothstep(0.62, 0.8, grain(here * vec3(9.0, 60.0, 9.0)) * 0.55 + worn * 0.45);
	vec3 c = COLOR.rgb * (0.74 + worn * 0.5);
	ALBEDO = mix(c, c * 1.5 + 0.03, scuff * 0.55);
	ROUGHNESS = clamp(stuff.y + (worn - 0.5) * 0.34, 0.08, 1.0);
	METALLIC = stuff.x;
	EMISSION = lamp * stuff.z;
}
