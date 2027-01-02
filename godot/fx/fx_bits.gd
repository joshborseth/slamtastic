class_name FxBits
extends FxStore
## What floats and flies. See shaders/bits.gdshaderinc for the row of each.

var kit: FxKit
## Whether its bits are lit by the sun, so that somebody has to ask how much of it reaches them.
var sunny: bool

func _init(of: FxKit, what: String, shader: Shader, many: int, priority: int, lit: bool) -> void:
	var q := QuadMesh.new()
	q.size = Vector2.ONE
	super(what, q, shader, many, 32, priority)
	kit = of
	sunny = lit

func add(p: Vector3, v: Vector3, o: FxBit) -> void:
	var born := kit.now + o.wait
	var i := take(born + o.life)
	f[i] = p.x
	f[i + 1] = p.y
	f[i + 2] = p.z
	f[i + 3] = born
	f[i + 4] = v.x
	f[i + 5] = v.y
	f[i + 6] = v.z
	f[i + 7] = o.life
	f[i + 8] = o.fall
	f[i + 9] = o.drag
	f[i + 10] = o.ground
	f[i + 11] = o.bounce
	f[i + 12] = o.a
	f[i + 13] = o.b
	f[i + 14] = randf() * TAU if is_nan(o.rot) else o.rot
	f[i + 15] = o.spin
	f[i + 16] = o.c.x
	f[i + 17] = o.c.y
	f[i + 18] = o.c.z
	f[i + 19] = o.k
	f[i + 20] = o.pic
	f[i + 21] = o.many
	f[i + 22] = o.how
	f[i + 23] = o.long
	f[i + 24] = o.rise
	f[i + 25] = o.fade
	f[i + 26] = o.glow
	f[i + 27] = o.heat
	f[i + 28] = (kit.sun(p) if sunny else 0.0) if is_nan(o.sun) else o.sun
	f[i + 29] = o.windy
	f[i + 30] = o.wobble
	f[i + 31] = o.soft
