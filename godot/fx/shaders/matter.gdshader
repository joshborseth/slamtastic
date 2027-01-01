shader_type spatial;
render_mode unshaded, blend_premul_alpha, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, skip_vertex_transform;
// Smoke, dust, fire and blood.
#define MATTER
#include "res://fx/shaders/bits.gdshaderinc"
