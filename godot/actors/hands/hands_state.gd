class_name HandsState
extends RefCounted
## What the hands have to know of the one they belong to, for one picture: `HandsState` of client/gfx/hands.ts. Everything that is -1 is not happening; else it runs from 0 to 1.

var gun := 0
var ads := 0.0
## As the rules have it: 1 is a run.
var sprint := 0.0
var speed := 0.0
var ground := true
var slide := false
## How far planting or defusing is.
var work := 0.0
## The work at hand is cutting the bomb, not arming it.
var cut := false
var reload := -1.0
var empty := false
var melee := -1.0
var nade := -1.0
## What `nade` and `cook` are about: "frag" or "stun", and for how many seconds it has been held ready to be thrown.
var item := "frag"
var cook := -1.0
var swap := -1.0
## Seconds since the last shot.
var shot := 9.0
## How far the view has turned since the last picture.
var turnX := 0.0
var turnY := 0.0
var low := 0.0
## Speed upward, to the right and ahead.
var up := 0.0
var side := 0.0
var ahead := 0.0
## How far through pulling up onto a ledge.
var mantle := -1.0
## How dazed we are, and how much of all the swinging the player wants to see.
var stun := 0.0
var bob := 1.0
## Where the body is in its stride, in radians: a foot comes down at every whole half turn.
var beat := 0.0
