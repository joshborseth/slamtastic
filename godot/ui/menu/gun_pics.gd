extends Node
## Photographs the three guns from the side for the cards of the classes, on nothing:
##   godot/tools/shot.sh res://ui/menu/gun_pics.tscn /tmp/unused.png 2
## writes ui/menu/pics/gun-<number>.png. Run it again when a gun has changed.

const SIZE := Vector2i(720, 240)
const FILES: Dictionary = { 0: "ripsaw", 1: "hornet", 2: "verdict" }

var _done := false

func shot_ready() -> bool:
	return _done

func _ready() -> void:
	for id: int in FILES:
		var img := await _take(FILES[id])
		var used := img.get_used_rect()
		img.get_region(used).save_png(ProjectSettings.globalize_path("res://ui/menu/pics/gun-%d.png" % id))
		print("gun ", FILES[id], " ", used)
	_done = true

func _take(file: String) -> Image:
	var v := SubViewport.new()
	v.size = SIZE
	v.own_world_3d = true
	v.transparent_bg = true
	v.msaa_3d = Viewport.MSAA_8X
	v.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	add_child(v)
	var gun: Node3D = (load("res://actors/hands/%s.glb" % file) as PackedScene).instantiate()
	v.add_child(gun)
	var m := StandardMaterial3D.new()
	var at := "res://actors/hands/%s_" % file
	m.albedo_texture = load(at + "base.webp")
	m.normal_enabled = true
	m.normal_texture = load(at + "nor.webp")
	m.orm_texture = null
	m.roughness_texture = load(at + "arm.webp")
	m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
	m.metallic = 0.6
	m.metallic_texture = load(at + "arm.webp")
	m.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
	var all := AABB()
	for o: MeshInstance3D in gun.find_children("*", "MeshInstance3D", true, false):
		o.material_override = m
		var b: AABB = o.global_transform * o.get_aabb()
		all = b if all.size == Vector3.ZERO else all.merge(b)
	var e := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0, 0, 0, 0)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("dfe6ee")
	env.ambient_light_energy = 1.3
	e.environment = env
	v.add_child(e)
	for way: Vector3 in [Vector3(-50, 120, 0), Vector3(10, 60, 0)]:
		var l := DirectionalLight3D.new()
		l.rotation_degrees = way
		l.light_energy = 1.6
		v.add_child(l)
	var c := Camera3D.new()
	c.projection = Camera3D.PROJECTION_ORTHOGONAL
	c.keep_aspect = Camera3D.KEEP_HEIGHT
	c.size = maxf(all.size.y * 1.1, all.size.z * 1.06 * SIZE.y / SIZE.x)
	c.near = 0.01
	c.far = 10.0
	# From its left: the barrel points to the left of the picture.
	c.position = all.get_center() + Vector3(-3, 0, 0)
	c.rotation_degrees = Vector3(0, -90, 0)
	v.add_child(c)
	c.make_current()
	for i in 6:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	var img := v.get_texture().get_image()
	v.queue_free()
	return img
