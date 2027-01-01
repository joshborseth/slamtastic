class_name FxBit
extends RefCounted
## What one bit in the air is like: client/gfx/fx/bits.ts `Bit`. A recipe makes one of these for each line of it, once, and only changes what differs from one to the next.

## How a picture is turned: to the eye, drawn out along its way, standing on its way like a jet, or lying flat across it.
const FACE := 0
const STREAK := 1
const JET := 2
const FLAT := 3

var life: float = 1.0
## Size when born and when it dies, in metres.
var a: float = 0.1
var b: float = 0.1
## Its colour, as light: it may be far over 1.
var c: Vector3 = Vector3.ONE
## Opacity.
var k: float = 1.0
## First picture, and how many are played over its life.
var pic: int = 0
var many: int = 1
var how: int = FACE
## For streaks: seconds of its way that show at once. For jets: how long for its width.
var long: float = 0.0
## NAN is any way at all.
var rot: float = NAN
var spin: float = 0.0
var fall: float = 0.0
var drag: float = 0.0
## Height of the floor it bounces on, and how much speed it keeps. No bounce falls through. Smoke frays where it meets its floor.
var ground: float = -99.0
var bounce: float = 0.0
## Parts of its life spent coming and going.
var rise: float = 0.0
var fade: float = 1.0
## Light adds to what is behind it. Below 1 it also covers some of that, so its colour holds before a bright wall.
var glow: float = 1.0
## For burning gas: how bright the fire is. For wet things: how much they shine. For light: how much it cools.
var heat: float = 0.0
## How much sun reaches it. NAN: the place decides.
var sun: float = NAN
## Seconds until it is born.
var wait: float = 0.0
var windy: float = 0.0
var wobble: float = 0.0
## How far it reaches into the scene before it is cut, in metres.
var soft: float = 0.25

static func make(with: Dictionary) -> FxBit:
	var o := FxBit.new()
	for key: String in with:
		assert(key in o, "a bit has no " + key)
		o.set(key, with[key])
	return o
