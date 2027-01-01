shader_type canvas_item;
// The dark around the sniper's sight: client/hud/ink.ts, the lens.
uniform vec2 size = vec2(1920.0, 1080.0);

void fragment() {
	float r = length((UV - 0.5) * size) / size.y;
	float k = mix(smoothstep(0.385, 0.404, r) * 0.5, 1.0, smoothstep(0.404, 0.425, r));
	COLOR = vec4(vec3(0.008, 0.012, 0.012), k * COLOR.a);
}
