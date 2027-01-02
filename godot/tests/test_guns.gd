extends SlamTest
## The guns as core/guns.blood issues them, and the dice both sides have to agree on.

func test_bodies_to_kill() -> void:
	var rip := SlamGuns.gun(SlamK.RIPSAW)
	eq(ceili(100.0 / SlamGuns.damage_at(rip, 5.0)), 6, "Ripsaw up close")
	eq(ceili(100.0 / SlamGuns.damage_at(rip, 60.0)), 7, "Ripsaw far out")
	eq(ceili(100.0 / (SlamGuns.damage_at(rip, 5.0) * rip.head)), 4, "Ripsaw to the head")
	eq(ceili(100.0 / SlamGuns.damage_at(SlamGuns.gun(SlamK.VERDICT), 50.0)), 1, "Verdict")

func test_dice_are_the_originals() -> void:
	# scramble() as the compiled rules do it: whole numbers of 32 bits that wrap.
	eq(SlamK.scramble(1), 824515495, "scramble 1")
	eq(SlamK.scramble(123456789), 1952335732, "scramble 123456789")
	ok(absf(SlamK.dice(7)) <= 1.0, "dice in range")
