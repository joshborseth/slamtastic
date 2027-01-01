class_name HandsArms
extends RefCounted
## The player's own arms: one skinned mesh for both, bent by placing the wrists. client/gfx/hands/arms.ts. Sides are 0 for the right and 1 for the left.

const RIGHT := 0
const LEFT := 1
## Where the sleeves go, behind the eye and out of the picture.
const BODY: Array[Vector3] = [Vector3(0.22, -0.24, 0.12), Vector3(-0.22, -0.24, 0.12)]
const DIGITS: PackedStringArray = ["thumb1", "thumb2", "thumb3", "point1", "point2", "point3", "middle1", "middle2", "middle3", "palm", "ring1", "ring2", "ring3", "pink1", "pink2", "pink3"]
const BACK := Vector3(0, 0, -1)

class Limb:
	var arm: int
	var fore: int
	var hand: int
	var digits: PackedInt32Array = []
	var upper: float
	var lower: float
	var arm_turn: Quaternion
	var rest: Quaternion
	var frame: Quaternion
	## Where its bones are now, in front of the eye.
	var wrist := Vector3.ZERO
	var wrist_turn := Quaternion.IDENTITY
	var fore_at := Vector3.ZERO
	var fore_turn := Quaternion.IDENTITY
	var arm_at := Vector3.ZERO
	var arm_way := Quaternion.IDENTITY
	## How much longer than it is the upper arm is drawn.
	var long := 1.0

var skeleton: Skeleton3D
var limbs: Array[Limb] = []

func _init(bones: Skeleton3D, data: HandsData) -> void:
	skeleton = bones
	for s: String in ["R", "L"]:
		var l := Limb.new()
		var d: Dictionary = data.limbs[s]
		l.arm = bones.find_bone(s + "_arm")
		l.fore = bones.find_bone(s + "_elbow")
		l.hand = bones.find_bone(s + "_wrist")
		for n in DIGITS:
			l.digits.append(bones.find_bone(s + "_" + n))
		l.upper = d.upper
		l.lower = d.lower
		l.arm_turn = d.arm_turn
		l.rest = d.rest
		l.frame = d.frame
		limbs.append(l)

## How the badge lies on a forearm in the rest: on its outside, `behind` the wrist and `round` the arm, its top toward the hand so that it reads from the eye.
func badge(behind: float = 0.135, round_: float = 0.35) -> Transform3D:
	var l := limbs[LEFT]
	var hand := skeleton.get_bone_global_rest(l.hand)
	var fore := (hand.origin - skeleton.get_bone_global_rest(l.fore).origin).normalized()
	var back := hand.basis.get_rotation_quaternion() * l.frame.inverse() * Vector3.UP
	var out := (back - fore * back.dot(fore)).normalized().rotated(fore, round_)
	return Transform3D(Basis(fore.cross(out), fore, out), hand.origin - fore * behind)

## How a hand is turned when its fingers point along `f` and its back along `u`.
func aim(side: int, f: Vector3, u: Vector3) -> Quaternion:
	var z := -f.normalized()
	var x := u.cross(z).normalized()
	return Basis(x, z.cross(x), z).get_rotation_quaternion() * limbs[side].frame

## The wrist's bend for a hand turned like `turn` on a forearm that comes along `fore`.
func bent(side: int, turn: Quaternion, fore: Vector3) -> Quaternion:
	var q := turn * limbs[side].rest.inverse()
	return (Quaternion(q * BACK, fore) * q).inverse() * turn

## Puts a wrist somewhere. `bend` is the wrist against the forearm, which says where the elbow wants to be; the shoulder keeps it honest.
## Moves are made for shoulders in front of the eye. Ours are behind it, so what is seen above the elbow goes to `body`.
func place(side: int, wrist: Vector3, turn: Quaternion, bend: Quaternion, shoulder: Vector3, body: Vector3) -> void:
	var l := limbs[side]
	l.wrist = wrist
	l.wrist_turn = turn
	var q := turn * bend.inverse()
	var want := q * BACK
	var elbow := wrist - want * l.lower
	var reach := wrist - shoulder
	var far := maxf(reach.length(), absf(l.lower - l.upper) + 0.02)
	if far < l.upper + l.lower - 0.004:
		# The elbow lies on a circle around the line from shoulder to wrist: take the point nearest to where it wants to be.
		reach /= far
		var a := (l.upper * l.upper - l.lower * l.lower + far * far) / (2.0 * far)
		var r := sqrt(maxf(0.0, l.upper * l.upper - a * a))
		var mid := shoulder + reach * a
		elbow -= mid
		elbow -= reach * elbow.dot(reach)
		if elbow.length_squared() < 1e-6:
			elbow = Vector3.DOWN
		elbow = elbow.normalized() * r + mid
	else:
		elbow = wrist - reach.normalized() * l.lower
	var way := (wrist - elbow).normalized()
	l.fore_turn = (Quaternion(want, way) * q).normalized()
	l.fore_at = wrist - way * l.lower
	q = l.fore_turn * l.arm_turn
	var up := elbow - body
	# It is as long as it has to be to get there, so a stretched arm never shows where the sleeve ends.
	var long := maxf(l.upper, up.length())
	up = up.normalized()
	l.long = long / l.upper
	l.arm_way = (Quaternion(q * BACK, up) * q).normalized()
	l.arm_at = elbow - up * long
	_bone(l.hand, l.wrist, l.wrist_turn)
	_bone(l.fore, l.fore_at, l.fore_turn)
	_bone(l.arm, l.arm_at, l.arm_way)
	skeleton.set_bone_pose_scale(l.arm, Vector3(1.0, 1.0, l.long))

func _bone(i: int, at: Vector3, turn: Quaternion) -> void:
	skeleton.set_bone_pose_position(i, at)
	skeleton.set_bone_pose_rotation(i, turn)

func fingers(side: int, r: Array[Quaternion]) -> void:
	var l := limbs[side]
	for i in 16:
		skeleton.set_bone_pose_rotation(l.digits[i], r[i])
