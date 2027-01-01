class_name MatchView
extends RefCounted
## One match as it is to be shown and heard right now. The client fills it before every drawn frame; the soldiers, the gun in the hands,
## the effects, the sound and the HUD only ever read it. Nothing here goes back to the rules.
##
## Places are the rules' own: metres, y up, and somebody with `yaw` 0 looks along -z, as a Godot camera does. `pitch` above 0 looks up.

## Every event once, at the moment it should be seen and heard: E_SHOT, E_HIT, E_KILL and so on (sim/k.gd).
signal happened(e: SlamEvent)
## A new match, or a new map, is in here: throw away what was built for the last one.
signal began()

var map: SlamMapData
## The match as the server last told it.
var m: SlamMatch = SlamMatch.new()
## My seat, or -1 for whoever only watches.
var me: int = -1
## Whose eyes the camera has: mine while I am up, a teammate's while I wait for the next round, -1 for a camera that is nobody's.
var eyes: int = -1
## What the two sides are called. Team 0 first.
var team_names: PackedStringArray = ["Vanguard", "Redline"]
## The eight seats as they are to be drawn: my own played ahead, the others a moment in the past and smooth. `active` 0 is an empty seat.
var seats: Array[SlamPlayer] = []
var names: PackedStringArray = []
## Who is played by the server.
var bots: PackedByteArray = []
## What flies and what stands as smoke. `on` 0 is nothing.
var projs: Array[SlamProj] = []
## How long my line takes there and back, in ms.
var ping: int = 0
## The same for every seat, as the lobby tells it. 0 for bots and empty seats.
var pings: PackedInt32Array = []
## How often the server has put me somewhere else than where I had shown myself, and by how many metres the last time. For whoever shows the ping.
var put_right: int = 0
var put_right_by: float = 0.0
## Seconds since this match was set up here. Goes on during pauses.
var time: float = 0.0

func _init() -> void:
	for i in SlamK.SEATS:
		seats.append(SlamPlayer.new())
		names.append("")
		bots.append(0)
		pings.append(0)
	for i in SlamK.NADES:
		projs.append(SlamProj.new())

## My own seat, or null for whoever only watches.
func mine() -> SlamPlayer:
	return seats[me] if me >= 0 else null

## Whether seat `i` is on my side. Whoever only watches is on nobody's.
func friend(i: int) -> bool:
	return me >= 0 and seats[i].team == seats[me].team

## The score of my side and of the other one. Whoever watches has team 0 as theirs.
func ours() -> int:
	return m.score_b if me >= 0 and seats[me].team == 1 else m.score_a

func theirs() -> int:
	return m.score_a if me >= 0 and seats[me].team == 1 else m.score_b

func tell(e: SlamEvent) -> void:
	happened.emit(e)
