class_name SlamMove
extends SlamK
## How a body moves: run, slide, break the slide off, jump and climb. core/move.blood.
##
## The loops over what is near ask for heights first, straight from the flat arrays of the world: most of it is the floor one stands on, or a ceiling.
## `SlamWorld.lid` is the original's `over` and `top_at` in one. What they come to is the same, in the same order.

const GRAVITY: float = 19.0
const TALL: float = 1.8
const LOW: float = 1.12
const STEP: float = 0.5
## A ceiling this little into the head stops nobody. Landing on an edge can lift a body by a finger's width.
const BRUSHED: float = 0.03
## Metres a second: at a walk, and what a run adds to that.
const WALK: float = 4.8
const FASTER: float = 1.7
## How much of its speed a finished clean cancel takes along, and how little the feet brake while one still glides.
const GLIDE: float = 7.9
const GLIDE_GRIP: float = 3.0
## How fast the gun comes back into line after a slide or a jump, and how much of it the first jump throws off.
const SETTLE: float = 4.0
## How much slower somebody goes down and up again who has just done so twice.
const BOBS: float = 0.85
const HOPPED: float = 0.65
## A slide asked for this much too soon still counts. The one after it waits that much longer, so the beat stays what it is and only the hand need not be exact.
const SOON: float = 0.15
## The most speed one takes along into the air out of a slide, and the most a slide goes at all, downhill too.
const LEAP: float = 7.6
const SLIDE_MOST: float = 13.0
## Water up to here is only wet, and from here on it is too deep to stand in.
const WADE: float = 0.35
const DEEP: float = 1.5

## Holds the speed over the ground to `most`.
static func rein(p: SlamPlayer, most: float) -> void:
	var now := len2(p.vx, p.vz)
	if now > most:
		p.vx = p.vx / now * most
		p.vz = p.vz / now * most

## Takes away the speed that goes against a face. Whoever is climbing keeps theirs.
static func slip(p: SlamPlayer, nx: float, nz: float) -> void:
	var into := p.vx * nx + p.vz * nz
	if into < 0.0 and p.mantle_t <= 0.0:
		p.vx -= into * nx
		p.vz -= into * nz

## Walks to (nx, nz) if nothing is in the way, up steps, ramps and slopes too. Turned and round walls and ground
## that is too steep push the body aside. Returns whether it was blocked.
static func walk(p: SlamPlayer, w: SlamWorld, nx: float, nz: float) -> bool:
	var reach := STEP if p.ground == 1 else 0.16
	var x := nx
	var z := nz
	for n in 3:
		var pushed := false
		for i in w.near_turned(x, z):
			var b := w.solid(i)
			if p.y + p.height <= b.y0 + BRUSHED or b.y1 - p.y <= reach or not SlamWorld.over(b, x, z):
				continue
			var side := SlamWorld.side_of(b, x, z)
			x += side.y * (0.001 - side.x)
			z += side.z * (0.001 - side.x)
			slip(p, side.y, side.z)
			pushed = true
		var rise := w.land_at(x, z) - p.y
		if rise > 0.004:
			var g := w.lean_at(x, z)
			var l := len2(g.x, g.y)
			if l > SlamWorld.STEEP:
				x -= g.x / l * (rise / l + 0.0005)
				z -= g.y / l * (rise / l + 0.0005)
				slip(p, 0.0 - g.x / l, 0.0 - g.y / l)
				pushed = true
		if not pushed:
			break
	var lift := hi(p.y, w.land_at(x, z))
	if lift - p.y > hi(reach, 0.36):
		return true
	if lift - p.y > 0.08:
		var g := w.lean_at(x, z)
		if len2(g.x, g.y) > SlamWorld.STEEP:
			return true
	var y0s := w._y0
	var y1s := w._y1
	var feet := p.y
	var head := p.y + p.height - BRUSHED
	for i in w.near(x, z):
		if feet >= y1s[i] - 0.002 or head <= y0s[i]:
			continue
		var top := w.lid(i, x, z)
		if feet >= top - 0.002:
			continue
		if top - feet > reach:
			var b := w.solid(i)
			# Stop right at the face instead of somewhere in front of it.
			if b.kind < 5:
				var ox := p.x
				var oz := p.z
				if x > p.x and p.x + SlamWorld.WIDE <= b.x0:
					p.x = b.x0 - SlamWorld.WIDE - 0.001
				if x < p.x and p.x - SlamWorld.WIDE >= b.x1:
					p.x = b.x1 + SlamWorld.WIDE + 0.001
				if z > p.z and p.z + SlamWorld.WIDE <= b.z0:
					p.z = b.z0 - SlamWorld.WIDE - 0.001
				if z < p.z and p.z - SlamWorld.WIDE >= b.z1:
					p.z = b.z1 + SlamWorld.WIDE + 0.001
				# Another one may stand a little nearer.
				if (p.x != ox or p.z != oz) and not SlamWorld.fits(w, p.x, p.y + 0.002, p.z, p.height - BRUSHED):
					p.x = ox
					p.z = oz
				return not shoulder(p, w, b, x, z)
			return true
		lift = hi(lift, top)
	if lift > p.y and not SlamWorld.fits(w, x, lift, z, p.height):
		return true
	p.x = x
	p.z = z
	p.y = lift
	return false

