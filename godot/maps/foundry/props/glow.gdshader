shader_type spatial;
render_mode unshaded, fog_disabled, blend_add, cull_disabled, depth_draw_never, depth_test_disabled, shadows_disabled, skip_vertex_transform;
// The light that hangs in the air around lamps and the furnace, as the browser game has it (client/gfx/shade.ts, `uMean`): each pixel's way is followed through the baked
// probes, and what is brighter there than in most places shines a little. It lies over everything that is solid, so dark iron and whoever stands before it get the warmth of the hall
// and come apart from each other the farther they are. One sheet over the whole picture, a few looks into a small box of colours. tools/godot/glow.ts writes the box and says the numbers.

/** The root of the light, so that eight bits are enough. */
uniform sampler3D box : filter_linear, repeat_disable, hint_default_black;
uniform sampler2D deep : hint_depth_texture, filter_nearest, repeat_disable;
/** Where its first corner lies, how far its places are apart and how many there are; the brightest light in it, and how strongly the air shines. */
uniform vec3 corner;
uniform vec3 apart;
uniform vec3 many;
uniform float brightest = 1.0;
uniform float power = 0.4;

/** How often each way is looked at. Fewer make it coarser and never darker or brighter. props.gd sets it. */
uniform int steps = 9;

void vertex() {
	POSITION = vec4(VERTEX.xy, 1.0, 1.0);
}

void fragment() {
	vec4 seen = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, max(texture(deep, SCREEN_UV).r, 1e-6), 1.0);
	vec3 way = (INV_VIEW_MATRIX * vec4(seen.xyz / seen.w, 0.0)).xyz, eye = (INV_VIEW_MATRIX[3].xyz - corner) / apart + 0.5;
	float whole = max(length(way), 1e-5), far = min(whole, 55.0);
	way /= whole * apart;
	vec3 sum = vec3(0.0);
	float before = 0.0;
	for (int i = 0; i < steps; i++) {
		// Close by it is looked at more often.
		float e = (float(i) + 1.0) / float(steps), t = far * e * sqrt(e);
		vec3 at = (eye + way * mix(before, t, 0.5)) / many;
		if (all(greaterThan(at, vec3(0.0))) && all(lessThan(at, vec3(1.0)))) {
			vec3 c = textureLod(box, at, 0.0).rgb;
			sum += c * c * (t - before);
		}
		before = t;
	}
	ALBEDO = sum * brightest / far * (1.0 - exp(-far * 0.035)) * power;
	ALPHA = 1.0;
}
