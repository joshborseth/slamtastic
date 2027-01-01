class_name Hud
extends CanvasLayer
## What lies over the picture during a match: client/hud.ts, and what client/match/calls.ts and medals.ts tell it. It reads the `MatchView` every frame and listens to what happens,
## and asks neither the network nor the rules. Quiet on purpose: it shows what decides the fight and nothing else, and nothing shakes.
##
## Settings it knows: `look/ours`, `look/theirs`, `hud/stats` and `hud/net`, and, as long as no menu has them, what they are without one: `hud/size` 0.8 to 1.3, `hud/edge` room around it as a part
## of the height, `hud/fade` 0.3 to 1, `hud/map_turns`, `hud/cross` (a code, see cross.gd) and `look/dim_flashes`.

## Why a round ended, by the numbers of the rules. shared/modes.ts.
const ENDED: PackedStringArray = ["", "Team eliminated", "Bomb defused", "Bomb exploded", "Time ran out", "Both zones captured"]
## Two kills within so many seconds belong together.
const CHAIN := 4.5
const SITE := "AB"

var view: MatchView
var frame := HudFrame.new()
var news := HudRadar.News.new()
var sights: HudSights
var marks: HudMarks
var top: HudTop
var body: HudBody
var ticker: HudTicker
var words: HudWords
var radar: HudRadar
var board: HudBoard
var _lens: ColorRect
var _stun: ColorRect
## Hides all of it, for a picture without words. The client may set it behind a menu.
var hidden: bool = false

var _size := Vector2.ZERO
var _scale: float = 0.0
var _wish: float = 1.0
var _edge: float = 0.0
var _fade: float = 1.0
var _dim: bool = false
var _stats_on: bool = false
var _net_on: bool = false
# How often we had been put right when that was last looked at, and for how long it still counts as a bad line.
var _put_right: int = 0
var _put_right_till: float = -1.0
var _stats_at: float = 0.0
# How much of it there is to see: gone once the match is over, and what belongs to the living while we are down.
var _live: float = 1.0
var _up: float = 1.0
var _flash: float = 0.0
var _dazed: float = 0.0

# What was said, so that nothing is said twice.
var _met: int = -1
var _was_over: bool = false
var _extra: bool = false
var _sudden: bool = false
var _near: PackedInt32Array = []
var _end: int = -1
var _alone: int = 0
var _assists: int = -1
var _duels: Dictionary = {}
var _last_kill: float = -99.0
var _row: int = 0
var _in_round: int = 0

func _init() -> void:
	layer = 10
	HudInk.prepare()
	_stun = _sheet("res://ui/hud/stun.gdshader")
	_lens = _sheet("res://ui/hud/lens.gdshader")
	marks = HudMarks.new(frame)
	sights = HudSights.new(frame)
	body = HudBody.new(frame, 1.0 / 60.0)
	radar = HudRadar.new(frame, news)
	top = HudTop.new(frame, 1.0 / 30.0)
	ticker = HudTicker.new(frame, 1.0 / 60.0)
	words = HudWords.new(frame, 1.0 / 60.0)
	board = HudBoard.new(frame, HudRadar.new(frame, news))
	for p: Control in [marks, sights, body, radar, board, words, ticker, top]:
		add_child(p)

func _sheet(shader: String) -> ColorRect:
	var r := ColorRect.new()
	var m := ShaderMaterial.new()
	m.shader = load(shader)
	r.material = m
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.set_anchors_preset(Control.PRESET_FULL_RECT)
	r.visible = false
	add_child(r)
	return r

func _ready() -> void:
	# After everything that moves the camera.
	process_priority = 100
	_settings()
	var s := get_node_or_null("/root/Settings")
	if s != null and s.has_signal("changed"):
		s.connect("changed", func(_a: Variant = null, _b: Variant = null) -> void: _settings())

static func setting(key: String, fallback: Variant) -> Variant:
	var tree := Engine.get_main_loop() as SceneTree
	var s: Node = tree.root.get_node_or_null("Settings") if tree != null else null
	if s == null or not s.has_method("value"):
		return fallback
	var v: Variant = s.call("value", key, fallback)
	return v if v != null else fallback

