class_name MenuCredits
extends RefCounted
## CREDITS.md as pages to read: each `##` is one, and the letters' licence and Godot's are added.

const FILE := "res://app/credits.json"

static func raw() -> Dictionary:
	return (load(FILE) as JSON).data

## [[name, text for a RichTextLabel]]
static func pages() -> Array:
	var out: Array = []
	var d := raw()
	var name := ""
	var text := ""
	for line: String in (d.credits as String).split("\n"):
		if line.begins_with("## "):
			if name != "":
				out.append([name, text])
			name = line.substr(3)
			text = ""
		elif name == "":
			continue
		elif line.begins_with("### "):
			text += "%s[font=%s][font_size=34]%s[/font_size][/font]\n" % ["" if text == "" else "\n", UiKit.FONT_HEAD, line.substr(4).to_upper()]
		elif line.strip_edges() != "":
			text += _line(line) + "\n"
	out.append([name, text])
	out.append(["Font licence", "[font=%s][font_size=34]SIL OPEN FONT LICENSE 1.1[/font_size][/font]\n" % UiKit.FONT_HEAD + _escape(d.font_licence)])
	out.append(["Godot Engine", _godot()])
	return out

static func _escape(s: String) -> String:
	return s.replace("[", "[lb]")

## `[Title](link) by Somebody` with the link to press, and nothing else of Markdown.
static func _line(line: String) -> String:
	var dot := line.begins_with("- ")
	if dot:
		line = line.substr(2)
	var re := RegEx.create_from_string("\\[((?:[^\\[\\]]|\\[[^\\]]*\\])*)\\]\\(([^)]+)\\)")
	var out := ""
	var at := 0
	for m in re.search_all(line):
		out += _escape(line.substr(at, m.get_start() - at))
		out += "[url=%s]%s[/url]" % [m.get_string(2), _escape(m.get_string(1))] if m.get_string(2).begins_with("http") else _escape(m.get_string(1))
		at = m.get_end()
	out += _escape(line.substr(at))
	out = out.replace("`", "")
	return ("[color=#3ef2c8]·[/color] " + out) if dot else "[color=#b4b6b9]%s[/color]" % out

static func _godot() -> String:
	var t := "[font=%s][font_size=34]GODOT ENGINE[/font_size][/font]\n[color=#b4b6b9]This game runs on Godot Engine, under the licence below. https://godotengine.org[/color]\n\n" % UiKit.FONT_HEAD
	t += _escape(Engine.get_license_text()) + "\n"
	t += "[font=%s][font_size=34]LIBRARIES IN GODOT[/font_size][/font]\n" % UiKit.FONT_HEAD
	for c: Dictionary in Engine.get_copyright_info():
		t += "[b]%s[/b]\n" % _escape(c.name)
		for p: Dictionary in c.parts:
			for who: String in p.copyright:
				t += "[color=#b4b6b9]© %s[/color]\n" % _escape(who)
			t += "[color=#85888c]%s[/color]\n" % _escape(p.license)
	var all := Engine.get_license_info()
	for name: String in all:
		t += "\n[b]%s[/b]\n[color=#b4b6b9]%s[/color]\n" % [_escape(name), _escape(all[name])]
	return t
