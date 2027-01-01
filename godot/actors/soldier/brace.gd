class_name Brace
extends SkeletonModifier3D
## Makes one body of the legs and the upper body that the AnimationTree plays, and puts it where the rules say it can be hit.
##
## The clips (tools/godot/soldier/clips.ts) hold the two apart. Legs come with two hints for the back: on `waist` how a stride turns the chest,
## on `ribs` how far the chest leans forward over these legs. What the hands do comes as if the chest were upright, hanging on `chest`.
## Here the back is bent between the two, arms and head keep the direction the gun has, and then the hips move so that the middle of the head
## lies where the rules look for it (`ray_body` in sim/fight.gd). The feet stay where the clip has them.
##
## Nothing here stays in the skeleton: the next frame begins with what the tree plays again.

## The middle of the head, seen from the joint it turns on.
const SKULL := Vector3(0.0, 0.125, -0.012)
## The rules have the middle of the head this far below the top. The one that is drawn sits a little high in it: the chin is not the middle.
const CROWN: float = 0.2
const HIGH: float = 0.065
## How far the head may stray before the hips make up for it: up and down, and sideways.
const PLAY := Vector2(0.025, 0.04)
## How high the joint of the toes is while the sole lies on the floor.
const TOE: float = 0.006
## From the hip to the ankle, as far as a leg goes.
const LEG: float = 0.79
## Fades a fall in from how they stood, in seconds.
const LET_GO: float = 0.14
const FINGERS := ["thumb", "index", "middle", "ring", "pinky"]

## What soldier.gd says, before each frame.
var height: float = 1.8
var ground: bool = true
## 0 to 1: sliding, in the air, running.
var down: float = 0.0
var air: float = 0.0
## How far the arms and the head have to be turned up for a look the clip does not know of.
var pitch: float = 0.0
## How much of the stride's swing the gun follows: only at a sprint.
var loose: float = 0.0
## The body as a whole: starting, braking, being struck.
var bend := Vector3.ZERO
## What a shot gives back, in metres.
var kick: float = 0.0
## The hips go down by so much, for landing.
var dip: float = 0.0
## Where hips and legs point away from where the gun does. In a slide, or while the feet are still to follow.
var hips_turn: float = 0.0
var foot_turn := PackedFloat32Array([0.0, 0.0])
var foot_lift := PackedFloat32Array([0.0, 0.0])
## Seconds since they fell, or -1.
var fallen: float = -1.0
## Remembers the pose of this frame, for the fall that begins with the next.
var keep: bool = false

## Where things came to be, seen from the soldier: for muzzles, names and checks.
var head_at := Vector3(0, 1.66, 0)
var gun_at := Transform3D(Basis(), Vector3(0.1, 1.4, -0.3))
var hand_at := Vector3(0, 1, 0)
var ankle_at: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]

var _s: Skeleton3D
var _b: Dictionary = {}
var _off: PackedVector3Array = []
var _leg: Array = []
var _pits: Array = []
var _was_q: Array[Quaternion] = []
var _was_p: PackedVector3Array = []

func _ready() -> void:
	_s = get_skeleton()
	for i in _s.get_bone_count():
		_b[_s.get_bone_name(i)] = i
		_off.append(_s.get_bone_rest(i).origin)
		_was_q.append(Quaternion.IDENTITY)
		_was_p.append(_s.get_bone_rest(i).origin)
	for d: String in ["R", "L"]:
		_leg.append([_b["leg" + d], _b["shin" + d], _b["foot" + d], _b["toe" + d]])
		_pits.append([_b["pit" + d], _b["clav" + d], _b["arm" + d], _off[_b["fore" + d]].normalized(), _s.get_bone_global_rest(_b["pit" + d]).origin - _s.get_bone_global_rest(_b["arm" + d]).origin])

