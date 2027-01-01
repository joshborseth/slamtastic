shader_type spatial;
// Plain things in the hands: the iron sights and their marks, the lamp of a frag, the device for the bomb (which has its colours in its corners and its finish in UV).
#include "lens.gdshaderinc"

uniform vec3 color : source_color = vec3(1.0);
uniform vec3 glow = vec3(0.0);
uniform float rough = 1.0;
uniform float metal = 1.0;
/** Whether colour, roughness and metal come from the corners. */
uniform bool painted = false;

void vertex() {
	POSITION = through_lens((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, PROJECTION_MATRIX);
}
void fragment() {
	ALBEDO = painted ? COLOR.rgb : color;
	ROUGHNESS = painted ? UV.x : rough;
	METALLIC = painted ? UV.y : metal;
	EMISSION = glow;
}
