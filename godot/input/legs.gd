class_name PilotLegs
extends RefCounted
## What the legs are told: from presses of crouch, jump and sprint to the keys the rules know. client/input/legs.ts, line for line.
## There is one slide cancel, for everybody: crouch on the run to slide, crouch again to stand up, jump right after. The rules see to it that the jump keeps the feet
## on the floor. A jump while still in the slide carries its speed into the air.

## One button: pressed since the last step, and down now.
class Press:
	var hit: bool
	var hold: bool
	func _init(h: bool, d: bool) -> void:
		hit = h
		hold = d

## Steps: how long a press waits for the slide once one is on the floor, how long a run takes to be fast enough for a slide, and how close crouch and jump come when a hand means both.
const WAIT: int = 18
const SOON: int = 12
const BOTH: int = 4

## How this player's legs are told: see PilotWays. `pad`: one press is a run until one stops, aims or shoots, and another press does not end it.
var stand_first: bool = true
var crouch_hold: bool = false
var sprint_way: int = PilotWays.HELD
var pad: bool = false

## Sits, and for how long already.
var _low := false
var _sat := 0
## Steps in which a press still wants to become a slide, and whether that one is to end as soon as it can.
var _want := 0
var _brief := false
## This slide is to end, and whether there was one in the last step.
var _up := false
var _slid := false
var _flew := false
## Whether this press of jump has done its work, and whether one waits for the slide to be over: crouch, crouch, jump as quick as a hand goes is a cancel, not a leap.
var _eaten := false
var _after := false
var _running := false
## For how many steps one has been running, and whether that is only now getting fast enough for a slide.
var _ran := 0
var _soon := false

## Down, or in a menu: everything begins anew.
func still() -> void:
	_low = false; _brief = false; _up = false; _slid = false; _flew = false; _eaten = false; _after = false; _running = false
	_want = 0; _ran = 0; _sat = 0

## One step. `push` is that they go forward, `busy` that they aim or shoot; then what the body does: in a slide, on the floor, how fast. Returns the keys for the legs.
func step(crouch: Press, jump: Press, sprint: Press, push: bool, busy: bool, sliding: bool, grounded: bool, speed: float) -> int:
	_soon = push and not busy and not _low and _ran < SOON and grounded and speed <= SlamK.RUN and (_running or sprint_way == PilotWays.ALWAYS or sprint.hold or sprint.hit)
	_sit(crouch, jump, sprint, sliding, grounded, speed)
	var k := SlamK.JUMP if (jump.hit or jump.hold) and not _eaten else 0
	if sliding and _up and (jump.hit or _after):
		_after = _after or jump.hit
		k &= ~SlamK.JUMP
	elif _after:
		_after = false
		if not sliding:
			k |= SlamK.JUMP
	if _low or (_want > 0 and not _soon) or (sliding and not _up) or (crouch.hold and not grounded and not _up):
		k |= SlamK.CROUCH
	_run(sprint, push, busy)
	_ran = _ran + 1 if _running and push and not busy and not _low else 0
	_sat = _sat + 1 if _low else 0
	if _running and push and not (k & SlamK.CROUCH != 0 and not sliding):
		k |= SlamK.SPRINT
	return k

func _sit(crouch: Press, jump: Press, sprint: Press, sliding: bool, grounded: bool, speed: float) -> void:
	var over := _slid and not sliding and not _up
	if sliding and not _slid:
		_up = _brief
		_brief = false
	if not sliding:
		_up = false
	# Down on the floor with crouch held: into a slide where the speed is there, else into a crouch.
	if _flew and grounded and crouch.hold and not crouch.hit and not sliding:
		if speed > SlamK.RUN:
			_want = WAIT
		else:
			_low = true
	_flew = not grounded
	_slid = sliding
	if crouch.hit:
		if sliding:
			_up = true
		elif _low and not crouch_hold:
			_low = false
		elif _want > 0:
			_want = WAIT
			_brief = true
		elif not grounded or speed > SlamK.RUN or _soon:
			_want = WAIT
		else:
			_low = true
	if sliding:
		_want = 0
	# Who has slowed down meanwhile only wants to sit. Whoever holds the button all the way through a slide stays down after it.
	elif over and crouch.hold:
		_low = true
	# A press in the air waits for the floor, however far down that is.
	elif _want > 0 and (grounded or crouch_hold):
		_want -= 1
		if _want == 0 or (grounded and speed <= SlamK.RUN and not _soon):
			_low = grounded and (crouch.hold or not crouch_hold)
			_want = 0
			_brief = false
	if sprint.hit or (crouch_hold and not crouch.hold):
		_low = false

	if not jump.hold and not jump.hit:
		_eaten = false
	if jump.hit:
		if _low and stand_first and grounded and _sat >= BOTH:
			_eaten = true
		_low = false

func _run(sprint: Press, push: bool, busy: bool) -> void:
	if sprint_way == PilotWays.HELD:
		_running = sprint.hold
	elif sprint_way == PilotWays.ALWAYS:
		_running = true
	else:
		if sprint.hit:
			_running = pad or not _running
		if not push or (pad and busy):
			_running = false
