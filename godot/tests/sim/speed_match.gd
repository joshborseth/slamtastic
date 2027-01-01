extends SceneTree
## Measures what the steps of whole matches on Foundry cost: everybody fights, falls and comes back all the time.
##    godot --headless --path godot --script res://tests/sim/speed_match.gd -- hardpoint|search|team|control [steps] [seed] [runs]
## The same match is played several times, and of every step only the quickest time counts: what others do on the machine at the same time is not the rules' fault.
## One more run counts rays and bodies, which do not depend on the machine at all. The worst steps are listed with what happened in them.

const K := preload("res://sim/k.gd")
const MODES: Dictionary[String, int] = { hardpoint = K.M_ZONE, search = K.M_FUSE, team = K.M_TEAM, control = K.M_CTRL }

## The same world, but it counts what it is asked.
class Counting:
	extends SlamWorld
	var rays: int = 0
	var bodies: int = 0
	func _cast(ox: float, oy: float, oz: float, dx: float, dy: float, dz: float, most: float, skip: int) -> SlamHit:
		rays += 1
		return super(ox, oy, oz, dx, dy, dz, most, skip)
	func _fits(x: float, y: float, z: float, h: float) -> bool:
		bodies += 1
		return super(x, y, z, h)
	static func of(w: SlamWorld) -> Counting:
		var c := Counting.new()
		for p in w.get_property_list():
			if p.usage & PROPERTY_USAGE_SCRIPT_VARIABLE:
				c.set(p.name, w.get(p.name))
		return c

var _what: PackedStringArray = []
var _rays: PackedInt32Array = []
var _bodies: PackedInt32Array = []
var _spawns: PackedInt32Array = []
var _before: Vector2i
var _names: Dictionary = (load("res://sim/k.gd") as GDScript).get_script_constant_map()

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	var name := args[0] if args.size() > 0 else "team"
	var steps := int(args[1]) if args.size() > 1 else 3600
	var dice := int(args[2]) if args.size() > 2 else 1
	var runs := int(args[3]) if args.size() > 3 else 3
	var best: PackedInt32Array = []
	var ticks: PackedInt32Array = []
	for r in runs:
		var g := SlamFoundryBrawl.new(MODES[name], dice)
		g.play(steps)
		if r == 0:
			best = g.took
			ticks = g.took_tick
		for k in best.size():
			best[k] = mini(best[k], g.took[k])
			ticks[k] = mini(ticks[k], g.took_tick[k])
	SlamFoundryPlay.watcher = _watch
	var g := SlamFoundryBrawl.new(MODES[name], dice)
	g.w = Counting.of(g.w)
	g.play(steps)
	SlamFoundryPlay.watcher = Callable()
	var order := range(best.size())
	order.sort_custom(func(a: int, b: int) -> bool: return best[a] > best[b])
	var sorted := best.duplicate()
	sorted.sort()
	var sum := 0
	var back := 0
	var over := 0
	for t in best:
		sum += t
		over += 1 if t > 4000 else 0
	for n in _spawns:
		back += n
	var rays := _rays.duplicate()
	rays.sort()
	var all := 0
	for n in rays:
		all += n
	print("%s, seed %d: %d steps, %d came back, %d fell: average %.2f ms, one in a hundred %.2f, worst %.2f, %d over 4 ms; rays a step: average %.1f, one in a hundred %d, most %d" % [
		name, dice, best.size(), back, g.count(K.E_KILL), sum / 1000.0 / best.size(), sorted[sorted.size() * 99 / 100] / 1000.0, sorted[-1] / 1000.0, over,
		float(all) / rays.size(), rays[rays.size() * 99 / 100], rays[-1]])
	for n: int in order.slice(0, 8):
		print("    step %d: %.2f ms, %.2f of it in `tick`, %d rays, %d bodies:%s" % [n, best[n] / 1000.0, ticks[n] / 1000.0, _rays[n], _bodies[n], _what[n]])
	quit()

func _watch(g: SlamFoundryPlay, _cmds: Array[SlamCmd], after: bool) -> void:
	var w: Counting = g.w
	if not after:
		_before = Vector2i(w.rays, w.bodies)
		return
	_rays.append(w.rays - _before.x)
	_bodies.append(w.bodies - _before.y)
	var kinds: Dictionary[String, int] = {}
	var said := ""
	var back := 0
	for e in g.log.list:
		for c: String in ["SHOT", "HIT", "KILL", "BLAST", "POP", "SPAWN", "MELEE", "THROW", "ZONE", "ROUND"]:
			if _names["E_" + c] == e.kind:
				kinds[c] = kinds.get(c, 0) + 1
		back += 1 if e.kind == K.E_SPAWN else 0
	for c in kinds:
		said += " %d %s" % [kinds[c], c.to_lower()]
	var wait := 0
	for p in g.ps:
		wait += 1 if p.alive == 0 and p.spawn_t <= 0.0 else 0
	if wait > 0:
		said += " %d waiting" % wait
	_spawns.append(back)
	_what.append(said)
