class_name ClientRobot
extends RefCounted
## At the keys in place of the `Pilot`: one of the bots, who sees the match as this client shows it, a blink in the past and over whatever line there is.
## With `--robot` after the `--` of the command line every match is played by one. Until there are bots, `NetMinds` has somebody who strolls about and shoots.

## How good it is, as in `NetModes.SKILLS`.
static var skill: int = 2

## My player as the last step left it. The client sets it.
var body: SlamPlayer

var _mind: Object
## The match as the bots know it from the server: a host nobody runs, that has what the view has.
var _host: MatchHost
var _view: MatchView
var _happened: Array[SlamEvent] = []

static func wanted() -> bool:
	return OS.get_cmdline_user_args().has("--robot")

func _init(view: MatchView, map: SlamMapData, seat: int) -> void:
	_view = view
	_host = MatchHost.new(map)
	_host.m = view.m
	_host.pr = view.projs
	_mind = NetMinds.make(skill, seat, map)
	view.happened.connect(_hear)

func close() -> void:
	if _view != null and _view.happened.is_connected(_hear):
		_view.happened.disconnect(_hear)
	_view = null
	_host = null
	_mind = null

func _hear(e: SlamEvent) -> void:
	_happened.append(e)

func sample(view: MatchView) -> SlamCmd:
	for i in SlamK.SEATS:
		_host.ps[i] = view.seats[i]
	if body != null:
		_host.ps[view.me] = body
	_host.events = _happened
	_happened = []
	return _mind.call("think", _host)
