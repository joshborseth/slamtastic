class_name NetRoom
extends RefCounted
## Who is in a lobby, on which side and with what, what they are going to play, and how the series stands. Knows nothing of lines or matches.
## shared/modes.ts and server/lobby.ts.
##
## Teams are always those of the match that is on. Between two games of a series the sides change places: everybody's `team` and `seat`, `wins` and
## `team_names` turn round together, so a side keeps its people, its wins and its name. Back in the lobby everything stands as it did at first.

const SIDE: int = 4
const NAME: int = 16
const BOT_NAMES: PackedStringArray = ["Marrow", "Teller", "Bishop", "Okafor", "Lind", "Vasquez", "Pike", "Sable", "Rook", "Tamsin", "Halloran", "Quill", "Brandt", "Castellan", "Dace", "Ferro", "Greer", "Ibarra", "Juno", "Kessler", "Moreau", "Novak", "Osei", "Strand"]

var setup: Dictionary = NetModes.usual()
## By id.
var people: Dictionary[int, NetPerson] = {}
var wins: PackedInt32Array = [0, 0]
## Which game of the series is on, or next, from 0. A draw is played again.
var game: int = 0
var modes: PackedInt32Array = []
var team_names: PackedStringArray = NetModes.TEAMS.duplicate()
## The sides have changed places since this series began.
var crossed: bool = false
## Which side of the lobby attacks first in the first game played in rounds. In the next such game it is the other one.
var first: int = 0
## Which side somebody was on who has left, as sides of the lobby, by their key, or by name if they have none. They find their way back to it.
var _was: Dictionary[String, int] = {}
var _next_id: int = 1

func _init() -> void:
	plan()

func state(phase: String) -> Dictionary:
	var all: Array[Dictionary] = []
	for p in seated():
		all.append(p.state())
	return { "phase": phase, "setup": setup.duplicate(), "series": { "wins": Array(wins), "game": game, "modes": Array(modes) }, "people": all, "team_names": Array(team_names) }

## Everybody, by seat.
func seated() -> Array[NetPerson]:
	var all: Array[NetPerson] = []
	all.assign(people.values())
	all.sort_custom(func(a: NetPerson, b: NetPerson) -> bool: return a.seat < b.seat)
	return all

func folk() -> Array[NetPerson]:
	return seated().filter(func(p: NetPerson) -> bool: return not p.bot)

func bots() -> Array[NetPerson]:
	return seated().filter(func(p: NetPerson) -> bool: return p.bot)

func at(seat: int) -> NetPerson:
	for p: NetPerson in people.values():
		if p.seat == seat:
			return p
	return null

func count(team: int, people_only: bool = false) -> int:
	var n := 0
	for p: NetPerson in people.values():
		if p.team == team and not (people_only and p.bot):
			n += 1
	return n

## The first empty seat of a side, or -1.
func free_seat(team: int) -> int:
	for seat in range(team * SIDE, team * SIDE + SIDE):
		if at(seat) == null:
			return seat
	return -1

## Where a bot of that side sits, the last that came, or -1: it goes when somebody wants its place.
func _spare(team: int) -> int:
	var last: NetPerson = null
	for p: NetPerson in people.values():
		if p.bot and p.team == team and (last == null or p.id > last.id):
			last = p
	return last.seat if last != null else -1

static func tidy_name(text: Variant, other: String = "Player") -> String:
	if not text is String:
		return other
	var out := ""
	for ch: String in (text as String).left(200):
		if ch.unicode_at(0) >= 32 and ch.unicode_at(0) != 127 and not (ch.unicode_at(0) >= 0x200B and ch.unicode_at(0) <= 0x202E):
			out += ch
	out = out.strip_edges().left(NAME).strip_edges()
	return out if out != "" else other

## The name as nobody else has it: whoever comes second gets a number.
func _own_name(wanted: String, but: NetPerson = null) -> String:
	var taken: Dictionary[String, bool] = {}
	for p: NetPerson in people.values():
		if p != but:
			taken[p.name.to_lower()] = true
	var out := wanted
	var n := 2
	while taken.has(out.to_lower()):
		out = wanted.left(NAME - 2) + " " + str(n)
		n += 1
	return out

func rename(p: NetPerson, wanted: Variant) -> void:
	p.name = _own_name(tidy_name(wanted, p.name), p)

func _sit(p: NetPerson, seat: int) -> void:
	p.id = _next_id
	_next_id += 1
	p.seat = seat
	p.team = seat / SIDE
	people[p.id] = p

