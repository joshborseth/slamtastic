class_name SlamLog
extends RefCounted
## What happened in one step: Blood's `ev` and `log` together. Where Blood reads `log[0]`, read `n()`.

var list: Array[SlamEvent] = []

func n() -> int:
	return list.size()

func say(e: SlamEvent) -> void:
	if list.size() < SlamK.EVENTS:
		list.append(e)

func clear() -> void:
	list.clear()

## Forgets everything from place `from` on: for steps that were only a guess.
func cut(from: int) -> void:
	list.resize(mini(from, list.size()))
