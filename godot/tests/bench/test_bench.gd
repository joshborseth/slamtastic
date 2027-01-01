extends SlamTest
## The benchmark plays the same fight every time, there is something to see in it, and the client can play it back.

func _fight(mode: int, secs: float) -> BenchFight:
	return BenchFight.new(SlamMapData.load_map("foundry"), mode, secs)

func test_same_every_time() -> void:
	var a := _fight(SlamK.M_ZONE, 4.0)
	var b := _fight(SlamK.M_ZONE, 4.0)
	eq(a.news.size(), 240, "one piece of news for each step")
	eq(a.moves.size(), 240, "and one move")
	var same := 0
	for i in a.news.size():
		var x := MatchWire.read_snapshot(a.news[i])
		var y := MatchWire.read_snapshot(b.news[i])
		var all := x.tick == y.tick and x.ack == y.ack
		for k in SlamK.SEATS:
			all = all and x.seen[k].x == y.seen[k].x and x.seen[k].z == y.seen[k].z and x.seen[k].hp == y.seen[k].hp
		if all:
			same += 1
	eq(same, 240, "steps that are the same the second time")

func test_something_happens() -> void:
	var f := _fight(SlamK.M_ZONE, 21.0)
	for want: Array in [[SlamK.E_SHOT, 100, "shots"], [SlamK.E_HIT, 20, "hits"], [SlamK.E_KILL, 3, "falls"], [SlamK.E_BLAST, 2, "blasts"], [SlamK.E_POP, 1, "stuns"]]:
		ok(f.counts.get(want[0], 0) >= want[1], "%s: %d" % [want[2], f.counts.get(want[0], 0)])
	var up := 0
	for n in f.news:
		for p in MatchWire.read_snapshot(n).seen:
			up += p.alive
	ok(up / f.news.size() >= 6, "about %.1f of eight are up" % (up / float(f.news.size())))
	var b := _fight(SlamK.M_FUSE, 7.0)
	eq(b.counts.get(SlamK.E_BOOM, 0), 1, "the bomb goes off")
	for m: BenchFight in [f, b]:
		eq(m.news.filter(func(n: PackedByteArray) -> bool: return MatchWire.read_snapshot(n).own.alive == 0).size(), 0, "steps in which whoever watches is down")

func test_plays_back() -> void:
	var map := SlamMapData.load_map("foundry")
	var f := BenchFight.new(map, SlamK.M_ZONE, 5.0)
	var view := MatchView.new()
	view.map = map
	view.me = BenchFight.ME
	var c := ClientMatch.new(view, map, BenchFight.ME, BenchFight.Replay.new(f.moves), func(_b: PackedByteArray) -> void: pass)
	var next := 0
	for i in 600:
		var t := i / 120.0
		while next < f.news.size() and t >= next * SlamK.DT + (Bench.LINE if next > 0 else 0.0):
			c.hear(f.news[next], t)
			next += 1
		c.frame(t, 1.0 / 120.0)
	ok(c.steps > 280, "%d steps" % c.steps)
	ok(c.fix_most < 0.5, "put right by at most %.2f m" % c.fix_most)
	c.close()
