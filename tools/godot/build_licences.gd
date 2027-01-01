extends SceneTree
## Writes the licence of Godot, and of everything inside it, as the engine itself tells them:
##   godot --headless --script tools/godot/build_licences.gd -- out.txt

func _initialize() -> void:
	var out := FileAccess.open(OS.get_cmdline_user_args()[0], FileAccess.WRITE)
	if out == null:
		quit(1)
		return
	out.store_string("Slamtastic is made with the Godot Engine %s, https://godotengine.org/license\n\n%s\n\n" % [Engine.get_version_info().string, Engine.get_license_text()])
	out.store_string("Godot contains work of others, with these licences:\n\n")
	for part: Dictionary in Engine.get_copyright_info():
		out.store_string("- %s\n" % part.name)
		for p: Dictionary in part.parts:
			for c: String in p.copyright:
				out.store_string("    (c) %s\n" % c)
			out.store_string("    Licence: %s\n" % p.license)
	var texts := Engine.get_license_info()
	for name: String in texts:
		out.store_string("\n\n==== %s ====\n\n%s\n" % [name, texts[name]])
	out.close()
	quit(0)
