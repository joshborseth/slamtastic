class_name FxBeams
extends FxStore
## Lines drawn from one place to another: tracers, the glow they leave, and the trail of vapour behind a heavy round. client/gfx/fx/beams.ts.

var kit: FxKit

func _init(of: FxKit) -> void:
	var q := PlaneMesh.new()
	q.orientation = PlaneMesh.FACE_Z
	q.size = Vector2.ONE
	q.subdivide_width = 11
	super("Beams", q, preload("res://fx/shaders/beams.gdshader"), 128, 16, 4)
	kit = of

## `speed` 0 shows the whole line at once. `long` is how much of it burns at a time.
func add(from: Vector3, to: Vector3, c: Vector3, wide: float, life: float, speed: float = 0.0, long: float = 0.0, k: float = 1.0, vapour: bool = false) -> void:
	var i := take(kit.now + life)
	f[i] = from.x
	f[i + 1] = from.y
	f[i + 2] = from.z
	f[i + 3] = kit.now
	f[i + 4] = to.x
	f[i + 5] = to.y
	f[i + 6] = to.z
	f[i + 7] = life
	f[i + 8] = c.x
	f[i + 9] = c.y
	f[i + 10] = c.z
	f[i + 11] = wide
	f[i + 12] = speed
	f[i + 13] = long
	f[i + 14] = 1.0 if vapour else 0.0
	f[i + 15] = k
