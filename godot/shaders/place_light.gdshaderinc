// The light of the place, as the browser game baked it, for everything that stands still and has a patch in the light map.
// It holds the sky, what has bounced around and the lamps. It does not hold the sun: that is the DirectionalLight3D in the map's scene.
//
//   light_patch   an instance uniform: where in the light map the UV2 of this thing lies (left, top, width, height, 0 to 1).
//                 Brushes have (0, 0, 1, 1). Zero, as it comes, means there is none: then Godot's own probes light it (see foundry.gd).
//                 A mesh with a patch must have gi_mode = GI_MODE_DISABLED, or it gets the light of the probes on top of its own.
//                 For a prop that is the patch of the browser's light map: (x / 2048, y / height, w / 2048, h / height), and its second UVs counted from the top.
//   tint          an instance uniform: the paint a map gives a prop. It reaches only where the alpha of the vertex colour lets it.
//
// A shader has `varying vec2 place_at;`, sets it to `place_uv(UV2, light_patch)` in vertex() and ends fragment() with
//   if (light_patch.z > 0.0) { PlaceLit l = place_lit(place_at, NORMAL, bent, VIEW_MATRIX); IRRADIANCE = l.irradiance; RADIANCE = l.radiance; }

instance uniform vec4 light_patch = vec4(0.0);
instance uniform vec4 tint : source_color = vec4(1.0);

uniform sampler2D place_light : filter_linear, repeat_disable, hint_default_black;
/** Which way that light leans, and in the alpha how much of the sky a spot sees. */
uniform sampler2D place_lean : filter_linear, repeat_disable, hint_default_black;


struct PlaceLit { vec4 irradiance; vec4 radiance; };

vec2 place_uv(vec2 uv2, vec4 patch) { return patch.xy + uv2 * patch.zw; }

/** `flat_normal` is that of the shape, `bent` the same with the relief of the surface, both as the eye sees them. */
PlaceLit place_lit(vec2 at, vec3 flat_normal, vec3 bent, mat4 to_eye) {
	PlaceLit l;
	vec3 baked = texture(place_light, at).rgb;
	vec4 lean = texture(place_lean, at);
	// Brings out the relief of a wall even in the shade.
	vec3 from = (to_eye * vec4(lean.xyz * 2.0 - 1.0, 0.0)).xyz;
	l.irradiance = vec4(baked * clamp((0.5 + dot(bent, from)) / max(0.5 + dot(flat_normal, from), 0.2), 0.25, 2.0), 1.0);
	// The sky is mirrored only as far as its light gets here. The rest of a mirror shows the light of the room.
	l.radiance = vec4(baked * 0.8, 1.0 - lean.a);
	return l;
}

/** The normal with the relief of a picture, two numbers of it, laid on. */
vec3 bend(vec3 normal, vec3 tangent, vec3 binormal, vec2 slope, float depth) {
	slope = (slope * 2.0 - 1.0) * depth;
	return normalize(normal + tangent * slope.x + binormal * slope.y);
}
