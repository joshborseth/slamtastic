class_name HudPart
extends Control
## One piece of the HUD on a sheet of its own. hud.gd tells it every frame that time has passed; it is drawn again when `every` seconds are over,
## so what only changes now and then does not cost as much as what follows the camera. What says that it is `still` is drawn only a few times a second.

## How long something that stands still keeps its picture. Short, so that whatever `still` forgot to look at is not wrong for long. Times count on over it: `paint` hears of them.
const REST: float = 0.2

var d: HudInk
var f: HudFrame
var every: float = 0.0
var _since: float = 0.0

func _init(frame: HudFrame, pause: float = 0.0) -> void:
	f = frame
	every = pause
	d = HudInk.new(self)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	set_anchors_preset(Control.PRESET_FULL_RECT)

## `a` is how much of it may be seen.
func tick(dt: float, a: float = 1.0) -> void:
	_since += dt
	visible = a > 0.01
	modulate.a = a
	if visible and _since >= every * 0.95 and (_since >= REST or not still()):
		queue_redraw()
	elif not visible:
		# It is out of date when it comes back.
		_since = maxf(_since, REST)

## Whether it would look the same if it were drawn again now.
func still() -> bool:
	return false

func _draw() -> void:
	var dt := minf(_since, 0.25)
	_since = 0.0
	if f.view != null:
		paint(dt)

## Makes every shape this part can need, behind the loading screen. What changes its size all through a fight would otherwise be made in the middle of it.
func prepare() -> void:
	pass

## Draws it. `dt` is the time since it was last drawn.
func paint(_dt: float) -> void:
	pass
