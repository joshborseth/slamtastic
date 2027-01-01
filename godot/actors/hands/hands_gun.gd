class_name HandsGun
extends Node3D
## One gun as it is held: its parts and how they travel, and how the hands' moves lie on it. `gun3D` of client/gfx/guns.ts and `Held` of client/gfx/hands.ts.
## The barrel points to -z, the web of the right hand is near 0.

## One stretch of a part's way, for `k` from `a` to `b`: a shift, and a turn about a line through `about`.
class Step:
	var part: Node3D
	var a := 0.0
	var b := 1.0
	var by := Vector3.ZERO
	var axis := Vector3.ZERO
	var turn := 0.0
	var about := Vector3.ZERO

var id := 0
var file := ""
## "carbine", "smg", "sniper" or "pistol": which set of moves belongs to it.
var kind := ""
## Places on it, in metres: eye, muzzle, grip, fore, eject, well, bolt.
var at: Dictionary
var parts: Dictionary = {}
var moves: Dictionary = {}
## Hands that leave their places during a move, and how far each place on this gun is from where the moves expect it.
var paths: Dictionary
var by: Dictionary
var cupped := false
var cup_wrist := Vector3.ZERO
var cup_turn := Quaternion.IDENTITY
var cup_fingers: Array[Quaternion] = []
var thumb: Array[Quaternion] = []
## Shoulders these moves hang from.
var shoulder_r := Vector3.ZERO
var shoulder_l := Vector3.ZERO

var hip := Vector3.ZERO
var turn := Vector3.ZERO
## From the eye to the sight when aiming.
var eye := 0.0
var dot := 0.0
## How much lower it lies in a slide.
var slid := 0.0
var kick: Dictionary
var acts: Dictionary
## Where it is brought while it is loaded, while its bolt is worked, and while it is made ready: a place and a turn, or nothing.
var loading: Array = []
var turned: Array = []
var racked: Array = []
## The ways from the elbows to the wrists, where the moves would lay a sleeve across the picture.
var arm_r := Vector3.ZERO
var arm_l := Vector3.ZERO
## Low across the body in a run, and laid over in a slide.
var across: Array
var high: Array
var lain: Array
## When the magazine leaves and comes back in a reload, and in one of an empty gun; how long after a shot its case comes out.
var mag_times: Array
var pulled := 0.0
## For what goes along with the left hand.
var _about := Vector3.ZERO
var _to := Vector3.ZERO
var _ways: Dictionary = {}

func _init(number: int, data: HandsData) -> void:
	var d: Dictionary = data.guns[str(number)]
	id = number
	file = d.file
	name = file
	kind = d.set
	at = d.at
	paths = d.paths
	by = d.by
	hip = d.hip
	turn = d.turn
	eye = d.eye
	dot = d.dot
	slid = d.slid
	kick = d.kick
	acts = d.acts
	loading = d.show
	turned = d.turned if d.turned != null else []
	racked = d.racked if d.racked != null else []
	if d.arm != null:
		arm_r = (d.arm as Vector3).normalized()
	if d.rest_arm != null:
		arm_l = (d.rest_arm as Vector3).normalized()
	across = d.across
	high = d.high
	lain = d.lain
	mag_times = d.mag
	pulled = d.pulled
	_about = d.about
	_to = d.to
	thumb.assign(d.thumb)
	if d.cup != null:
		cupped = true
		cup_wrist = d.cup.wrist
		cup_turn = d.cup.turn
		cup_fingers = HandsMove.turns((d.cup.fingers as PackedByteArray).to_float32_array())
	var s: Dictionary = data.moves[kind]
	shoulder_r = s.shoulder_r
	shoulder_l = s.shoulder_l
	for m: String in s.moves:
		moves[m] = HandsMove.new(s.moves[m])
	var scene: PackedScene = load("res://actors/hands/%s.glb" % file)
	var body := scene.instantiate()
	add_child(body)
	for o: Node in body.find_children("*", "MeshInstance3D", true, false):
		parts[String(o.name)] = o
	for part: String in d.moves:
		var list: Array[Step] = []
		for w: Dictionary in d.moves[part]:
			if not parts.has(w.part):
				continue
			var x := Step.new()
			x.part = parts[w.part]
			x.a = w.of[0]
			x.b = w.of[1]
			if w.get("by") != null:
				x.by = w.by
			if w.get("axis") != null:
				x.axis = (w.axis as Vector3).normalized()
				x.turn = w.turn
				x.about = w.about
			list.append(x)
		_ways[part] = list

## Moves a part along its own way: 0 is at rest, 1 all the way. A gun without that part ignores it.
func go(part: String, t: float) -> void:
	if not _ways.has(part):
		return
	var list: Array[Step] = _ways[part]
	for s in list:
		s.part.transform = Transform3D.IDENTITY
	for s in list:
		var x := clampf((t - s.a) / (s.b - s.a), 0.0, 1.0)
		if x == 0.0:
			continue
		var w := s.part.transform
		if s.axis != Vector3.ZERO:
			var q := Basis(s.axis, s.turn * x)
			w = Transform3D(q * w.basis, q * (w.origin - s.about) + s.about)
		w.origin += s.by * x
		s.part.transform = w

## Lays the magazine where the left hand has it.
func carry(place: Vector3, way: Quaternion) -> void:
	if parts.has("mag"):
		(parts.mag as Node3D).transform = Transform3D(Basis(way), way * -_about + place + _to)
