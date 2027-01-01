shader_type canvas_item;
// A stun: the picture whites out, then one sees double until it is over. client/gfx/lens.ts, uFlash and uDazed.
uniform sampler2D screen : hint_screen_texture, repeat_disable, filter_linear;
uniform float flash = 0.0;
uniform float dazed = 0.0;
uniform float time = 0.0;

void fragment() {
	vec2 uv = SCREEN_UV;
	vec3 c;
	if (dazed > 0.0) {
		vec2 q = vec2(sin(time * 1.9), 0.6 * cos(time * 1.4) + 0.25) * 0.017 * dazed;
		c = mix(textureLod(screen, uv - q * 0.4, 0.0).rgb, textureLod(screen, uv + q, 0.0).rgb, 0.46);
		float edge = dot(uv - 0.5, uv - 0.5) * 2.0;
		c *= 1.0 - 0.5 * dazed * edge;
	} else {
		c = textureLod(screen, uv, 0.0).rgb;
	}
	c = c * (1.0 + flash * 7.0) + flash * flash * vec3(3.2, 3.0, 2.7);
	COLOR = vec4(min(c, vec3(1.0)), 1.0);
}
