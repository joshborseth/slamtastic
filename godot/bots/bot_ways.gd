class_name BotWays
extends Resource
## What tools/godot/ways.ts has found out about a map, packed: `res://maps/<id>/<id>.ways.tres`. BotGround takes it apart.

@export var map: String = ""
## The SHA-256 of the `<id>.sim.json` it was made from. A test fails when that is another one by now.
@export var made_from: String = ""
## Where among the packed bytes each list is: (from, how many, and how many they are once unpacked).
@export var parts: Dictionary = {}
@export var packed: PackedByteArray = []
