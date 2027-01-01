extends SlamTest
## The credits in the game are the ones of the repository, and say everything the licences ask for.

func test_the_same_text() -> void:
	var top := ProjectSettings.globalize_path("res://").path_join("..")
	for two: Array in [["CREDITS.md", "credits"], ["public/font/OFL.txt", "font_licence"]]:
		var path := top.path_join(two[0])
		if not FileAccess.file_exists(path):
			continue
		ok(FileAccess.get_file_as_string(path) == MenuCredits.raw()[two[1]], two[0] + " has changed: run `bun tools/godot/menu_files.ts`")

func test_everything_is_there() -> void:
	var pages := MenuCredits.pages()
	var all := ""
	for p: Array in pages:
		ok(p[0] != "" and p[1].length() > 50, "%s has something on it" % p[0])
		all += p[1]
	for what: String in ["AlexFinsher", "Microsoft", "Sonniss", "Michel Baradari", "creativecommons.org/licenses/by/4.0", "Permission is hereby granted", "SIL OPEN FONT LICENSE", "Juan Linietsky", "FreeType"]:
		ok(all.contains(what), what)
	# Nothing of the Markdown is left over.
	ok(not all.contains("](http"), "links are links")
