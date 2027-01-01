extends SlamTest
## The bomb, with one bot and somebody on the other side who only stands at home: so it is quick, and always the same.

const K := preload("res://sim/k.gd")

func _host(bot_side: int) -> MatchHost:
	var h := MatchHost.new(SlamMapData.load_map("foundry"))
	h.sit(0, bot_side, MatchLoad.of(K.RIPSAW), false)
	h.sit(4, 1 - bot_side, MatchLoad.of(K.RIPSAW), false)
	# An even seed: side 0 attacks first.
	h.start(K.M_FUSE, 6, 90.0, 8, false)
	return h

## Plays until one of these happens, or for so many seconds. Returns what did, and how many seconds it took.
func _until(h: MatchHost, bot: BotMind, kinds: Array[int], secs: float) -> Array:
	for t in int(secs * 60):
		h.input(0, [bot.think(h)])
		h.tick()
		# Nobody is at the keys there, and the round should not end because the bot found them.
		h.ps[4].safe_t = 1.0
		for e in h.events:
			if kinds.has(e.kind):
				return [e.kind, t / 60.0]
	return [-1, secs]

func test_plants_and_lets_it_go_off() -> void:
	var h := _host(0)
	var bot := BotMind.make(2, 0, h.map)
	var got := _until(h, bot, [K.E_PLANT, K.E_SCORE], 90.0)
	eq(got[0], K.E_PLANT, "planted")
	print("      planted after %.0f s" % got[1])
	got = _until(h, bot, [K.E_BOOM, K.E_SCORE], 50.0)
	eq(got[0], K.E_BOOM, "and it went off")
	eq([h.m.score_a, h.ps[0].alive], [1, 1], "a round for the attackers, and the bot had got away from it")

func test_defuses() -> void:
	var h := _host(1)
	var bot := BotMind.make(2, 0, h.map)
	while h.m.phase == 0:
		h.input(0, [bot.think(h)])
		h.tick()
	# Somebody has planted at the first site.
	var q := h.map.spots[SlamModes.find(h.map.spots, K.S_SITE, 0)]
	h.m.thing = 3
	h.m.thing_by = 99
	h.m.site = 0
	h.m.thing_x = q.x
	h.m.thing_y = q.y + 0.12
	h.m.thing_z = q.z
	h.m.thing_t = K.BOMB
	var got := _until(h, bot, [K.E_DEFUSE, K.E_BOOM], 50.0)
	eq(got[0], K.E_DEFUSE, "defused")
	print("      defused after %.0f s" % got[1])