func _settings() -> void:
	_wish = clampf(float(setting("hud/size", 1.0)), 0.7, 1.4)
	_edge = clampf(float(setting("hud/edge", 0.0)), 0.0, 0.15)
	_fade = clampf(float(setting("hud/fade", 1.0)), 0.2, 1.0)
	_dim = bool(setting("look/dim_flashes", false))
	_stats_on = bool(setting("hud/stats", false))
	_net_on = bool(setting("hud/net", false))
	words.stats = ""
	words.line = ""
	_stats_at = -9.0
	radar.turns = bool(setting("hud/map_turns", true))
	sights.cross = HudCross.of(str(setting("hud/cross", "")))
	HudInk.ours = _colour(setting("look/ours", UiKit.OURS), UiKit.OURS)
	HudInk.theirs = _colour(setting("look/theirs", UiKit.THEIRS), UiKit.THEIRS)
	HudKeys.forget()
	_size = Vector2.ZERO

static func _colour(v: Variant, fallback: Color) -> Color:
	if v is Color:
		return v
	return Color.from_string(v, fallback) if v is String else fallback

func attach(to: MatchView) -> void:
	if view != null:
		view.happened.disconnect(_heard)
		view.began.disconnect(_began)
	view = to
	view.happened.connect(_heard)
	view.began.connect(_began)
	_began()

## Another match, or another map: nothing of the last one may be left.
func _began() -> void:
	frame.clear()
	news.clear()
	for p: Object in [sights, marks, top, body, ticker, words]:
		p.call("clear")
	_met = -1
	_was_over = false
	_extra = false
	_sudden = false
	_near = []
	_end = -1
	_alone = 0
	_assists = -1
	_duels.clear()
	_last_kill = -99.0
	_row = 0
	_in_round = 0
	_put_right = 0
	_put_right_till = -1.0
	_live = 1.0
	_up = 1.0
	_flash = 0.0
	frame.read(view, null)
	_draw_plan()

func _draw_plan() -> void:
	var m := view.map
	if m == null or news.plan_of == m or not is_inside_tree():
		return
	news.plan_of = m
	news.plan = null
	var t := await HudPlan.make(self, m)
	if news.plan_of == m:
		news.plan = t

func _input(e: InputEvent) -> void:
	HudKeys.heard(e)

func _process(dt: float) -> void:
	if view == null:
		return
	if view.map != news.plan_of:
		_draw_plan()
	_measure()
	var port := get_viewport()
	frame.read(view, port.get_camera_3d() if port != null else null)
	var f := frame
	var p := f.p
	sights.watch()
	_follow()
	news.pass_by(dt)
	if hidden:
		for c in get_children():
			if c is CanvasItem:
				(c as CanvasItem).visible = false
		return
	var open := InputMap.has_action("scoreboard") and Input.is_action_pressed("scoreboard") and not f.over
	_show(dt, open or force_board)
	# Through the sight, and through a stun.
	var eyes_up := p != null and f.eyes >= 0 and p.alive == 1 and not f.over
	sights.scope = eyes_up and p.ads > 0.9 and p.gun_id() == SlamK.VERDICT
	_lens.visible = sights.scope or warming
	if _lens.visible:
		(_lens.material as ShaderMaterial).set_shader_parameter("size", Vector2(HudInk.W, HudInk.H))
	_flash = lerpf(_flash, 0.0, 1.0 - exp(-dt * 12.0)) if _flash > 0.002 else 0.0
	_dazed = minf(1.0, p.stun_t * 2.0) if eyes_up else 0.0
	_stun.visible = _flash > 0.0 or _dazed > 0.0 or warming
	if _stun.visible:
		var m := _stun.material as ShaderMaterial
		m.set_shader_parameter("flash", minf(0.05, _flash * 0.2) if _dim else _flash)
		m.set_shader_parameter("dazed", _dazed)
		m.set_shader_parameter("time", view.time)
	if (_stats_on or _net_on) and absf(view.time - _stats_at) > 0.5:
		_stats_at = view.time
		if _stats_on:
			words.stats = "%d fps" % roundi(Engine.get_frames_per_second())
		if _net_on:
			_line()

## How good the line is: 0 good, 1 one feels it, 2 bad. By the ping in ms, and by whether we were put right a moment ago and how far.
static func line_is(ping: int, lately: bool, by: float) -> int:
	if ping >= 140 or (lately and by >= 1.0):
		return 2
	return 1 if ping >= 80 or lately else 0

