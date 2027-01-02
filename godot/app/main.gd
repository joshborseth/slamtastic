extends Node
## Where the game begins. `godot --path godot -- --screen=lobby` shows one screen with a made-up lobby: see app/screens.gd for their names.

func _ready() -> void:
	# A server without a window shows nothing.
	if Net.wants_server():
		return Net.serve()
	if Bench.wanted():
		return add_child(Bench.new())
	if get_tree().current_scene == self:
		Settings.take_window()
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--screen="):
			MenuScreens.open(self, a.trim_prefix("--screen="))
			return
	App.start(self)
