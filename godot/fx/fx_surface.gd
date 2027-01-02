class_name FxSurface
extends RefCounted
## What a material is made of, as far as bullets and boots care. client/gfx/fx/surface.ts.

const NAMES: Array = [
	["glass", ["glass"]], ["cloth", ["cloth", "canvas", "tarp", "sail", "sack", "bag", "rope"]], ["dirt", ["dirt", "mud", "soil", "gravel", "path"]],
	["metal", ["container", "corrugated", "plate", "tread", "painted", "rust", "shutter", "metal", "steel", "iron", "copper", "grate"]],
	["wood", ["plank", "wood", "log", "timber", "bark", "crate", "deck"]], ["brick", ["brick"]], ["plaster", ["plaster", "tile", "stucco"]],
]
const DUST := {"wood": Vector3(0.4, 0.29, 0.18), "dirt": Vector3(0.3, 0.23, 0.16), "glass": Vector3(0.7, 0.76, 0.78), "cloth": Vector3(0.5, 0.47, 0.42), "metal": Vector3(0.3, 0.3, 0.3), "plaster": Vector3(0.7, 0.68, 0.63)}
## The colour of what has a dust of its own. shared/mesh.ts `MATERIALS`, colour times gain.
const OWN := {"concrete": Vector3(0.36, 0.36, 0.36), "floor": Vector3(0.418, 0.418, 0.418), "asphalt": Vector3(0.3, 0.3, 0.2775), "redbrick": Vector3(0.2, 0.12, 0.1), "slabwall": Vector3(0.36, 0.36, 0.36), "ore": Vector3(0.36, 0.36, 0.36), "molten": Vector3(0.5, 0.2, 0.05), "lamp": Vector3(0.5, 0.5, 0.5)}

static var _known: Dictionary = {}
static var _tones: Dictionary = {}

static func of(mat: String) -> String:
	var s: String = _known.get(mat, "")
	if s == "":
		s = "stone"
		for row: Array in NAMES:
			if (row[1] as Array).any(func(part: String) -> bool: return mat.contains(part)):
				s = row[0]
				break
		_known[mat] = s
	return s

## The colour of the dust it gives off: paler than the thing itself.
static func dust(mat: String, tint: Color = Color.WHITE) -> Vector3:
	var key := [mat, tint]
	var c: Variant = _tones.get(key)
	if c == null:
		var s := of(mat)
		var base: Vector3 = DUST.get(s, OWN.get(mat, Vector3(0.4, 0.39, 0.37)))
		var t := Color.WHITE if s == "metal" or s == "glass" else tint.srgb_to_linear()
		c = (base * (Vector3.ONE * 0.35 + Vector3(t.r, t.g, t.b) * 0.65) * 0.75 + Vector3.ONE * 0.14).min(Vector3.ONE * 0.85)
		_tones[key] = c
	return c
