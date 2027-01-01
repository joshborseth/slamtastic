extends Node
## A server without a window that holds the table of every game against what happened in it (tally.gd): the same options as `--server`, for whoever plays on it with robots.
##   godot --headless --path godot res://tests/net/tally_server.tscn -- --server --port 21290 --mode hp --best 1 --ready all
## After each game it prints TALLY right, or TALLY wrong and what.

var _service: NetService
var _books := NetTally.new()
var _done: int = 0
var _people: Dictionary[int, String] = {}

func _ready() -> void:
	_service = NetService.new(get_tree())
	_service.begin()

func _physics_process(_dt: float) -> void:
	var s := _service.server
	s.step()
	_books.watch(s)
	for p in s.room.folk():
		if p.there:
			_people[p.id] = p.name
	if s.finished > _done:
		_done = s.finished
		var wrong := _books.wrong(s.last_result, _people)
		print("TALLY %s%s" % ["right" if wrong.is_empty() else "wrong: " + "; ".join(wrong), NetTally.line(s.last_result)])
		_people.clear()
