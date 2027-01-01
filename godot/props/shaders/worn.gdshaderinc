// Steel under paint that chips (WORN in client/gfx/materials.ts). The alpha of the paint says how whole it is: the upper half takes the map's tint, the lower half keeps its own colour.
// Slow noise moves the rust about, so no two boxes of one kind look alike.
#include "prop.gdshaderinc"
uniform sampler2D paint : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D slopes : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D matter : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
varying flat vec2 shift;

float dice(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
/** Rust that weeps from a bolt or a seam: x is the spot it comes from, y the streak below, which gets thinner and paler until it is gone. One in every field of `size`, if at all. */
vec2 weeping(vec2 p, vec2 size, float often, float high, float waver) {
	vec2 q = p / size, id = floor(q), f = fract(q);
	float a = dice(id + 0.37), b = dice(id + 7.91), c = dice(id * 1.7 + 3.3);
	float top = high + 0.12 * b, len = mix(0.2, 0.75, c * c), t = (top - f.y) / len, x = (f.x - 0.3 - 0.4 * c + waver * max(t, 0.0)) * size.x, wide = size.x * (0.08 + 0.17 * b * b);
	float on = step(a, often), down = clamp(t, 0.0, 1.0), half_wide = wide * 1.25 * (1.0 - down * 0.85);
	return on * vec2(1.0 - smoothstep(wide * 0.45, wide * 1.15, length(vec2(x, (f.y - top) * size.y * 0.8))), step(0.0, t) * (1.0 - smoothstep(half_wide * 0.3, half_wide, abs(x))) * pow(1.0 - down, 0.7));
}

void vertex() {
	COLOR.rgb *= mix(vec3(1.0), tint, step(0.5, COLOR.a));
	shift = fract(MODEL_MATRIX[3].xz * vec2(0.371, 0.613));
#ifdef BAKED
	light_uv = patch.xy + UV2 * patch.zw;
#endif
}

void fragment() {
	vec2 uv = vec2(UV.x, 1.0 - UV.y);
	vec3 world = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vec4 under = texture(paint, UV), slow = texture(noise, uv * 0.19 + shift), quick = texture(noise, uv * 0.83 + shift.yx);
	// How many metres one goes up along v: about 2 on a wall of ours, -2 on a model's, where v counts from the top, next to nothing on floors.
	vec2 ux = dFdx(uv), uy = dFdy(uv);
	float turn = ux.x * uy.y - uy.x * ux.y, rise = (ux.x * dFdy(world.y) - uy.x * dFdx(world.y)) / (abs(turn) < 1e-12 ? 1e-12 : turn), upright = smoothstep(1.0, 1.5, abs(rise));
	float above = texture(noise, uv * 0.19 + shift + vec2(0.0, rise < 0.0 ? -0.045 : 0.045)).r;
	float whole = COLOR.a >= 0.5 ? COLOR.a * 2.0 - 1.0 : COLOR.a * 2.0;
	// Paint fails where it is thin: at edges, seams and feet, which the models say. On whole sheets only a few small spots go.
	float weak = 1.0 - whole, patchy = pow(slow.r, 6.0), thin = weak * weak;
	float sheet = 1.0 - smoothstep(0.2, 0.5, weak);
	// Below edges and bolts it runs down: long runs from the seam under the roof of a container, short ones from single spots, more of both where the sheet is in a bad way.
	vec2 on = vec2(uv.x, rise < 0.0 ? 1.0 - uv.y : uv.y), at = on + shift, runs = vec2(0.0);
	float waver = (quick.r - 0.5) * 0.25, bad = clamp(weak * 1.6 + smoothstep(0.45, 0.9, slow.r) * 0.45, 0.0, 1.0);
	if (upright > 0.0 && weak > 0.04) runs = max(weeping(vec2(at.x, on.y), vec2(0.13, 1.3), 0.16 + 0.7 * bad, 0.8, waver), weeping(at + 0.43, vec2(0.085, 0.47), 0.06 + 0.35 * bad, 0.7, waver) * vec2(1.0, 0.8)) * upright * min(1.0, weak * 9.0);
	float gone = weak * (0.02 + patchy * (0.22 + 0.3 * slow.a) + 0.16 * quick.g * slow.a * slow.a) * mix(1.0, 0.3, sheet) + runs.x * (0.25 + 0.5 * quick.b) + runs.y * runs.y * 0.16 + thin * (0.55 + patchy * 1.3 + 0.5 * quick.g) * mix(1.0, 0.35, sheet) + smoothstep(0.75, 1.0, weak) * 0.7;
	float coated = smoothstep(gone - 0.03, gone + 0.045, under.a), lip = coated * (1.0 - smoothstep(gone + 0.03, gone + 0.16, under.a));
	vec3 coat = COLOR.rgb * (0.8 + 0.3 * slow.a + 0.14 * quick.b);
	// Rust that has run down from there over the paint, and rain that has washed it.
	float run = smoothstep(0.4, 0.95, quick.g) * smoothstep(0.02, 0.22, weak * (pow(above, 5.0) * 0.8 + patchy * 0.6 + weak * 0.7)) * mix(1.0, 0.6, sheet);
	coat = mix(coat, coat * vec3(0.6, 0.45, 0.32) + vec3(0.022, 0.012, 0.005), run * 0.75);
	coat = mix(coat, coat * vec3(0.3, 0.14, 0.06) + vec3(0.05, 0.02, 0.006), clamp(runs.y * (0.7 + 0.6 * quick.g), 0.0, 0.92));
	coat = mix(coat, coat * vec3(0.6, 0.48, 0.38) + vec3(0.016, 0.009, 0.004), lip * 0.6);
	// Rust is burnt orange where it is young, at the rim, and dark brown at its heart. Never red: that is what blood looks like.
	float grain = dot(under.rgb, vec3(0.4, 0.5, 0.1)) * 5.6, heart = smoothstep(0.02, 0.3, gone - under.a + 0.12 * (slow.r - 0.5));
	vec3 rust = mix(vec3(0.26, 0.112, 0.036), vec3(0.082, 0.042, 0.024), heart) * clamp(grain, 0.35, 1.5), arm = texture(matter, UV).rgb;
	ALBEDO = mix(rust, coat, coated);
	ROUGHNESS = mix(arm.g, 0.4 + 0.22 * quick.b + run * 0.2, coated); METALLIC = 0.2 * (1.0 - coated); AO = mix(1.0, arm.r, 0.9);
	vec3 flat_normal = NORMAL;
	NORMAL = relief(texture(slopes, UV).rgb, 1.15 * mix(1.0, 0.18 + lip, coated), NORMAL, TANGENT, BINORMAL);
	#include "lit.gdshaderinc"
}
