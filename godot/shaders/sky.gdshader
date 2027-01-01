shader_type sky;
// The noon sky: a picture of the upper half, made for screens, whose bright parts get their strength back. What surfaces mirror is a second, smaller picture with real light in it.
// It does not move. Nothing here may use TIME: Godot would work out all its mirrors anew in every frame.

uniform sampler2D picture : source_color, repeat_enable, filter_linear;
uniform sampler2D light : repeat_enable, filter_linear;
/** How far the pictures are turned, 0 to 1, so that their sun is where the map's is. */
uniform float turn = 0.0;
uniform float power = 1.25;
uniform float light_power = 1.7;
uniform vec3 to_sun = vec3(0.0, 1.0, 0.0);
uniform vec3 glow = vec3(1.0);
/** The low sky toward the sun, to the sides and away from it. */
uniform vec3 air_sun = vec3(0.6);
uniform vec3 air_side = vec3(0.6);
uniform vec3 air_away = vec3(0.6);

vec3 air(vec3 d) {
	float flat2 = max(length(to_sun.xz), 0.001), t = dot(d.xz, to_sun.xz) / (flat2 * max(length(d.xz), 0.001)), toward = max(dot(d, to_sun), 0.0);
	return (t > 0.0 ? mix(air_side, air_sun, t * t) : mix(air_side, air_away, -t)) + glow * (pow(toward, 6.0) * 0.12 + pow(toward, 48.0) * 0.4);
}

void sky() {
	vec3 d = EYEDIR;
	float round = atan(d.z, d.x) / TAU + 0.5 + turn;
	if (AT_CUBEMAP_PASS) {
		COLOR = textureLod(light, vec2(round, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / PI), 0.0).rgb * light_power;
	} else {
		vec3 c = textureLod(picture, vec2(round, 1.0 - asin(clamp(d.y, 0.0, 1.0)) / (PI * 0.5) * 0.9993 - 0.0004), 0.0).rgb;
		c = max(mix(vec3(dot(c, vec3(0.25, 0.65, 0.1))), c, 1.2), 0.0);
		c /= 1.12 - 0.82 * clamp(c, 0.0, 1.0);
		float toward = max(dot(d, to_sun), 0.0);
		c += glow * (pow(toward, 8.0) * 0.12 + pow(toward, 90.0) * 0.6 + pow(toward, 900.0) * 1.6 + smoothstep(0.99968, 0.9998, toward) * 12.0);
		COLOR = mix(air(d), c * power, smoothstep(-0.015, 0.12, d.y));
	}
}
