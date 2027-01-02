extends BotTest

func test_control() -> void:
	if not long():
		return
	var b := play(K.M_CTRL, 3, 90.0, 23)
	over(b)
	lively(b)
	ok(b.count(K.E_CAP) >= 3, "%d parts taken" % b.count(K.E_CAP))
