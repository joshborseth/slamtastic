class_name SlamMapData
extends RefCounted
## A map as the rules and the match need it: the world to walk and shoot in, the places that matter, and what they are called.
## Read from `res://maps/<id>/<id>.sim.json`, which tools/godot writes from shared/maps.

var id: String = ""
var name: String = ""
var world: SlamWorld
var spots: Array[SlamSpot] = []
## The part worth drawing on the minimap: x0, z0, x1, z1.
var bounds: Rect2
## What the places are called: the hills of Hardpoint, the two bomb sites, the two zones of Control.
var zones: PackedStringArray = []
var sites: PackedStringArray = []
var points: PackedStringArray = []
## Every place by the name a team calls it: { name, at: Vector3, size: Vector3, main: bool }.
var calls: Array[Dictionary] = []

## The map with this id, or null if there is none. A shell until the rules are ported.
static func load_map(_id: String) -> SlamMapData:
	push_error("SlamMapData.load_map is not written yet")
	return null
