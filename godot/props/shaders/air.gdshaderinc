// For what hangs in the air: how far the solid world lies behind a pixel, and the light the sky and the sun give to steam.
uniform sampler2D deep : hint_depth_texture, repeat_disable, filter_nearest;
/** Along the view, in metres. */
float metres(vec2 screen, mat4 back) { vec4 p = back * vec4(screen * 2.0 - 1.0, texture(deep, screen).r, 1.0); return -p.z / p.w; }
/** Fades a see-through thing as it nears what is behind it. */
float soft(vec2 screen, mat4 back, float z, float size) { return clamp((metres(screen, back) + z) / size, 0.0, 1.0); }
const vec3 SKY_LIGHT = vec3(0.522, 0.604, 0.769), SUN_LIGHT = vec3(1.0667, 0.9167, 0.7167);
float hash(float n) { return fract(sin(n) * 43758.5453); }
/** Bursts: whether something is thrown out at a moment, from a source with `every` seconds from one burst to the next, 0 for one that never stops. */
float burst(float t, float every, float seed) { return every <= 0.0 ? 1.0 : step(fract(t / every + seed), 0.55) * step(0.22, hash(floor(t * 11.0) + seed * 91.0)); }
