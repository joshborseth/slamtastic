extends CanvasLayer
## Marks the middle of the picture, for looking at how true the sights are.

func _ready() -> void:
	var c := Control.new()
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(c)
	c.draw.connect(func() -> void:
		var m := c.size / 2.0
		for d: Vector2 in [Vector2.LEFT, Vector2.RIGHT, Vector2.UP, Vector2.DOWN]:
			c.draw_line(m + d * 14.0, m + d * 60.0, Color(1, 0, 1, 0.9), 1.0))
