extends SlamTest
## What may not be loaded on another thread: game/game.gd `AT_ONCE` says why.

## Every file with an image inside it is one of those the game loads at once.
func test_images_inside_files() -> void:
	var found: PackedStringArray = []
	_look("res://", found)
	var known: PackedStringArray = []
	for each in ClientGame.AT_ONCE:
		known.append(each % "foundry")
	for path in known:
		ok(found.has(path), "%s has an image inside it, or this test finds none" % path)
	for path in found:
		ok(known.has(path), "%s has an image inside it: whoever loads it on another thread can stop the game for ever" % path)

func test_they_are_there_before_the_map() -> void:
	ClientGame.at_once("foundry")
	for each in ClientGame.AT_ONCE:
		ok(ResourceLoader.has_cached(each % "foundry"), each)

func _look(dir: String, found: PackedStringArray) -> void:
	for f in ResourceLoader.list_directory(dir):
		var path := dir.path_join(f)
		if f.ends_with("/"):
			if f != "tests/":
				_look(path.trim_suffix("/"), found)
		elif f.ends_with(".tres") or f.ends_with(".tscn"):
			if FileAccess.get_file_as_string(path).contains("[sub_resource type=\"Image\""):
				found.append(path)
		elif f.ends_with(".res") or f.ends_with(".scn"):
			var r := load(path)
			# All that is made of images. What was imported is in files of another kind, and its images have no path.
			if r is ImageTexture or r is ImageTextureLayered or r is ImageTexture3D or r is Image:
				found.append(path)
