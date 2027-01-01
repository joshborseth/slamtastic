shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
// The flash of the gun in our hands.
#define HELD
#include "res://fx/shaders/bits.gdshaderinc"
