class_name MenuPeople
extends RefCounted
## What the pages ask about who is in the lobby.

static func on_team(app: Node, team: int) -> Array:
	return app.net.lobby.get("people", []).filter(func(p: Dictionary) -> bool: return p.team == team)

static func my_team(app: Node) -> int:
	return int(app.me().get("team", 0))

static func team_name(app: Node, team: int) -> String:
	var n: Array = Array(app.net.lobby.get("team_names", ["Vanguard", "Redline"]))
	return str(n[team])

## Which crest goes with the name: the sides of a series change places, and the crest goes along.
static func crest(app: Node, team: int) -> String:
	return "redline.svg" if team_name(app, team) == "Redline" else ("vanguard.svg" if team_name(app, team) == "Vanguard" else ["vanguard.svg", "redline.svg"][team])

## Blue is whoever plays with me.
static func colour(app: Node, team: int) -> Color:
	return MenuKit.side(0 if team == my_team(app) else 1)

## Who else of my team has this gun, when there can only be one: the sniper. Empty when it is free. A bot gives it up.
static func taken(app: Node, gun: int) -> String:
	if gun != 2:
		return ""
	for p: Dictionary in on_team(app, my_team(app)):
		if p.id != app.net.my_id and int(p.get("gun", 0)) == gun and not p.get("bot", false):
			return str(p.name)
	return ""
