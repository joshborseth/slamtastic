class_name NetTalk
extends RefCounted
## Looks at what a stranger has sent before it is read. `bytes_to_var` takes nothing down, but it writes eleven lines into the log for every list it cannot read, and a packet of 1000 bytes can have a
## hundred lists in each other: a handful of those a second filled the disk and held up the server for a tenth of a second at a time. So this says first whether the bytes are
## what `var_to_bytes` writes, and only of the plain things our own client ever says: nothing, yes and no, numbers, words, lists and dictionaries.

const DEEPEST: int = 6

## Whether these bytes are, from `from` on, one whole value and nothing behind it. Then `bytes_to_var` reads them without a word of complaint.
static func fits(bytes: PackedByteArray, from: int = 0) -> bool:
	return _after(bytes, from, 0) == bytes.size()

## Where the value that begins at `o` ends, or -1.
static func _after(b: PackedByteArray, o: int, deep: int) -> int:
	if deep > DEEPEST or o < 0 or o + 4 > b.size():
		return -1
	var head := b.decode_u32(o)
	o += 4
	# Bit 16 says that a number has 64 bits, or that a list or dictionary is of one type.
	var more := head >> 16
	match head & 0xFFFF:
		TYPE_NIL:
			return o if more == 0 else -1
		TYPE_BOOL:
			return _within(b, o + 4) if more == 0 else -1
		TYPE_INT, TYPE_FLOAT:
			return _within(b, o + (8 if more else 4)) if more < 2 else -1
		TYPE_STRING, TYPE_STRING_NAME:
			return _word(b, o) if more == 0 else -1
		TYPE_ARRAY, TYPE_DICTIONARY:
			var pairs := head & 0xFFFF == TYPE_DICTIONARY
			for k in 2 if pairs else 1:
				var typed := more >> (k * 2) & 3
				if typed > 1:
					return -1
				o += 4 * typed
			if more >> (4 if pairs else 2) != 0 or o + 4 > b.size():
				return -1
			var n := b.decode_u32(o)
			o += 4
			if n > b.size():
				return -1
			for i in n * 2 if pairs else n:
				o = _after(b, o, deep + 1)
				if o < 0:
					return -1
			return o
	return -1

static func _within(b: PackedByteArray, o: int) -> int:
	return o if o <= b.size() else -1

## Letters, as UTF-8 has them: that is complained of as well, once for each wrong one.
static func _word(b: PackedByteArray, o: int) -> int:
	if o + 4 > b.size():
		return -1
	var n := b.decode_u32(o)
	o += 4
	var end := o + n
	if n > b.size() or end + (4 - n % 4) % 4 > b.size():
		return -1
	while o < end:
		var c := b[o]
		o += 1
		if c > 0 and c < 0x80:
			continue
		var tail := 1 if c >= 0xC2 and c < 0xE0 else 2 if c >= 0xE0 and c < 0xF0 else 3 if c >= 0xF0 and c < 0xF5 else 0
		if tail == 0 or o + tail > end:
			return -1
		for k in tail:
			if b[o + k] & 0xC0 != 0x80:
				return -1
		# Too long a way to say it, halves of a pair, and beyond the last letter there is.
		var next := b[o]
		if c == 0xE0 and next < 0xA0 or c == 0xED and next > 0x9F or c == 0xF0 and next < 0x90 or c == 0xF4 and next > 0x8F:
			return -1
		o += tail
	return end + (4 - n % 4) % 4
