class_name SlamFoundryBrawl
extends SlamFoundryPlay
## A match in which everybody fights all the time: both sides run at the same places, shoot whom they see, throw what they have, and come back. The same seed plays the same match.

var _dice := RandomNumberGenerator.new()

func _init(mode: int, seed_: int) -> void:
	_dice.seed = seed_
	super(mode, 100000, 600.0, [K.RIPSAW, K.HORNET, K.VERDICT, K.RIPSAW] as Array[int])
	m.seed = seed_
	# Half a second of looking around is enough here.
	m.phase_t = 0.5

func play(steps: int) -> void:
	for n in steps:
		plan()
		step()

## Where everybody goes next, some of them somewhere else than to where the fight is.
func plan() -> void:
	if m.phase == 0 and m.phase_t > 0.5:
		m.phase_t = 0.5
	if m.phase == 2 and m.phase_t > 1.0:
		m.phase_t = 1.0
	if m.tick % 90 != 1:
		return
	var at := at_spot(S_HILL, m.zone if m.mode == K.M_ZONE else m.tick / 900 % 5)
	if m.mode == K.M_CTRL:
		at = at_spot(K.S_CONTROL, 0 if m.cap_a < 1.0 else 1)
	elif m.mode == K.M_FUSE:
		at = at_spot(K.S_SITE, m.round % 2)
	for i in K.SEATS:
		goal[i] = at if _dice.randf() < 0.7 else at_spot(K.S_HILL, _dice.randi() % 5)
		# Now and then somebody has enough of shooting: then the others get through.
		shoots[i] = _dice.randf() < 0.8
		throws[i] = _dice.randf() < 0.3
		uses[i] = true
		if _dice.randf() < 0.2:
			ps[i].nades = 1
			ps[i].tacs = 1

const S_HILL := K.S_HILL