## Slips past a corner that only just catches the body. Returns whether it did.
static func shoulder(p: SlamPlayer, w: SlamWorld, b: SlamBrush, x: float, z: float) -> bool:
	var side := absf(x - p.x) > absf(z - p.z)
	var more := (b.z1 - p.z if side else b.x1 - p.x) + SlamWorld.WIDE + 0.002
	var less := (p.z - b.z0 if side else p.x - b.x0) + SlamWorld.WIDE + 0.002
	var short := lo(more, less)
	if short > 0.16:
		return false
	var to := short if more < less else 0.0 - short
	if not SlamWorld.fits(w, x if side else x + to, p.y + 0.02, z + to if side else z, p.height):
		return false
	var go := cap(to, -0.05, 0.05)
	var sx := p.x if side else p.x + go
	var sz := p.z + go if side else p.z
	if not SlamWorld.fits(w, sx, p.y + 0.02, sz, p.height):
		return false
	p.x = sx
	p.z = sz
	return true

## Whether there is something to jump off within `far` metres below the feet. The bottom of a lake is nothing of the kind.
static func floor_near(p: SlamPlayer, w: SlamWorld, far: float) -> bool:
	var low := hi(p.y - far, w.water - WADE)
	var land := w.land_at(p.x, p.z)
	if land <= p.y + 0.02 and land >= low:
		return true
	for i in w.near(p.x, p.z):
		var b := w.solid(i)
		if not SlamWorld.over(b, p.x, p.z):
			continue
		var to := SlamWorld.top_at(b, p.x, p.z)
		if to <= p.y + 0.02 and to >= low:
			return true
	return false

## The top of a ledge in front that the body can pull itself onto, or -1000.
static func ledge(p: SlamPlayer, w: SlamWorld, dx: float, dz: float) -> float:
	var x := p.x + dx * 0.45
	var z := p.z + dz * 0.45
	var best := -1000.0
	for i in w.near(x, z):
		var b := w.solid(i)
		if b.kind > 0 and b.kind < 5 or b.flags & CLIP != 0 or not SlamWorld.over(b, x, z):
			continue
		if b.y1 > p.y + 0.3 and b.y1 < p.y + 1.55 and b.y1 > best:
			best = b.y1
	var land := w.land_at(x, z)
	if land > p.y + 0.45 and land < p.y + 1.55 and land > best:
		var g := w.lean_at(x, z)
		if len2(g.x, g.y) < SlamWorld.STEEP:
			best = land
	if best > -999.0 and not SlamWorld.fits(w, x, best + 0.02, z, LOW):
		return -1000.0
	return best

## How what is underfoot rises toward +x and +z.
static func slope(p: SlamPlayer, w: SlamWorld) -> Vector2:
	if p.ground == 0:
		return Vector2.ZERO
	for i in w.near_ramps(p.x, p.z):
		var b := w.solid(i)
		if p.x < b.x0 or p.x > b.x1 or p.z < b.z0 or p.z > b.z1:
			continue
		if absf(SlamWorld.top_at(b, p.x, p.z) - p.y) > 0.06:
			continue
		var rise := b.y1 - b.y0
		match b.kind:
			1: return Vector2(rise / (b.x1 - b.x0), 0.0)
			2: return Vector2(0.0 - rise / (b.x1 - b.x0), 0.0)
			3: return Vector2(0.0, rise / (b.z1 - b.z0))
		return Vector2(0.0, 0.0 - rise / (b.z1 - b.z0))
	if absf(w.land_at(p.x, p.z) - p.y) < 0.06:
		return w.lean_at(p.x, p.z)
	return Vector2.ZERO