## Somebody comes in: to the side they were on before, or else the one with fewer people, and to this seat if it is on that side and can be had. A bot makes room. Null if eight people are here.
func enter(wanted: Variant, key: String = "", wish: int = -1) -> NetPerson:
	var name := tidy_name(wanted)
	var known := key if key != "" else name
	var a := count(0, true)
	var b := count(1, true)
	var team := 0 if a < b or (a == b and count(0) <= count(1)) else 1
	if _was.has(known):
		team = 1 - _was[known] if crossed else _was[known]
	if count(team, true) >= SIDE:
		team = 1 - team
	var seat := free_seat(team)
	if wish >= 0 and wish / SIDE == team and (at(wish) == null or at(wish).bot):
		seat = wish
	elif seat < 0:
		seat = _spare(team)
		if seat < 0:
			return null
	if at(seat) != null:
		people.erase(at(seat).id)
	var p := NetPerson.new()
	p.key = key
	p.name = _own_name(name)
	_sit(p, seat)
	return p

## What the next bot of a side takes along: the first of what `BotMind.outfit` gives a whole side of them that none there has yet. The Verdict only if nobody has it.
func _bot_gun(team: int) -> int:
	var wanted: Array[int] = []
	for n in SIDE:
		wanted.append(BotMind.outfit(n).gun)
	for p: NetPerson in people.values():
		if p.team == team and (p.bot or p.gun == SlamK.VERDICT):
			wanted.erase(p.gun)
	return wanted[0] if not wanted.is_empty() else SlamK.RIPSAW

## A bot on this side, or null if it is full.
func enter_bot(team: int, filler: bool) -> NetPerson:
	var seat := free_seat(team)
	if seat < 0:
		return null
	var p := NetPerson.new()
	p.bot = true
	p.there = true
	p.filler = filler
	p.gun = _bot_gun(team)
	var free := Array(BOT_NAMES).filter(func(n: String) -> bool: return _own_name(n) == n)
	p.name = free.pick_random()
	_sit(p, seat)
	return p

## A bot that had made room has its seat again: whoever wanted it never sat down.
func again(bot: NetPerson) -> void:
	bot.name = _own_name(bot.name, bot)
	people[bot.id] = bot

func leave(p: NetPerson) -> void:
	people.erase(p.id)
	if not p.bot:
		_was[p.key if p.key != "" else p.name] = 1 - p.team if crossed else p.team

## Puts somebody on the other side. A bot changes places with them if there is no room, people do not. False if they stay.
func move(p: NetPerson, team: int) -> bool:
	if team < 0 or team > 1 or p.team == team:
		return false
	var seat := free_seat(team)
	if seat < 0:
		seat = _spare(team)
		if seat < 0 or p.bot:
			return false
		var other := at(seat)
		other.seat = p.seat
		other.team = p.team
		p.team = team
		other.gun = SlamK.RIPSAW
		other.gun = _bot_gun(other.team)
	p.seat = seat
	p.team = team
	return true

## Who else on their side has the Verdict, or null. There is one for each side.
func sniper(p: NetPerson) -> NetPerson:
	for o: NetPerson in people.values():
		if o != p and o.team == p.team and o.gun == SlamK.VERDICT:
			return o
	return null

# ---- The series ----

## A new series by the setup, from the beginning.
func plan() -> void:
	if crossed:
		cross()
	wins = [0, 0]
	game = 0
	first = randi() & 1
	modes = []
	for i: int in setup.best:
		modes.append(NetModes.mode_at(setup.mode, i))

func mode() -> int:
	return modes[mini(game, modes.size() - 1)]

## How far and how long the next game goes: what the host has set is for the first mode, the others have their usual length.
func limit() -> int:
	return setup.limit if mode() == setup.mode else NetModes.LIMITS[mode()]

func minutes() -> int:
	return setup.minutes if mode() == setup.mode else NetModes.MINUTES[mode()]

## The two sides change places.
func cross() -> void:
	crossed = not crossed
	wins = [wins[1], wins[0]]
	team_names = [team_names[1], team_names[0]]
	for p: NetPerson in people.values():
		p.team = 1 - p.team
		p.seat = (p.seat + SIDE) % (2 * SIDE)

## Everybody stands where they do in the next game: every other one is played with the sides the other way round.
func take_ends() -> void:
	if crossed != (game % 2 == 1):
		cross()

## The team of the next game that attacks first.
func attack() -> int:
	var before := 0
	for i in game:
		if NetModes.in_rounds(modes[i]):
			before += 1
	var side := (first + before) % 2
	return 1 - side if crossed else side

## Writes down who has won the game that was on. A draw is played again.
func won(team: int) -> void:
	if team == 0 or team == 1:
		wins[team] += 1
		game = wins[0] + wins[1]

## The mode of the next game, or -1 when the series is decided. One game alone is one game alone, draw or not.
func next() -> int:
	return mode() if setup.best > 1 and maxi(wins[0], wins[1]) * 2 < int(setup.best) else -1

## The series is over, or was broken off: fillers go, and everybody is back where they were.
func home() -> void:
	for p: NetPerson in people.values().duplicate():
		if p.filler:
			people.erase(p.id)
		p.ready = false
	plan()
