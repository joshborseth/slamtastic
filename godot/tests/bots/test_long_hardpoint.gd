extends BotTest

func test_hardpoint() -> void:
	if not long():
		return
	var b := play(K.M_ZONE, 250, 600.0, 11)
	over(b)
	lively(b)
	ok(b.host.m.score_a + b.host.m.score_b > 200, "time on the hill")
	ok(b.count(K.E_ZONE) >= 4, "on every hill")
	ok(b.did.get("climb", 0) > 0, "up a ledge")
	ok(b.did.get("pistol", 0) > 0, "with the pistol")
