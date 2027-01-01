extends Node
## Where the game begins. `godot --path godot -- --screen=lobby` shows one screen with a made-up lobby: see app/screens.gd for their names.

func _ready() -> void:
	# A server without a window shows nothing.
	if Net.has_method("wants_server") and Net.call("wants_server"):
		Net.call("serve")
		return
	if get_tree().current_scene == self:
		Settings.take_window()
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--screen="):
			MenuScreens.open(self, a.trim_prefix("--screen="))
			return
	App.start(self)
