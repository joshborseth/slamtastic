extends Node
## Takes a picture of a scene without a person at the screen.
##   godot --path godot res://tools/shot.tscn -- <scene.tscn> <out.png> [frames=30] [width=1280] [height=720]
## The scene is added under this node, runs for so many frames, and the last one is saved. A scene may have a method `shot_ready()`
## that returns true once it is worth a picture; then the frames count from there. See AGENTS.md for how to run it without the graphics card.

func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	if a.size() < 2:
		push_error("shot: need a scene and a file")
		get_tree().quit(2)
		return
	var frames := int(a[2]) if a.size() > 2 else 30
	var size := Vector2i(int(a[3]) if a.size() > 3 else 1280, int(a[4]) if a.size() > 4 else 720)
	get_window().size = size
	# The Mesa driver that draws on the processor makes black specks where a picture lies very flat to the look, if it filters along it.
	if "llvmpipe" in RenderingServer.get_video_adapter_name():
		get_viewport().anisotropic_filtering_level = Viewport.ANISOTROPY_DISABLED
	var packed: PackedScene = load(a[0])
	if packed == null:
		push_error("shot: cannot load " + a[0])
		get_tree().quit(2)
		return
	var scene := packed.instantiate()
	add_child(scene)
	var waited := 0
	while scene.has_method("shot_ready") and not scene.call("shot_ready") and waited < 3600:
		await get_tree().process_frame
		waited += 1
	for i in frames:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	var err := img.save_png(a[1])
	print("shot: ", a[1], " ", img.get_size(), " err ", err)
	get_tree().quit(0 if err == OK else 1)