## Plays one step of movement.
static func move_body(p: SlamPlayer, c: SlamCmd, w: SlamWorld, id: int, log: SlamLog) -> void:
	var g := p.gun()
	var press := c.keys & (c.keys ^ p.held)
	var sin_yaw := sin(p.yaw)
	var cos_yaw := cos(p.yaw)
	var mx := cap(c.mx, -1.0, 1.0)
	var my := cap(c.my, -1.0, 1.0)
	var m := len2(mx, my)
	var over_one := m if m > 1.0 else 1.0
	var wx := (0.0 - sin_yaw * my + cos_yaw * mx) / over_one
	var wz := (0.0 - cos_yaw * my - sin_yaw * mx) / over_one
	var was := p.ground
	var speed := len2(p.vx, p.vz)
	var low := c.keys & CROUCH != 0

	p.slide_cd = down(p.slide_cd)
	p.coyote = down(p.coyote)
	p.mantle_t = down(p.mantle_t)
	p.hop_t = down(p.hop_t)
	p.stun_t = down(p.stun_t)
	p.snap_t = down(p.snap_t)
	if p.ground == 1 and p.slide_t <= 0.0:
		p.loose = hi(p.loose - DT * SETTLE, 0.0)
	# A jump asked for just above the floor happens on the floor.
	if p.hop_t > 0.0 and p.ground == 1:
		press = press | JUMP
		p.hop_t = 0.0
	p.jump_t = 0.5 if press & JUMP != 0 else down(p.jump_t)
	# Whoever is back on the floor in this step after a jump or a fall.
	var landed := p.ground == 1 and p.coyote <= 0.0
	if p.ground == 1:
		p.coyote = 0.1
		p.tired = hi(p.tired - DT * 1.1, 0.0)
	# How much of a stun is still on the legs. It wears off over its last half second.
	var dazed := lo(p.stun_t * 2.0, 1.0)

	# The trigger of an empty gun stops nobody.
	var shoots := ADS | FIRE if p.ammo() > 0 else ADS
	var running := c.keys & SPRINT != 0 and my > 0.4 and not low and (c.keys | p.want) & shoots == 0 and p.rest_t <= 0.0 and p.slide_t <= 0.0 and p.stun_t <= 0.0
	p.sprint = lo(p.sprint + DT / 0.12, 1.0) if running else hi(p.sprint - DT / g.out, 0.0)

	# A jump right after a slide was broken off finishes the cancel and leaves the feet where they are. After a clean one the speed of the slide goes on.
	if p.snap_t > 0.0 and press & JUMP != 0 and p.ground == 1 and p.slide_t <= 0.0:
		press = press ^ JUMP
		p.snap_t = 0.0
		if p.slid == 3:
			p.slid = 2
			# The push off the floor gives back what standing up took, to whoever is still on the move.
			if speed > RUN * 0.8 * g.move_by:
				var to := hi(speed, GLIDE * g.move_by)
				p.vx = p.vx / speed * to
				p.vz = p.vz / speed * to
			say(log, at(E_CANCEL, id, 0, 2, p.x, p.y, p.z))
	# Whoever leaves out the jump, or is too late with it, only stands up.
	if p.slid == 3 and p.snap_t <= 0.0:
		p.slid = 0
	if p.slid == 2 and (not running or len2(p.vx, p.vz) <= (WALK + FASTER) * g.move_by):
		p.slid = 0

	# Slide: with a press of crouch in a run, or on landing with it held.
	# Too soon after the last one it only keeps the speed there is, and one waits all over again: the rhythm counts, not how often one presses.
	if (press & CROUCH != 0 or low and landed) and p.ground == 1 and p.slide_t <= 0.0 and speed > RUN and p.wet < 0.6 and p.stun_t <= 0.0:
		p.slid = 0 if p.slide_cd > SOON else 1
		var to := hi(speed * 1.1, SLIDE_SPEED * lo(g.move_by, 1.0)) if p.slid == 1 else speed * 0.94
		p.loose = 1.0
		p.slide_t = SLIDE
		p.snap_t = 0.0
		p.slide_cd = NEXT_SLIDE + (p.slide_cd if p.slid == 1 else 0.0)
		p.vx = p.vx / speed * to
		p.vz = p.vz / speed * to
		say(log, at(E_SLIDE, id, 0, 0, p.x, p.y, p.z))
	var lean := slope(p, w)
	var sx := lean.x
	var sz := lean.y
	# Whoever jumps out of a slide takes its speed along.
	var leap := p.slide_t > 0.0 and press & JUMP != 0
	if p.slide_t > 0.0:
		p.slide_t = down(p.slide_t)
		# Downhill it goes on for as long as the hill does.
		if p.vx * sx + p.vz * sz < speed * -0.12:
			p.slide_t = hi(p.slide_t, 0.2)
		if speed < 4.0 or p.wet > 0.6:
			p.slide_t = 0.0
		# Up again before the slide has run out: the gun is ready at once. Early enough, and a jump right after keeps the speed of the slide.
		elif not low and not leap and SLIDE - p.slide_t >= COMMIT:
			var clean := p.slid == 1 and SLIDE - p.slide_t <= CLEAN + DT
			p.slide_t = 0.0
			p.sprint = 0.0
			p.snap_t = FINISH
			rein(p, (WALK + FASTER) * g.move_by)
			say(log, at(E_CANCEL, id, 0, 1 if clean else 0, p.x, p.y, p.z))
			p.slid = 3 if clean else 0

	# The first time down is as quick as it gets. Whoever bobs up and down in a fight gets slower each time, until they leave it for two seconds. A slide does not count.
	p.knees = hi(p.knees - DT * 0.4, 0.0)
	if low and p.held & CROUCH == 0 and p.slide_t <= 0.0 and p.ground == 1:
		p.knees = lo(p.knees + 0.5, 1.0)
	var stiff := 1.0 - (0.0 if p.slide_t > 0.0 else BOBS * hi(p.knees - 0.5, 0.0) * 2.0)
	var want := LOW if low or p.slide_t > 0.0 else TALL
	if want < p.height:
		p.height = hi(p.height - DT * 7.0 * stiff, want)
	elif want > p.height and p.mantle_t <= 0.0:
		var next := lo(p.height + DT * 6.0 * stiff, want)
		if SlamWorld.fits(w, p.x, p.y, p.z, next):
			p.height = next

	var quick := g.move_by * (1.0 - 0.2 * p.tired) * (1.0 - 0.45 * dazed)
	var base := 2.6 if p.height < 1.4 else WALK + p.sprint * FASTER
	var wading := 1.0 - 0.45 * cap((p.wet - WADE) / 0.9, 0.0, 1.0)
	# Backing off is slower than coming on.
	var top := base * quick * (1.0 - p.ads * (1.0 - g.aim_by)) * wading * (1.0 + 0.14 * lo(my, 0.0))

	if p.ground == 1:
		if p.slide_t > 0.0:
			var k := 1.0 - 0.85 * DT
			var pull := GRAVITY * 0.9 * DT / (1.0 + sx * sx + sz * sz)
			p.vx = p.vx * k + wx * 3.0 * DT - sx * pull
			p.vz = p.vz * k + wz * 3.0 * DT - sz * pull
			rein(p, SLIDE_MOST)
		elif not leap:
			var grip := lo(((GLIDE_GRIP if p.slid >= 2 and speed > top else 13.0) if m > 0.05 else 15.0) * DT, 1.0)
			var hill := 1.0 - cap((wx * sx + wz * sz) * 0.24, -0.08, 0.3)
			p.vx += (wx * top * hill - p.vx) * grip
			p.vz += (wz * top * hill - p.vz) * grip
	else:
		# In the air one can lean a little, but not turn around.
		var most := hi(speed, top)
		p.vx += wx * 10.0 * DT
		p.vz += wz * 10.0 * DT
		rein(p, most)
		if p.wet > 1.0:
			p.vx -= p.vx * 2.5 * DT
			p.vz -= p.vz * 2.5 * DT

	if press & JUMP != 0:
		if p.ground == 1 or p.coyote > 0.0:
			# Every jump right after another is lower.
			p.vy = 5.0 if p.wet > 1.0 else 6.5 * (1.0 - 0.3 * p.tired)
			p.loose = lo(p.loose + HOPPED + (1.0 - HOPPED) * p.tired, 1.0)
			p.tired = lo(p.tired + 0.5, 1.0)
			if leap:
				rein(p, LEAP * g.move_by)
			p.ground = 0
			p.coyote = 0.0
			p.slide_t = 0.0
			say(log, at(E_JUMP, id, 0, 0, p.x, p.y, p.z))
		elif p.vy < -1.0 and floor_near(p, w, 0.0 - p.vy * 0.14):
			p.hop_t = 0.2

	# Pull up onto a ledge: only for whoever asked for it with a jump, and has the hands free.
	if p.ground == 0 and (p.jump_t > 0.0 or c.keys & JUMP != 0) and c.keys & ADS == 0 and my > 0.3 and p.vy < 4.5 and p.mantle_t <= 0.0 and m > 0.2:
		var l := len2(wx, wz)
		var edge := ledge(p, w, wx / l, wz / l)
		if edge > -999.0:
			p.vy = hi(p.vy, sqrt(2.0 * GRAVITY * (edge - p.y + 0.12)))
			p.mantle_t = 0.4

	p.vy = hi(p.vy - GRAVITY * DT, -32.0)
	# Deep water holds a falling body up, though not for good.
	if p.wet > 1.0 and p.vy < -2.0:
		p.vy = lo(p.vy + 60.0 * DT, -2.0)

	var px := p.x
	var py := p.y
	var pz := p.z
	var stopped := walk(p, w, p.x + p.vx * DT, p.z)
	if stopped and p.mantle_t <= 0.0:
		p.vx = 0.0
	if walk(p, w, p.x, p.z + p.vz * DT):
		stopped = true
		if p.mantle_t <= 0.0:
			p.vz = 0.0
	# Where there is only room to crouch up there, the head goes down on the way.
	if stopped and p.mantle_t > 0.0 and p.height > LOW and SlamWorld.fits(w, p.x + p.vx * DT, p.y, p.z + p.vz * DT, LOW):
		p.height = hi(p.height - DT * 7.0, LOW)

	var fall := p.vy
	var ny := p.y + p.vy * DT
	p.ground = 0
	if p.vy <= 0.0:
		var snap := 0.32 if was == 1 else 0.0
		# Blood's `floor`.
		var bed := -1000.0
		var y0s := w._y0
		var y1s := w._y1
		var most := p.y + 0.02
		var least_ := ny - snap
		for i in w.near(p.x, p.z):
			if y1s[i] < least_ or y0s[i] > most or y1s[i] <= bed:
				continue
			var to := w.lid(i, p.x, p.z)
			if to <= most and to >= least_ and to > bed:
				bed = to
		var land := w.land_at(p.x, p.z)
		var tilt := w.lean_at(p.x, p.z)
		var gx := tilt.x
		var gz := tilt.y
		var steep := len2(gx, gz) > SlamWorld.STEEP
		if land > bed and land >= ny - (0.0 if steep else snap):
			if not steep or p.jam_t > 0.15:
				bed = land
			else:
				# Too steep to stand: down along it.
				var l := sqrt(1.0 + gx * gx + gz * gz)
				var into := (p.vy - p.vx * gx - p.vz * gz) / l
				if into < 0.0:
					p.vx += into * gx / l
					p.vy -= into / l
					p.vz += into * gz / l
				ny = land
		if bed > -999.0:
			p.y = bed
			p.vy = 0.0
			p.ground = 1
			if was == 0 and fall < -3.0:
				say(log, at(E_LAND, id, 0, whole(0.0 - fall * 10.0), p.x, p.y, p.z))
		else:
			p.y = hi(ny, w.bottom - 1.0)
		p.jam_t = p.jam_t + DT if steep and absf(p.x - px) + absf(p.y - py) + absf(p.z - pz) < 0.0015 else 0.0
	else:
		var head := ny + p.height
		var y0s := w._y0
		var least_ := p.y + p.height - BRUSHED - 0.01
		for i in w.near(p.x, p.z):
			if y0s[i] >= least_ and y0s[i] < head and w.lid(i, p.x, p.z) > SlamWorld.PIT:
				head = y0s[i]
				p.vy = 0.0
		p.y = hi(p.y, head - p.height)
	soak(p, w)

## Says how deep the feet are in water, and for how long that was too deep.
static func soak(p: SlamPlayer, w: SlamWorld) -> void:
	p.wet = hi(w.water - p.y, 0.0)
	p.deep_t = p.deep_t + DT if p.wet > DEEP else 0.0
