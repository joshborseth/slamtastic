class_name HudPart
extends Control
## One piece of the HUD on a sheet of its own. hud.gd tells it every frame that time has passed; it is drawn again when `every` seconds are over,
## so what only changes now and then does not cost as much as what follows the camera.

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
	if visible and _since >= every * 0.95:
		queue_redraw()

func _draw() -> void:
	var dt := minf(_since, 0.25)
	_since = 0.0
	if f.view != null:
		paint(dt)

## Draws it. `dt` is the time since it was last drawn.
func paint(_dt: float) -> void:
	pass
