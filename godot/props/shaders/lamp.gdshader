shader_type spatial;
render_mode cull_disabled, diffuse_lambert;
// A lamp on a cord that sways in the wind (client/gfx/lamps.ts). It hangs from its origin; `cord` is how far down the shade is, and the corners above 1 m belong to the ceiling.
#include "wind.gdshaderinc"
instance uniform float cord = 0.5;
instance uniform vec3 shine = vec3(0.0);

void vertex() {
	VERTEX.y = (VERTEX.y > 1.0 ? 0.0 : VERTEX.y - cord);
	vec2 root = MODEL_MATRIX[3].xz;
	VERTEX.xz += WIND.xy * VERTEX.y * -0.045 * (0.7 * gust(root, TIME) + 0.4 * sin(TIME * 1.7 + dot(root, vec2(1.7, 2.9))));
}

void fragment() {
	ALBEDO = vec3(0.028, 0.042, 0.039);
	ROUGHNESS = 0.45; METALLIC = 0.4;
	EMISSION = shine;
}
