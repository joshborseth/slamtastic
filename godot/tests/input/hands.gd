class_name HandsTest
extends SlamTest
## Made-up hands for the tests of the pilot: a player on an empty floor, and events as a mouse, a keyboard and a controller send them. test/input.test.ts of the original.

var pilot: Pilot
var view: MatchView
var body: SlamPlayer

## A pilot in play, without the help of the controller's always-on run.
func begin() -> void:
	Pilot.on_pad = false
	view = DemoView.make(SlamK.M_TEAM)
	body = view.mine()
	pilot = Pilot.new()
	stage().add_child(pilot)
	pilot.set_process(false)
	pilot.ways = PilotWays.new()
	pilot.ways.pad_sprint = PilotWays.PRESSED
	pilot.rewire()
	pilot.playing = true
	keys()

## The node that runs the tests: the tree above it is still being built.
func stage() -> Node:
	var root := (Engine.get_main_loop() as SceneTree).root
	return root.get_child(root.get_child_count() - 1)

func end() -> void:
	pilot.free()
	Pilot.on_pad = false

func keys() -> int:
	return pilot.sample(view).keys

func key(code: String, down: bool) -> void:
	var e := Pilot.event_of(code)
	e.pressed = down
	pilot._input(e)

## Down, one step, and up again.
func tap(code: String) -> int:
	key(code, true)
	var k := keys()
	key(code, false)
	return k

func move(x: float, y: float) -> void:
	var e := InputEventMouseMotion.new()
	e.screen_relative = Vector2(x, y)
	# A stretched window makes another number of it, which nobody should use.
	e.relative = Vector2(x, y) * 0.5
	pilot._input(e)

func axis(a: JoyAxis, v: float) -> void:
	var e := InputEventJoypadMotion.new()
	e.axis = a
	e.axis_value = v
	pilot._input(e)

func button(b: JoyButton, down: bool) -> void:
	var e := InputEventJoypadButton.new()
	e.button_index = b
	e.pressed = down
	pilot._input(e)

## The left stick, a frame and a step.
func push(x: float, y: float) -> int:
	axis(JOY_AXIS_LEFT_X, x)
	axis(JOY_AXIS_LEFT_Y, y)
	pilot.poll(1.0 / 60.0)
	return keys()
