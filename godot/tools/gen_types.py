#!/usr/bin/env python3
"""Writes the records of the rules (sim/types/*.gd) from the lists below.

Run it after changing a list:  python3 godot/tools/gen_types.py
Each record gets its fields, `copy_from`, `clone`, and `put`/`take` for a StreamPeerBuffer
(every float as 32 bits, every whole number as 32 bits, in the order below).
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "sim", "types")

# name -> (class name, what it is, fields). A field is "name" for a float and "name:i" for a whole number.
TYPES = {
    "player": ("SlamPlayer", "One seat of a match: the body, the hands, the gun and the numbers of whoever sits there. core/types.blood `Player`, without kits, perks, stims and the core of an Overload.", """
        x y z vx vy vz yaw pitch
        height ground:i slide_t slide_cd slid:i snap_t tired knees coyote held:i
        kick_p kick_y loose ads sprint
        slot:i main:i second:i ammo_a:i ammo_b:i
        fire_cd bolt_t reload_t swap_t streak:i melee_t
        lethal:i nades_of:i nades:i nade_t cook tac:i tacs_of:i tacs:i tac_t
        stun_t
        hp regen_t alive:i team:i active:i spawn_t safe_t
        work seq:i hurt_by:i
        kills:i deaths:i assists:i score:i damage:i run:i mantle_t
        want:i want_t wet deep_t hop_t jam_t
        jolt_p jolt_y sore_p sore_y rest_t jump_t fell:i cut:i
        obj_a:i obj_b:i
    """),
    "cmd": ("SlamCmd", "What one player asks for in one step. core/types.blood `Cmd`.", "seq:i keys:i mx my yaw pitch view guess:i late:i"),
    "brush": ("SlamBrush", "A solid. core/types.blood `Brush`.", "x0 y0 z0 x1 y1 z1 kind:i flags:i yaw sin cos"),
    "event": ("SlamEvent", "Something that happened. What `a`, `b` and `v` mean depends on `kind`. core/types.blood `Event`.", "kind:i a:i b:i v:i x y z nx ny nz"),
    "proj": ("SlamProj", "Something thrown. core/types.blood `Proj`.", "on:i by:i t x y z vx vy vz kind:i stuck:i"),
    "spot": ("SlamSpot", "A place that matters. core/types.blood `Spot`.", "kind:i team:i x y z yaw sx sy sz"),
    "pose": ("SlamPose", "Where a body stands and how tall it is. core/types.blood `Pose`.", "x y z h lx lz"),
    "hit": ("SlamHit", "What a ray met. core/world.blood `Hit`.", "t nx ny nz brush:i hit:i"),
    "flight": ("SlamFlight", "Where something in the air is and how it moves: what `SlamWorld.bounce` works on in place of Blood's six `mut` numbers.", "x y z vx vy vz"),
    "match": ("SlamMatch", "The match itself. core/types.blood `Match`.", """
        mode:i phase:i tick:i clock phase_t score_a:i score_b:i limit:i
        round:i attack:i zone:i zone_t zone_team:i zone_acc winner:i seed:i
        thing:i thing_by:i thing_x thing_y thing_z
        thing_vx thing_vy thing_vz thing_t site:i worker:i overtime:i zone_last:i
        ff:i cap_a cap_b at_a:i at_b:i lives_a:i lives_b:i took_a:i took_b:i
    """),
    "gun": ("SlamGun", "What a gun does. core/guns.blood `Gun`. Nobody changes one of these: `SlamGuns.gun` hands out the same record every time.", """
        near far range_a range_b head legs
        gap mag:i reload ads hip aimed
        kick_p kick_y auto:i move_by out zoom raise each:i pellets:i calm drift lean wave aim_by seat pierce
    """),
}

for file, (cls, what, spec) in TYPES.items():
    fields = [(f.split(":")[0], f.endswith(":i")) for f in spec.split()]
    lines = [f"class_name {cls}", "extends RefCounted", f"## {what}", "## Written by tools/gen_types.py: change the list there, not this file.", ""]
    floats = [n for n, i in fields if not i]
    ints = [n for n, i in fields if i]
    lines.append("## Every field in the order of `put` and `take`, and which of them are whole numbers.")
    lines.append("const FIELDS: PackedStringArray = [" + ", ".join(f'"{n}"' for n, _ in fields) + "]")
    lines.append("const WHOLE: PackedStringArray = [" + ", ".join(f'"{n}"' for n in ints) + "]")
    lines.append("")
    for n, i in fields:
        lines.append(f"var {n}: int = 0" if i else f"var {n}: float = 0.0")
    lines += ["", f"func copy_from(o: {cls}) -> void:"]
    lines += [f"\t{n} = o.{n}" for n, _ in fields]
    lines += ["", f"func clone() -> {cls}:", f"\tvar o := {cls}.new()", "\to.copy_from(self)", "\treturn o"]
    lines += ["", "func put(stream: StreamPeerBuffer) -> void:"]
    lines += [(f"\tstream.put_u32({n} & 0xFFFFFFFF)" if i else f"\tstream.put_float({n})") for n, i in fields]
    lines += ["", "func take(stream: StreamPeerBuffer) -> void:"]
    lines += [(f"\t{n} = stream.get_u32()" if i else f"\t{n} = stream.get_float()") for n, i in fields]
    extra = os.path.join(HERE, "types_extra", file + ".gd")
    if os.path.exists(extra):
        lines += ["", open(extra).read().rstrip()]
    open(os.path.join(OUT, file + ".gd"), "w").write("\n".join(lines) + "\n")
    print(cls, len(fields), "fields")
