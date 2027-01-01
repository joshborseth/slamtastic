class_name NetMinds
extends RefCounted
## Who thinks for the bots: `BotMind` if it is there, and until then somebody who walks about, turns and sometimes shoots.

const REAL: String = "res://bots/bot_mind.gd"

## Something with `think(host: MatchHost) -> SlamCmd` for this seat. `skill` is a place in `NetModes.SKILLS`.
static func make(skill: int, seat: int, map: SlamMapData) -> Object:
	if ResourceLoader.exists(REAL):
		return load(REAL).make(skill, seat, map)
	return Stroller.new(seat)

class Stroller:
	extends RefCounted
	var _yaw: float
	var _turn: float = 0.0
	var _left: int = 0
	var _dice := RandomNumberGenerator.new()

	func _init(seat: int) -> void:
		_dice.seed = seat * 7919 + 17
		_yaw = _dice.randf_range(-PI, PI)

	func think(_host: MatchHost) -> SlamCmd:
		_left -= 1
		if _left < 0:
			_left = _dice.randi_range(20, 90)
			_turn = _dice.randf_range(-0.04, 0.04)
		_yaw = wrapf(_yaw + _turn, -PI, PI)
		var c := SlamCmd.new()
		c.my = 1.0
		c.yaw = _yaw
		if _left % 40 < 6:
			c.keys |= SlamK.FIRE
		if _left == 10:
			c.keys |= SlamK.JUMP
		return c
