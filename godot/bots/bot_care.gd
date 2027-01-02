class_name BotCare
extends RefCounted
## Looking out for one's own side, where bullets do not ask whose they are: who of ours is in the way of a shot or about to be, and where something may be thrown.
## The bots of the browser game have nothing like it. Where friendly fire is off nobody asks here, and everything is as it was.
##
## It goes by what everybody can see of their own side: where they are (they are on the minimap and have their names over their heads), which way they are going,
## and, of other bots, what they have set out to do, which those who play together tell each other.

## Half as wide as a body, with the arms and a little more.
const BODY: float = 0.4
## So far over the head of somebody a shot still goes by.
const OVER: float = 0.12
## How far behind whom one shoots at it still counts who stands there.
const BEHIND: float = 4.0
## How many steps ahead one looks at who is about to run into the line.
const AHEAD: float = 9.0
## What one keeps clear of ours around something that goes off, beyond what it reaches.
const CLEAR: float = 0.8

## Who of ours is in the way, if `p` shoots along this yaw and pitch at somebody `near` metres off: -1 for somebody more to the left, 1 for more to the right, 0 for nobody.
## `turns` is how fast the gun turns, in radians a second. `here` and `on` are the stands, as in `BotSights.on`.
static func in_line(ps: Array[SlamPlayer], seat: int, yaw: float, pitch: float, turns: float, near: float, g: BotGround, on: PackedInt32Array) -> int:
	var p := ps[seat]
	var fx := -sin(yaw)
	var fz := -cos(yaw)
	var eye := p.y + p.height - SlamK.EYE
	var rise := tan(clampf(pitch, -1.3, 1.3))
	var wide := SlamGuns.cone(p, p.gun())
	var long := AHEAD * SlamK.DT
	for j in SlamK.SEATS:
		var o := ps[j]
		if j == seat or o.team != p.team or o.alive == 0 or o.active == 0:
			continue
		var dx := o.x - p.x
		var dz := o.z - p.z
		var far := dx * fx + dz * fz
		if far < -BODY or far > near + BEHIND:
			continue
		# How far to the right of the line, and how fast that grows: they move, we move, and the line turns.
		var side := dz * fx - dx * fz
		var goes := (o.vz - p.vz) * fx - (o.vx - p.vx) * fz + far * turns
		var then := side + goes * long
		# The hind leg of somebody who runs trails behind.
		var leg := side - clampf((o.vz * fx - o.vx * fz) * SlamK.STRIDE, -SlamK.STRIDE_MOST, SlamK.STRIDE_MOST)
		var w := BODY + wide * maxf(far, 0.0)
		if minf(minf(side, then), leg) > w or maxf(maxf(side, then), leg) < -w:
			continue
		var high := eye + rise * far
		if far > 1.0 and (high - wide * far > o.y + o.height + OVER or high + wide * far < o.y - OVER):
			continue
		# Behind them there may be a wall.
		if far > near + 2.0 and on[seat] >= 0 and on[j] >= 0 and not g.sees(on[seat], on[j]):
			continue
		return 1 if side + then > 0.0 else -1
	return 0

## Whether the knife would meet one of ours before it gets to somebody `near` metres off.
static func in_reach(ps: Array[SlamPlayer], seat: int, yaw: float, near: float) -> bool:
	var p := ps[seat]
	for j in SlamK.SEATS:
		var o := ps[j]
		if j == seat or o.team != p.team or o.alive == 0 or o.active == 0 or absf(o.y - p.y) > 1.5:
			continue
		var d := SlamK.len2(o.x - p.x, o.z - p.z)
		if d < minf(2.3, near + 0.2) and (-(o.x - p.x) * sin(yaw) - (o.z - p.z) * cos(yaw)) / maxf(d, 0.01) > 0.6:
			return true
	return false

## Whether one of ours is where something will go off that reaches `reach` metres, or will have got there in `secs` seconds.
static func too_near(squad: BotSquad, ps: Array[SlamPlayer], seat: int, at: Vector3, reach: float, secs: float) -> bool:
	var g := squad.g
	var r := reach + CLEAR
	var mark := g.stand(at)
	for j in SlamK.SEATS:
		var o := ps[j]
		if j == seat or o.team != ps[seat].team or o.alive == 0 or o.active == 0:
			continue
		var feet := Vector3(o.x, o.y, o.z)
		if _hit(g, mark, at, feet, squad.sights.on[j], r):
			return true
		# Where they get to if they go on as they are, for as long as that says anything.
		var soon := feet + Vector3(o.vx, 0.0, o.vz) * minf(secs, 1.0)
		if _hit(g, mark, at, soon, -1, r):
			return true
		# Where the job takes them, if they can have got there by then. Whoever only runs past it on the way is hardly ever caught, and bots that thought of that as well
		# threw half as much.
		var job := squad.orders[j]
		var from := squad.sights.on[j]
		if job != null and from >= 0 and g.toll(from, job.stand) < BotSquad.FULL * secs and _hit(g, mark, at, g.at[job.stand], job.stand, r):
			return true
	return false

## Whether something one of ours has called out will reach somebody at `p`, whose stand is `stand`. Returns that call, or null.
static func called(squad: BotSquad, p: Vector3, stand: int) -> BotSquad.Call:
	for c in squad.calls:
		if c.stand >= 0 and _hit(squad.g, c.stand, c.at, p, stand, c.reach + CLEAR * 0.5):
			return c
	return null

## Somebody around a corner is safe, unless it is right here: nothing comes down just where it was meant to.
static func _hit(g: BotGround, mark: int, at: Vector3, p: Vector3, stand: int, r: float) -> bool:
	var d := Vector2(p.x - at.x, p.z - at.z).length()
	return d < r and absf(p.y - at.y) < r and (d < 3.5 or stand < 0 or g.sees(mark, stand))