func _process_modification_with_delta(_dt: float) -> void:
	if fallen >= 0.0:
		_fall()
	else:
		_stand()
	_armpits()
	if keep:
		keep = false
		for i in _was_q.size():
			_was_q[i] = _s.get_bone_pose_rotation(i)
			_was_p[i] = _s.get_bone_pose_position(i)
	var h: int = _b["handL"]
	hand_at = _s.get_bone_global_pose(h) * Vector3(-0.03, -0.09, -0.03)
	gun_at = _s.get_bone_global_pose(_b["gun"])

## They let go of everything: from the pose they had to the clip of the fall.
func _fall() -> void:
	var k := smoothstep(0.0, LET_GO, fallen)
	if k < 1.0:
		for i in _was_q.size():
			_s.set_bone_pose_rotation(i, _was_q[i].slerp(_s.get_bone_pose_rotation(i), k))
			_s.set_bone_pose_position(i, _was_p[i].lerp(_s.get_bone_pose_position(i), k))
	head_at = _s.get_bone_global_pose(_b["head"]) * SKULL

func _stand() -> void:
	var s := _s
	var hips := s.get_bone_pose_rotation(0)
	var at := s.get_bone_pose_position(0)
	var sway := s.get_bone_pose_rotation(_b.waist)
	var lean := s.get_bone_pose_rotation(_b.ribs)
	var aim := s.get_bone_pose_rotation(_b.chest)
	var all := Quaternion.from_euler(bend)
	# Hips and legs go another way than the gun.
	var ankles: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
	var soles: Array[Quaternion] = [Quaternion.IDENTITY, Quaternion.IDENTITY]
	for i in 2:
		var l: Array = _leg[i]
		var thigh := hips * s.get_bone_pose_rotation(l[0])
		var shin := thigh * s.get_bone_pose_rotation(l[1])
		ankles[i] = at + hips * _off[l[0]] + thigh * _off[l[1]] + shin * _off[l[2]]
		soles[i] = shin * s.get_bone_pose_rotation(l[2])
		var t := hips_turn + foot_turn[i]
		if t != 0.0:
			var q := Quaternion(Vector3.UP, t)
			ankles[i] = q * ankles[i]
			soles[i] = q * soles[i]
		ankles[i].y += foot_lift[i]
		# Between two clips a toe may dip into the floor.
		if ground:
			ankles[i].y += maxf(0.0, TOE - ankles[i].y - (soles[i] * _off[l[3]]).y)
	if hips_turn != 0.0 or foot_turn[0] != 0.0 or foot_turn[1] != 0.0:
		var q := Quaternion(Vector3.UP, hips_turn + (foot_turn[0] + foot_turn[1]) * 0.35)
		hips = q * hips
		at = q * at
	# The back, from the hips to where the gun wants the chest.
	var chest := (all * sway * lean * aim).normalized()
	var waist := hips.slerp(chest, 0.3)
	var ribs := hips.slerp(chest, 0.7)
	var arms := (Quaternion.IDENTITY.slerp(sway, loose) * Quaternion(Vector3.RIGHT, pitch + kick * 0.5) * aim).normalized()
	var back := chest.inverse() * arms
	var neck := (arms * s.get_bone_pose_rotation(_b.neck)).normalized()
	var head := neck * s.get_bone_pose_rotation(_b.head)
	# The head belongs where the rules have it. Whatever the back does, the hips make up for it.
	var up := hips * _off[_b.waist] + waist * _off[_b.ribs] + ribs * _off[_b.chest] + chest * _off[_b.neck] + neck * _off[_b.head] + head * SKULL
	var now := at + up
	# Sitting in a slide they are lower in it, or they would float over the floor.
	var want := Vector3(0.0, height - CROWN + HIGH * (1.0 - down), lerpf(-0.05, 0.02, down))
	var miss := now - want
	var shift := -Vector3(miss.x - clampf(miss.x, -PLAY.y, PLAY.y), miss.y - clampf(miss.y, -PLAY.x, PLAY.x), miss.z - clampf(miss.z, -PLAY.y, PLAY.y))
	shift.y += dip
	# Nobody is lifted off their feet for it: the hips rise no further than the leg they stand on is long.
	if air < 0.5:
		var i := 0 if ankles[0].y < ankles[1].y else 1
		var d := ankles[i] - (at + shift + hips * _off[_leg[i][0]])
		var most := LEG * LEG - d.x * d.x - d.z * d.z
		if most > 0.01:
			shift.y -= maxf(0.0, -d.y - sqrt(most))
	at += shift
	s.set_bone_pose_position(0, at)
	s.set_bone_pose_rotation(0, hips)
	s.set_bone_pose_rotation(_b.waist, hips.inverse() * waist)
	s.set_bone_pose_rotation(_b.ribs, waist.inverse() * ribs)
	s.set_bone_pose_rotation(_b.chest, ribs.inverse() * chest)
	s.set_bone_pose_rotation(_b.neck, chest.inverse() * neck)
	for d: String in ["clavR", "clavL"]:
		var i: int = _b[d]
		s.set_bone_pose_rotation(i, back * s.get_bone_pose_rotation(i))
		# The shoulders go with the eye and not with the bent back, or the sights would leave it.
		var from := _off[i] - _off[_b.neck]
		s.set_bone_pose_position(i, _off[i] + (back * from - from) * 0.8 + back * Vector3(0, 0, kick))
	# In the air the legs come along, on the ground the feet stay.
	for i in 2:
		_limb(i, at, hips, ankles[i] + shift * air, soles[i])
	head_at = now + shift

