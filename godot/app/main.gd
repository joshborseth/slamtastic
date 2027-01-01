extends Node
## Where the game begins. A shell until the menus are in.

func _ready() -> void:
	if Net.wants_server():
		return Net.serve()