func _line() -> void:
	if view.put_right > _put_right:
		_put_right_till = view.time + 5.0
	_put_right = view.put_right
	words.line = "%d ms" % view.ping
	if view.put_right > 0:
		words.line += "   %d correction%s, last %s" % [view.put_right, "" if view.put_right == 1 else "s", "%d cm" % roundi(view.put_right_by * 100.0) if view.put_right_by < 1.0 else "%.1f m" % view.put_right_by]
	words.line_colour = [HudInk.SOFT, HudInk.FIGHT, HudInk.BAD][line_is(view.ping, view.time < _put_right_till, view.put_right_by)]

## Behind the loading screen: the sheets for the sight and the stun are shown as well, though they have nothing to show. The one of the stun reads the picture, and the room
## for that copy of it, as large as the screen, is made then too.
var warming: bool = false

## Makes every shape the HUD can need on a screen of this size. Nothing, when that was done already.
func prepare() -> void:
	_measure()
	if HudInk.ready_for == HudInk.E:
		return
	HudInk.ready_for = HudInk.E
	for p: HudPart in [marks, sights, body, radar, board.radar, words, ticker, top]:
		p.prepare()

## For the demo and for a menu that shows the board by itself.
var force_board: bool = false

func _show(dt: float, open: bool) -> void:
	var f := frame
	_live = HudInk.part(_live, 0.0 if f.over else 1.0, dt, 9.0)
	_up = HudInk.part(_up, 1.0 if f.alive or f.eyes != view.me else 0.0, dt, 14.0)
	var play := _live * (0.0 if open else 1.0)
	marks.tick(dt, play)
	sights.tick(dt, play)
	body.tick(dt, play * _fade * _up)
	radar.tick(dt, play * _fade)
	words.tick(dt, 0.0 if open else 1.0)
	ticker.tick(dt, 1.0)
	top.tick(dt, _live * _fade)
	board.tick(dt, _live if open else 0.0)

func _measure() -> void:
	var port := get_viewport()
	if port == null:
		return
	var size := port.get_visible_rect().size
	var scale_ := port.get_screen_transform().get_scale().x if port is Window else 1.0
	if scale_ <= 0.0:
		scale_ = 1.0
	if size == _size and is_equal_approx(scale_, _scale):
		return
	_size = size
	_scale = scale_
	HudInk.measure(size, scale_, _wish, _edge)
	HudInk.forget()

# ---- What the score and the clock are worth saying ----

func _follow() -> void:
	var f := frame
	var m := f.m
	# Behind the loading screen nobody has told us yet who attacks.
	if view.time <= 0.0:
		return
	# A round is about to begin, or the match: what it is, and which side is ours now.
	if m.phase == 0 and _met != m.round:
		_met = m.round
		_alone = 0
		_in_round = 0
		_last_kill = -99.0
		_intro()
	elif m.phase != 0 and _met < 0:
		_met = m.round
	if view.me >= 0:
		var n := view.seats[view.me].assists
		if _assists >= 0 and n > _assists:
			ticker.points(25 * (n - _assists), "Assist")
		_assists = n
	if f.over:
		if not _was_over:
			_was_over = true
			var draw := m.winner > 1
			ticker.banner("Draw" if draw else "Victory" if m.winner == f.side else "Defeat", "%d to %d" % [f.us, f.them], 6.0, HudFrame.OPEN if draw else HudFrame.OURS if m.winner == f.side else HudFrame.THEIRS, true)
		return
	_was_over = false
	if m.phase != 1:
		return
	if f.alone > 0 and _alone == 0:
		_alone = f.alone
		ticker.banner("Last one standing", "1 v %d" % f.alone, 2.0)
	if m.mode == SlamK.M_TEAM:
		_race()
	if m.overtime == 1 and not f.rounds:
		if not _extra:
			_extra = true
			ticker.banner("Overtime", "Next kill wins" if m.mode == SlamK.M_TEAM else "First to 10 points", 3.0)
		# Level when the overtime is up as well: play goes on until somebody has done something.
		if not _sudden and m.clock <= 0.0 and f.us == f.them:
			_sudden = true
			ticker.banner("Sudden death", "Next kill wins" if m.mode == SlamK.M_TEAM else "Next point wins", 3.0)

