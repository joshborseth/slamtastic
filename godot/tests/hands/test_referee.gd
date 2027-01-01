extends SlamTest
## Plays the stories that tools/godot/hands_referee.ts played with the browser game's own hands, and holds every picture against what the original did.

const CLOSE := 0.0004
const TURN := 0.0015
var _worst := {}

func _init() -> void:
	pass

func _place(got: Vector3, want: Array, what: String) -> void:
	var d := got.distance_to(Vector3(want[0], want[1], want[2]))
	checks += 1
	if d > CLOSE:
		_bad(what, d)

func _way(got: Quaternion, want: Array, what: String) -> void:
	var q := Quaternion(want[0], want[1], want[2], want[3]).normalized()
	var d := Vector4(got.x, got.y, got.z, got.w).distance_to(Vector4(q.x, q.y, q.z, q.w) * (-1.0 if got.dot(q) < 0.0 else 1.0))
	checks += 1
	if d > TURN:
		_bad(what, d)

func _bad(what: String, d: float) -> void:
	_worst[what] = maxf(d, _worst.get(what, 0.0))

func _node(got: Transform3D, want: Array, what: String) -> void:
	_place(got.origin, want[0], what + " place")
	_way(got.basis.get_rotation_quaternion(), want[1], what + " turn")

func test_the_hands_do_what_the_original_did() -> void:
	var all: Array = (JSON.parse_string(FileAccess.get_file_as_string("res://tests/hands/referee.json")) as Dictionary).stories
	var rig := HandsRig.new()
	for story: Dictionary in all:
		_play(rig, story)
	if OS.has_environment("ALL"):
		for what: String in _worst:
			print(what, " ", _worst[what])
	for what: String in _worst:
		failed.append("%s: off by %.5f" % [what, _worst[what]])
	rig.free()

func _play(rig: HandsRig, story: Dictionary) -> void:
	rig.anew()
	rig.sway.luck = func() -> float: return 0.5
	rig._time = 0.0
	rig._loads = 0
	rig._tap = -1
	rig._tap_from = Vector3.ZERO
	rig._tap_to = Vector3.ZERO
	var s := HandsState.new()
	s.gun = int(story.gun)
	for i in 40:
		rig.update(1.0 / 60.0, s)
	rig.cuts = 0
	var label := "%s %d" % [story.name, story.gun]
	for step: Dictionary in story.steps:
		for k: String in step.s:
			if k in s:
				s.set(k, step.s[k])
		for did: Array in step.get("did", []):
			match did[0]:
				"fired": rig.sway.fired(rig.gun, did[1], SlamGuns.gun(s.gun))
				"hop": rig.sway.hop()
				"landed": rig.sway.landed(did[1])
				"slid": rig.sway.slid(did[1])
				"cancelled": rig.sway.cancelled(did[1])
				"struck": rig.sway.struck(did[1], did[2])
				"begin": rig.begin()
		rig.update(1.0 / 60.0, s)
		if step.has("see"):
			_see(rig, step.see, label)

func _see(rig: HandsRig, w: Dictionary, label: String) -> void:
	_node(rig.hold.transform, w.hold, label + " gun")
	_place(Vector3(rig.sway.head_pitch, rig.sway.head_roll, rig.sway.head_y), w.head, label + " head")
	eq(rig.gun.id, int(w.gun), label + " which gun")
	for side in 2:
		var l := rig.arms.limbs[side]
		var a: Array = w.arms[side]
		var who := label + (" left" if side else " right")
		_place(l.wrist, a[0], who + " wrist")
		_way(l.wrist_turn, a[1], who + " wrist turn")
		_place(l.fore_at, a[2], who + " elbow")
		_way(l.fore_turn, a[3], who + " forearm turn")
		_place(l.arm_at, a[4], who + " shoulder")
		_way(l.arm_way, a[5], who + " arm turn")
		near(l.long, a[6], 0.003, who + " arm length")
		for i in 4:
			_way(rig.arms.skeleton.get_bone_pose_rotation(l.digits[[0, 4, 8, 15][i]]), a[7 + i], who + " fingers")
	for p: String in w.parts:
		_node((rig.gun.parts[p] as Node3D).transform, w.parts[p], label + " " + p)
	for x: Array in [["thing", rig.things], ["knife", rig.blade.root], ["device", rig.device]]:
		eq((x[1] as Node3D).visible, w[x[0]] != null, "%s %s seen" % [label, x[0]])
		if w[x[0]] != null:
			_node((x[1] as Node3D).transform, w[x[0]], "%s %s" % [label, x[0]])
