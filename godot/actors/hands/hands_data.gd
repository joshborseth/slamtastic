class_name HandsData
extends Resource
## All numbers for the arms and the gun in first person: how each gun is held, the hand-made moves, the throws. Written by tools/godot/hands.ts out of the browser
## game's own code (client/gfx/hands/), never by hand.

## By gun number, as text ("0", "1", "2", "4"): where things are on it, how its parts travel, how it is held and kicks, which frames belong to which act.
@export var guns: Dictionary
## By set and move: one row of numbers for every frame, 30 a second, and one of fingers for every second frame. See HandsMove.
@export var moves: Dictionary
## Both arms ("R", "L"): how long they are, and how their bones are turned.
@export var limbs: Dictionary
## Fingers of a hand that holds no gun, 16 turns for each side.
@export var poses: Dictionary
## What the left hand does with a frag and a stun, as keys: when, the wrist, where the fingers point, the back of the hand, the forearm.
@export var items: Dictionary
@export var knife: Dictionary
## When the Verdict's bolt is turned up and down.
@export var bolt: Dictionary
## When a thing leaves the hand, as a part of the throw.
@export var leaves: float
## The hands' own lens: degrees from the hip and on the sights.
@export var lens: Array
