class_name DemoView
extends RefCounted
## A match that nobody plays, for looking at one part of the game alone: eight people standing around the middle of a map, seat 0 is me.
## Move them about in your own demo scene as you need.

static func make(mode: int = SlamK.M_ZONE) -> MatchView:
	var v := MatchView.new()
	v.me = 0
	v.eyes = 0
	v.m.mode = mode
	v.m.phase = 1
	v.m.limit = 250
	v.m.clock = 300.0
	v.m.zone_team = 3
	v.m.thing_by = 99
	v.m.worker = 99
	for i in SlamK.SEATS:
		var p := v.seats[i]
		p.active = 1
		p.alive = 1
		p.hp = 100.0
		p.team = i % 2
		p.height = 1.8
		p.ground = 1
		p.x = -6.0 + 4.0 * float(i / 2)
		p.z = -4.0 if i % 2 == 0 else 4.0
		p.yaw = PI if i % 2 == 0 else 0.0
		p.main = [SlamK.RIPSAW, SlamK.HORNET, SlamK.RIPSAW, SlamK.VERDICT][i / 2]
		p.second = SlamK.SIDEKICK
		p.ammo_a = SlamGuns.gun(p.main).mag
		p.ammo_b = SlamGuns.gun(p.second).mag
		p.lethal = SlamK.FRAG
		p.nades = 1
		p.nades_of = 1
		p.tac = SlamK.STUN
		p.tacs = 1
		p.tacs_of = 1
		v.names[i] = ["Josh", "Mara", "Dex", "Okoye", "Lena", "Rook", "Sable", "Finch"][i]
	return v
