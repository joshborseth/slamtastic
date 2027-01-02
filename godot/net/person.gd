class_name NetPerson
extends RefCounted
## Somebody in a lobby, played by a person or by the server.

var id: int = 0
var name: String = ""
var team: int = 0
## Seats 0 to 3 are team 0, 4 to 7 team 1.
var seat: int = 0
var ready: bool = false
var gun: int = SlamK.RIPSAW
var bot: bool = false
var host: bool = false
## How long their line takes there and back, in ms.
var ping: int = 0
## Has the map of this match and is in it.
var there: bool = false
## A bot that only came to fill a seat for a series. It goes when that is over.
var filler: bool = false
## What their game says to be known by when they come back, or "". Only the server knows it: whoever has it can take their place, so it is not in `state`.
var key: String = ""

func state() -> Dictionary:
	return { "id": id, "name": name, "team": team, "seat": seat, "ready": ready or bot, "gun": gun, "bot": bot, "host": host, "ping": ping }