func _intro() -> void:
	var f := frame
	var m := f.m
	var long := maxf(1.2, m.phase_t - 0.25)
	var mine := "You attack" if f.attack else "You defend"
	if not f.rounds:
		ticker.banner(HudTop.mode_name(m.mode), "First to %d" % f.limit, long)
	elif m.overtime == 1:
		# In Control whoever took more in the rounds before attacks again.
		if m.mode == SlamK.M_CTRL and m.took_a != m.took_b:
			mine = "You captured more, so you attack" if f.attack else "They captured more, so you defend"
		ticker.banner("Final round", mine + ". The winner takes the match", long)
	elif f.stake != "":
		ticker.banner("Match point", mine + (". Win this round and the match is yours" if f.stake == "ours" else ". They win the match with this round" if f.stake == "theirs" else ""), long, HudFrame.OURS if f.stake == "ours" else HudFrame.THEIRS if f.stake == "theirs" else HudFrame.OPEN)
	else:
		ticker.banner("Round %d" % (m.round + 1), mine if m.round == 0 else "Sides changed. " + mine, long)

## Team Deathmatch, where every kill moves the score: ten to go, then the last one.
func _race() -> void:
	var f := frame
	var now := PackedInt32Array()
	for n: int in [f.us, f.them]:
		now.append(2 if n >= f.limit - 1 else 1 if f.limit >= 20 and n >= f.limit - 10 else 0)
	# Whoever comes in late hears nothing old.
	if _near.is_empty():
		_near = now
		_end = f.m.zone
	if f.m.zone != _end:
		_end = f.m.zone
		ticker.banner("Sides changed", "The enemy now spawns at the other end", 2.2)
	for i: int in [1, 0]:
		if now[i] <= _near[i]:
			continue
		_near[i] = now[i]
		if f.m.overtime == 1:
			continue
		if now[i] == 2:
			ticker.banner("They need one more" if i == 1 else "One more kill", "Stay alive" if i == 1 else "It wins the match", 2.6, HudFrame.THEIRS if i == 1 else HudFrame.OURS)
		else:
			ticker.banner("They need ten more" if i == 1 else "Ten to go", "", 2.2, HudFrame.THEIRS if i == 1 else HudFrame.OURS)

# ---- What happens ----

func _ours(team: int) -> bool:
	return team == frame.side

func _tone(good: bool) -> int:
	return HudFrame.OURS if good else HudFrame.THEIRS

func _heard(e: SlamEvent) -> void:
	frame.read(view, get_viewport().get_camera_3d() if is_inside_tree() else null)
	var f := frame
	sights.watch()
	news.heard(e, f)
	var me := view.me
	match e.kind:
		SlamK.E_HIT: _hit(e)
		SlamK.E_KILL: _fell(e)
		SlamK.E_SAFE:
			if e.a == f.eyes:
				sights.blocked()
		SlamK.E_DAZE:
			if e.b == f.eyes:
				_flash = maxf(_flash, 0.2 + e.v / 650.0)
		SlamK.E_LIVE:
			ticker.banner(("Attack" if f.attack else "Defend") if f.rounds else "Go", "", 1.0)
		SlamK.E_HOLD:
			if f.m.mode == SlamK.M_ZONE and e.v == 1 and _ours(e.a) and _stands(SlamK.S_HILL, e.b):
				ticker.points(50, "Hill captured")
		SlamK.E_ZONE:
			ticker.banner("New hill", f.places[e.a].name if e.a < f.places.size() else "", 1.8)
		SlamK.E_GRAB:
			if e.a == me:
				ticker.banner("You have the bomb", "Plant at A or B", 2.2)
		SlamK.E_PLANT:
			var good := _ours(f.team_of(e.a))
			_did(e.a, "bomb", "Planted at %s" % SITE[e.b % 2])
			ticker.banner("Bomb planted", "Site %s" % SITE[e.b % 2], 2.2, _tone(good))
			if e.a == me:
				ticker.points(100, "Planted")
		SlamK.E_DEFUSE:
			_did(e.a, "safe", "Defused")
			if e.a == me:
				ticker.points(100, "Defused")
		SlamK.E_CAP:
			var good := _ours(e.a)
			if e.v == 3:
				ticker.banner("%s %s" % [SITE[e.b % 2], "captured" if good else "lost"], "One minute added", 2.2, _tone(good))
			if good and _stands(SlamK.S_CONTROL, e.b):
				ticker.points(50, "Zone captured" if e.v == 3 else "Part of a zone captured")
		SlamK.E_SCORE:
			if f.rounds:
				var good := _ours(e.a)
				ticker.banner("Round won" if good else "Round lost", ENDED[e.v] if e.v < ENDED.size() else "", 3.6, _tone(good))
				if good and _alone > 1 and f.alive:
					ticker.medal("clutch")

