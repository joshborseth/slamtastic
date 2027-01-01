class_name SlamTest
extends RefCounted
## A file of tests: tests/**/test_*.gd extends this, and every method whose name begins with `test_` is one test.
## Run them all:            godot --headless --path godot res://tests/run.tscn
## Only those that match:   godot --headless --path godot res://tests/run.tscn -- move

var failed: Array[String] = []
var checks: int = 0

func ok(cond: bool, what: String = "") -> void:
	checks += 1
	if not cond:
		failed.append(what if what != "" else "not true")

func eq(got: Variant, want: Variant, what: String = "") -> void:
	checks += 1
	if got != want:
		failed.append("%s: got %s, want %s" % [what, got, want])

func near(got: float, want: float, within: float = 0.0001, what: String = "") -> void:
	checks += 1
	if absf(got - want) > within:
		failed.append("%s: got %s, want %s (within %s)" % [what, got, want, within])