## Bends a leg so that its foot is where it belongs. The knee goes where the clip has it.
func _limb(i: int, at: Vector3, hips: Quaternion, to: Vector3, sole: Quaternion) -> void:
	var l: Array = _leg[i]
	var thigh := hips * _s.get_bone_pose_rotation(l[0])
	var shin := thigh * _s.get_bone_pose_rotation(l[1])
	var root := at + hips * _off[l[0]]
	var a := thigh * _off[l[1]]
	var b := shin * _off[l[2]]
	var la := a.length()
	var lb := b.length()
	var d := to - root
	var far := clampf(d.length(), absf(la - lb) + 0.02, (la + lb) * 0.998)
	var dir := d.normalized()
	var old := (a + b).normalized()
	# Turned as a whole first, then bent at the knee.
	var swing := Quaternion(old, dir)
	a = swing * a
	var pole := a - dir * a.dot(dir)
	pole = pole.normalized() if pole.length_squared() > 1e-6 else (hips * Vector3.FORWARD)
	var along := (la * la - lb * lb + far * far) / (2.0 * far)
	var knee := dir * along + pole * sqrt(maxf(0.0, la * la - along * along))
	var foot := dir * far
	thigh = Quaternion(a.normalized(), knee.normalized()) * swing * thigh
	shin = swing * shin
	shin = Quaternion((shin * _off[l[2]]).normalized(), (foot - knee).normalized()) * shin
	_s.set_bone_pose_rotation(l[0], (hips.inverse() * thigh).normalized())
	_s.set_bone_pose_rotation(l[1], (thigh.inverse() * shin).normalized())
	_s.set_bone_pose_rotation(l[2], (shin.inverse() * sole).normalized())
	ankle_at[i] = root + foot

## The hollows under the arms turn half as far as the arm swings and draw up into the shoulder, or cloth would hang from the ribs to the elbow like a wing.
func _armpits() -> void:
	for p: Array in _pits:
		var clav := _s.get_bone_pose_rotation(p[1])
		var arm := clav * _s.get_bone_pose_rotation(p[2])
		var dir: Vector3 = p[3]
		var now := arm * dir
		var up := clampf((now.y - dir.y) / 1.5, 0.0, 1.0)
		var half := Quaternion.IDENTITY.slerp(Quaternion(dir, now.normalized()), 0.5)
		_s.set_bone_pose_rotation(p[0], half)
		_s.set_bone_pose_position(p[0], _s.get_bone_pose_position(p[1]) + clav * _s.get_bone_pose_position(p[2]) + half * ((p[4] as Vector3) * (1.0 - 0.42 * up)))