## Whether we stand in the `nth` spot of a kind.
func _stands(kind: int, nth: int) -> bool:
	var q := view.mine()
	return q != null and q.alive == 1 and _within(kind, nth, q.x, q.y, q.z)

func _within(kind: int, nth: int, x: float, y: float, z: float) -> bool:
	var list := frame.spots(kind)
	return nth >= 0 and nth < list.size() and HudFrame.in_spot(list[nth], x, y, z)

## Somebody did something for the match: it stands between the kills.
func _did(seat: int, note: String, what: String) -> void:
	var l := HudTicker.Line.new()
	l.by = frame.name_of(seat)
	l.by_ours = _ours(frame.team_of(seat))
	l.who = what
	l.how = -1
	l.note = note
	l.mine = seat == view.me
	ticker.fell(l)

func _hit(e: SlamEvent) -> void:
	var f := frame
	if f.eyes < 0:
		return
	if e.a == f.eyes and e.b != f.eyes:
		if f.team_of(e.b) == f.team_of(e.a):
			sights.friend()
		else:
			sights.hit(e.nx == 2.0, e.ny == 1.0)
	if e.b == f.eyes and e.a != f.eyes and e.a < SlamK.SEATS:
		var by := view.seats[e.a]
		sights.hurt(atan2(-(by.x - f.p.x), -(by.z - f.p.z)), clampf(e.v / 70.0, 0.15, 1.0))

func _fell(e: SlamEvent) -> void:
	var f := frame
	var me := view.me
	var alone := e.a == e.b or e.a >= SlamK.SEATS
	var foe := not alone and f.team_of(e.a) != f.team_of(e.b)
	var head := e.nx == 2.0 and e.v < SlamK.HOW_BLOW
	var l := HudTicker.Line.new()
	l.by = f.name_of(e.a)
	l.by_ours = _ours(f.team_of(e.a))
	l.who = f.name_of(e.b)
	l.who_ours = _ours(f.team_of(e.b))
	l.how = e.v
	l.alone = alone
	l.head = head and not alone
	l.mine = me >= 0 and (e.a == me or e.b == me)
	ticker.fell(l)
	if me < 0:
		return
	if foe and (e.a == me or e.b == me):
		var other := e.b if e.a == me else e.a
		var duel: Vector2i = _duels.get(other, Vector2i.ZERO)
		_duels[other] = duel + (Vector2i(1, 0) if e.a == me else Vector2i(0, 1))
	if e.b == me:
		ticker.hush()
		var by := HudWords.Down.new()
		by.name = l.by
		by.ours = l.by_ours
		by.how = e.v
		by.head = l.head
		by.far = e.nz
		by.duel = _duels.get(e.a, Vector2i.ZERO)
		by.alone = alone
		words.fell(by)
		if f.m.mode == SlamK.M_TEAM and alone:
			ticker.banner("Their point", "Your own death gave them a point", 1.9, HudFrame.THEIRS)
		return
	if e.a != me:
		return
	if not foe:
		ticker.points(-50, "Teammate killed")
		return
	_row = _row + 1 if view.time - _last_kill <= CHAIN else 1
	_last_kill = view.time
	_in_round += 1
	if f.m.mode == SlamK.M_FUSE and f.theirs.size() > 2 and _in_round == f.theirs.size():
		ticker.medal("ace")
	elif _row > 1:
		ticker.medal(["double", "triple", "quad"][mini(_row, 4) - 2])
	ticker.points(125 if _counts(e) else 100, {SlamK.HOW_BLOW: "Melee", SlamK.HOW_FRAG: "Frag"}.get(e.v, "Headshot" if head else "Kill"))

## The rules give a little more for a kill at the hill or at a zone that still stands: one of the two has to be in it.
func _counts(e: SlamEvent) -> bool:
	var m := frame.m
	if m.mode == SlamK.M_ZONE:
		return _within(SlamK.S_HILL, m.zone, e.x, e.y, e.z) or _stands(SlamK.S_HILL, m.zone)
	if m.mode == SlamK.M_CTRL:
		for k in 2:
			if (m.cap_b if k == 1 else m.cap_a) < 1.0 and (_within(SlamK.S_CONTROL, k, e.x, e.y, e.z) or _stands(SlamK.S_CONTROL, k)):
				return true
	return false
