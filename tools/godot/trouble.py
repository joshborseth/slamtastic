#!/usr/bin/env python3
"""What happens when people come late, when lines break and when programs die: a real server and real clients with the menus and the real scene of a match, each a program of
its own, without a screen (godot/tests/net/guest.gd), over UDP and over WebSocket.

  tools/godot/trouble.py [--web|--udp] [--only name,name] [--list]      each scene under both kinds of line, several at a time
  SERVER="path/to/slamtastic-server" tools/godot/trouble.py             with the server of a build instead of the one from source

What every program said is in ~/.cache/slamtastic-godot/trouble/<scene>_<line>/. Every program it starts is ended when it ends."""
import argparse, concurrent.futures, json, os, random, selectors, shlex, shutil, signal, socket, struct, subprocess, sys, threading, time

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "godot")
GODOT = os.environ.get("GODOT", "godot")
OUT = os.path.expanduser(os.environ.get("OUT", "~/.cache/slamtastic-godot/trouble"))
LOST = "The connection to the server was lost."


class Wrong(Exception):
    pass


def free_port():
    """A port nobody has, for both kinds of line, below those that the system gives to whoever connects."""
    while True:
        port = random.randint(12000, 32000)
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as u, socket.socket() as t:
                u.bind(("127.0.0.1", port))
                t.bind(("127.0.0.1", port))
                return port
        except OSError:
            pass


class Line(threading.Thread):
    """Somebody's cable: carries UDP and TCP to the server. `hole` swallows everything without a word, `cut` ends what is connected."""

    def __init__(self, to):
        super().__init__(daemon=True)
        self.to, self.port, self.hole, self.done = ("127.0.0.1", to), free_port(), False, False
        self.udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.udp.bind(("127.0.0.1", self.port))
        self.tcp = socket.create_server(("127.0.0.1", self.port))
        self.sel = selectors.DefaultSelector()
        self.sel.register(self.udp, selectors.EVENT_READ, self._up)
        self.sel.register(self.tcp, selectors.EVENT_READ, self._accept)
        self.ways, self.pairs = {}, {}
        self.start()

    def _up(self, _):
        b, who = self.udp.recvfrom(65536)
        if who not in self.ways:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.connect(self.to)
            self.ways[who] = s
            self.sel.register(s, selectors.EVENT_READ, lambda s: self._down(s, who))
        if not self.hole:
            self.ways[who].send(b)

    def _down(self, s, who):
        b = s.recv(65536)
        if not self.hole:
            self.udp.sendto(b, who)

    def _accept(self, _):
        a, _ = self.tcp.accept()
        if self.hole:
            return a.close()
        try:
            b = socket.create_connection(self.to)
        except OSError:
            return a.close()
        for x, y in ((a, b), (b, a)):
            x.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            self.pairs[x] = y
            self.sel.register(x, selectors.EVENT_READ, self._pass)

    def _pass(self, s):
        try:
            b = s.recv(65536)
        except OSError:
            b = b""
        if b and not self.hole:
            try:
                self.pairs[s].sendall(b)
            except OSError:
                b = b""
        if not b:
            self._end(s)

    def _end(self, s):
        other = self.pairs.pop(s, None)
        for x in (s, other):
            if x is not None:
                self.pairs.pop(x, None)
                try:
                    self.sel.unregister(x)
                except (KeyError, ValueError):
                    pass
                x.close()

    def run(self):
        while not self.done:
            for key, _ in self.sel.select(0.05):
                try:
                    key.data(key.fileobj)
                except OSError:
                    pass


class Scene:
    """One story: its programs, its lines, and what they say."""

    def __init__(self, name, web):
        self.name, self.web, self.procs, self.lines = name, web, [], []
        self.dir = os.path.join(OUT, "%s_%s" % (name, "web" if web else "udp"))
        shutil.rmtree(self.dir, ignore_errors=True)
        os.makedirs(self.dir)
        self.notes = []

    def run(self, what, command):
        log = open(os.path.join(self.dir, what + ".log"), "w")
        p = subprocess.Popen(["timeout", "-k", "2", "170"] + command, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
        p.what = what
        self.procs.append(p)
        return p

    def server(self, *more, mode="tdm", books=False):
        """With `books` it keeps the books of every game itself, and says TALLY right or wrong at the end (tests/net/tally_server.gd). The server of a build cannot."""
        self.port = free_port()
        start = shlex.split(os.environ["SERVER"]) if "SERVER" in os.environ else [GODOT, "--headless", "--path", "."] + ["res://tests/net/tally_server.tscn"] * books
        p = self.run("server", start + ["--", "--server", "--port", str(self.port), "--mode", mode, "--best", "1", "--ready", "one", *more])
        self.until(lambda: "server on port" in self.said("server"), 40, "the server is up")
        return p

    def said(self, what):
        with open(os.path.join(self.dir, what + ".log"), errors="replace") as f:
            return f.read()

    def guest(self, name):
        return Guest(self, name)

    def line(self):
        l = Line(self.port)
        self.lines.append(l)
        return l

    def address(self, port=None):
        return ("ws://127.0.0.1:%d" if self.web else "127.0.0.1:%d") % (port or self.port)

    def until(self, what, seconds, words):
        till = time.time() + seconds
        while time.time() < till:
            if what():
                return
            time.sleep(0.15)
        raise Wrong("not in %d s: %s" % (seconds, words))

    def ok(self, cond, words):
        if not cond:
            raise Wrong(words)

    def note(self, words):
        self.notes.append(words)

    def close(self):
        for p in self.procs:
            for s in (signal.SIGCONT, signal.SIGKILL):
                try:
                    os.killpg(p.pid, s)
                except ProcessLookupError:
                    pass
            p.wait()
        for l in self.lines:
            l.done = True

    def errors(self):
        out = []
        for p in self.procs:
            lines = self.said(p.what).split("\n")
            out += ["%s: %s %s" % (p.what, l, lines[i + 1].strip() if i + 1 < len(lines) else "") for i, l in enumerate(lines)
                    if ("SCRIPT ERROR" in l or "Parse Error" in l or l.startswith("ERROR") or "crashed" in l or "signal 11" in l) and " at exit" not in l]
        return out


class Guest:
    def __init__(self, scene, name):
        self.scene, self.name, self.ear = scene, name, free_port()
        self.p = scene.run(name, [GODOT, "--headless", "--path", ".", "res://tests/net/guest.tscn", "--", "--robot", "--ear", str(self.ear), "--name", name,
                                  "--settings=" + os.path.join(scene.dir, name + ".cfg")])
        self.s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.s.connect(("127.0.0.1", self.ear))
        scene.until(lambda: "GUEST is here" in scene.said(name), 40, "%s is there" % name)

    def say(self, words, seconds=20.0):
        """Tells it something, and hears how it is. None if it does not answer: it hangs, or is gone."""
        self.s.settimeout(0.2)
        try:
            while True:
                self.s.recv(65536)
        except OSError:
            pass
        self.s.settimeout(seconds)
        try:
            self.s.send(words.encode())
            return json.loads(self.s.recv(65536))
        except OSError:
            return None

    def how(self):
        h = self.say("how")
        if h is None:
            raise Wrong("%s does not answer" % self.name)
        return h

    def until(self, what, seconds, words):
        last = {}

        def true():
            last.clear()
            last.update(self.how())
            return what(last)
        try:
            self.scene.until(true, seconds, words)
        except Wrong as w:
            raise Wrong("%s: %s; %s" % (self.name, w, last))
        return dict(last)

    def plays(self, seconds=60):
        """In a match, with the server taking its moves."""
        h = self.until(lambda h: h["at"] == "match" and h.get("steps", 0) > 30 and not h["stuck"], seconds, "in the match")
        return self.until(lambda g: g.get("ack", 0) > h["ack"] + 20 and g["active"] == 1, 15, "the server takes the moves")

    def home(self, why, seconds):
        """Back in the menu, told why, with nothing left of the match, and alive."""
        began = time.time()
        h = self.until(lambda h: h["at"] == "home" and h["page"] == "Ask", seconds, "back in the menu, and told why")
        self.scene.ok(why in h["told"][-1], "%s was told “%s” and not “%s”" % (self.name, h["told"][-1], why))
        h = self.until(lambda h: h["listeners"] == 0, 10, "the scene of the match is gone")
        self.scene.ok(h["people"] == [] and h["phase"] == "", "%s still has a lobby: %s" % (self.name, h))
        self.scene.note("%s was home after %.1f s" % (self.name, time.time() - began))
        return h

    def kill(self, s=signal.SIGKILL):
        # Not `timeout` around it, which would pass most of them on, but never this one.
        for pid in subprocess.run(["pgrep", "-P", str(self.p.pid)], capture_output=True, text=True).stdout.split():
            os.kill(int(pid), s)


def kill(p, s=signal.SIGKILL):
    Guest.kill(type("It", (), {"p": p}), s)


def both_in(s, line_for_ben=True, *more, mode="tdm", books=False):
    """Ada starts a match on a server of its own, and Ben comes into it when it is running, over a line that can break."""
    server = s.server(*more, mode=mode, books=books)
    ada, ben = s.guest("Ada"), s.guest("Ben")
    ada.say("join " + s.address())
    ada.until(lambda h: h["at"] == "lobby", 20, "in the lobby")
    ada.say("ready")
    ada.plays()
    line = s.line()
    ben.say("join " + s.address(line.port))
    ben.plays()
    return server, ada, ben, line


# ---- The scenes ----

def late(s):
    """Somebody joins a match that is running, takes the seat of a bot, plays to the end and sees the same result."""
    _, ada, ben, _ = both_in(s, True, "--limit", "12")
    h = ben.how()
    s.ok(h["way"] == ["home", "joining", "loading", "match"], "Ben came by %s" % h["way"])
    s.ok(h["seats"] == 8 and h["bodies"] == 8, "eight seats: %s" % h)
    s.ok(h["names"][h["seat"]] == "Ben" and sorted(h["people"]) == ["Ada", "Ben"], "Ben has a seat: %s" % h)
    a = ada.until(lambda h: h["names"].count("Ben") == 1, 10, "Ada sees that Ben is there")
    s.ok(a["names"].index("Ben") == h["seat"], "in the same seat")
    a = ada.until(lambda h: h["at"] == "results", 110, "the end")
    b = ben.until(lambda h: h["at"] == "results", 10, "the same end")
    s.ok(a["result"] == b["result"] and max(a["result"]) == 12, "%s and %s" % (a["result"], b["result"]))
    s.note("it ended %d:%d" % tuple(a["result"]))


def at_the_end(s):
    """Somebody joins while the others look at the results: they get an answer, and the next lobby."""
    s.server("--limit", "1")
    ada, ben = s.guest("Ada"), s.guest("Ben")
    ada.say("join " + s.address())
    ada.until(lambda h: h["at"] == "lobby", 20, "in the lobby")
    ada.say("ready")
    ada.until(lambda h: h["at"] == "results", 90, "the end")
    ben.say("join " + s.address())
    h = ben.until(lambda h: "Ben" in h["people"], 10, "Ben is in")
    s.ok(h["at"] == "joining" and h["page"] == "Wait", "who is told to wait: %s" % h)
    ben.until(lambda h: h["at"] == "lobby", 40, "the next lobby")
    ada.say("leave")
    ben.until(lambda h: h["people"] == ["Ben"] and h["host"], 10, "Ben is the host")


def torn(s):
    """A cable is pulled in the middle of a match: home with a word, a bot in the seat, and back again on the same side."""
    _, ada, ben, line = both_in(s)
    seat, team = ben.how()["seat"], ben.how()["team"]
    line.hole = True
    ben.until(lambda h: h.get("stuck"), 5, "nothing gets through")
    ben.home(LOST, 20)
    a = ada.until(lambda h: h["people"] == ["Ada"], 20, "the server knows it")
    s.ok(a["at"] == "match" and a["seats"] == 8 and a["bodies"] == 8, "a bot has the seat, and the match goes on: %s" % a)
    line.hole = False
    ben.say("join " + s.address(line.port))
    h = ben.plays()
    s.ok(h["team"] == team, "on the side where Ben was (%d, seat %d): %s" % (team, seat, h))
    ada.plays()


def rejoined(s):
    """A cable is pulled in the middle of a match. One press on the notice and Ben is back in the old place, plays on, and is in the table once, as everybody sees it."""
    _, ada, ben, line = both_in(s, True, "--limit", "22", books=True)
    had = ben.until(lambda h: sum(h.get("mine", [0])) > 0, 60, "Ben has done something")
    line.hole = True
    had = ben.until(lambda h: h.get("stuck"), 5, "nothing gets through")
    ben.home(LOST, 20)
    ada.until(lambda h: h["people"] == ["Ada"], 20, "the server knows it")
    line.hole = False
    # Ben reads it first. The bot has come in by then, and does something.
    time.sleep(8)
    h = ben.say("rejoin")
    s.ok(h["at"] == "joining", "one press, and Ben is on the way: %s" % h)
    h = ben.plays()
    s.ok(h["team"] == had["team"] and h["seat"] == had["seat"], "in the same seat: %s and %s" % (had["seat"], h["seat"]))
    s.ok(all(now >= then for now, then in zip(h["mine"], had["mine"])), "with the numbers from before: %s and %s" % (had["mine"], h["mine"]))
    a = ada.until(lambda h: h["at"] == "results", 110, "the end")
    b = ben.until(lambda h: h["at"] == "results", 10, "the same end")
    s.ok(a["players"] == b["players"], "the same table: %s and %s" % (a["players"], b["players"]))
    bens = [p for p in a["players"] if p["name"].startswith("Ben")]
    s.ok(len(bens) == 1 and not bens[0]["left"] and bens[0]["id"] == b["id"], "Ben is in it once: %s" % bens)
    s.ok(bens[0]["deaths"] >= h["mine"][1] and bens[0]["damage"] >= h["mine"][4], "with everything: %s and %s" % (h["mine"], bens[0]))
    if "SERVER" not in os.environ:
        s.until(lambda: "TALLY" in s.said("server"), 5, "the server has looked at its books")
        s.ok("TALLY right" in s.said("server"), "the table is %s" % s.said("server")[s.said("server").find("TALLY"):][:900])
    s.note("%d bots stood in, it ended %d:%d" % (len([p for p in a["players"] if p["bot"] and p["left"]]), *a["result"]))


def torn_short(s):
    """Nothing gets through for four seconds. Nobody is sent away."""
    _, ada, ben, line = both_in(s)
    line.hole = not s.web
    if s.web:
        # A byte lost from the middle of a stream is a broken stream, so here the program stands still instead.
        ben.kill(signal.SIGSTOP)
    time.sleep(4)
    line.hole = False
    ben.kill(signal.SIGCONT)
    time.sleep(1)
    h = ben.plays()
    s.ok(h["way"] == ["home", "joining", "loading", "match"], "Ben stayed: %s" % h["way"])
    s.ok(sorted(ada.how()["people"]) == ["Ada", "Ben"], "and was not sent away")


def asleep(s):
    """A client stands still for longer than anybody waits, and wakes up again."""
    _, ada, ben, _ = both_in(s)
    ben.kill(signal.SIGSTOP)
    ada.until(lambda h: h["people"] == ["Ada"], 25, "the server gives Ben's seat to a bot")
    ben.kill(signal.SIGCONT)
    ben.home(LOST, 20)
    ada.plays()


def crashed(s):
    """A client dies. The others play on."""
    _, ada, ben, _ = both_in(s)
    ben.kill()
    began = time.time()
    a = ada.until(lambda h: h["people"] == ["Ada"], 25, "the server knows it")
    s.note("the server knew after %.1f s" % (time.time() - began))
    s.ok(a["seats"] == 8 and a["bodies"] == 8, "a bot has the seat: %s" % a)
    ada.plays()


def dead_server(s):
    """The server dies in the middle of a match."""
    server, ada, ben, _ = both_in(s)
    kill(server)
    ada.home(LOST, 20)
    ben.home(LOST, 20)
    ada.say("join " + s.address())
    ada.home("Could not reach", 20)


def frozen_server(s):
    """The server stands still for ever."""
    server, ada, ben, _ = both_in(s)
    kill(server, signal.SIGSTOP)
    ada.home(LOST, 20)
    ben.home(LOST, 20)


def dead_while_loading(s):
    """The server dies while somebody loads the map."""
    server = s.server()
    ada = s.guest("Ada")
    ada.say("join " + s.address())
    ada.until(lambda h: h["at"] == "lobby", 20, "in the lobby")
    ada.say("ready")
    ada.until(lambda h: h["at"] == "loading", 20, "loading")
    kill(server)
    # Whoever loads is given more time, for a slow machine says nothing meanwhile.
    ada.home(LOST, 45)


def host_goes(s, how="leave"):
    """Somebody hosts from the menus, and leaves in the middle of the match."""
    s.port = free_port()
    ada, ben = s.guest("Ada"), s.guest("Ben")
    ada.say("host %d" % s.port)
    ada.until(lambda h: h["at"] == "lobby", 20, "a lobby")
    ben.say("join " + s.address())
    ben.until(lambda h: h["at"] == "lobby", 20, "in it")
    ada.say("start")
    ada.plays()
    ben.plays()
    if how == "kill":
        ada.kill()
        return ben.home(LOST, 20)
    ada.say(how, 2.0)
    ben.home("The host has left, so the game is over.", 5)
    if how == "quit":
        s.until(lambda: ada.p.poll() is not None, 10, "the program of the host ends")
        return s.ok(ada.p.returncode == 0, "the host's program left with %s" % ada.p.returncode)
    h = ada.until(lambda h: h["at"] == "home", 5, "the host is home")
    s.ok(h["page"] == "Home" and h["told"] == [], "without a word: %s" % h)
    # And once more, with the other one as the host.
    time.sleep(1.5)
    ben.say("host %d" % s.port)
    ben.until(lambda h: h["at"] == "lobby", 20, "a lobby of their own")
    ada.say("join " + s.address())
    ada.until(lambda h: sorted(h["people"]) == ["Ada", "Ben"], 20, "both in it")


def host_quits(s):
    """The host closes the window."""
    host_goes(s, "quit")


def host_dies(s):
    """The program of the host dies."""
    host_goes(s, "kill")


def next_host(s):
    """The host of a server without a window leaves: the match goes on, and the next one is the host."""
    _, ada, ben, _ = both_in(s)
    s.ok(ada.how()["host"] and not ben.how()["host"], "Ada is the host")
    ada.say("leave")
    h = ben.until(lambda h: h["host"] and h["people"] == ["Ben"], 10, "Ben is the host")
    s.ok(h["at"] == "match", "and still in the match")
    ben.plays()
    ben.say("stop")
    ben.until(lambda h: h["at"] == "lobby", 10, "who can break the match off")
    ben.say("leave")
    s.until(lambda: "Ben left." in s.said("server"), 10, "everybody has left")
    # The server is there for the next ones.
    ada.say("join " + s.address())
    ada.until(lambda h: h["at"] == "lobby" and h["host"], 10, "Ada is back")


def other_version(s):
    """Somebody with another version is told so."""
    s.server()
    ada = s.guest("Ada")
    ada.say("version 0.0.9")
    ada.say("join " + s.address())
    ada.home("This server runs another version of the game", 15)
    s.ok("port" not in ada.how()["told"][-1], "and nothing about ports: %s" % ada.how()["told"])


SCENES = [late, at_the_end, torn, rejoined, torn_short, asleep, crashed, dead_server, frozen_server, dead_while_loading, host_goes, host_quits, host_dies, next_host, other_version]


def play(job):
    scene, web = job
    s = Scene(scene.__name__, web)
    began, wrong = time.time(), ""
    try:
        scene(s)
    except Wrong as w:
        wrong = str(w)
    finally:
        s.close()
    bad = s.errors()
    took = "%s over %s (%.0f s)" % (scene.__name__, "WebSocket" if web else "UDP", time.time() - began)
    print("%s  %s%s" % ("FAIL" if wrong or bad else "ok  ", took, ": " + "; ".join(s.notes) if s.notes else ""), *(["      " + x for x in [wrong] + bad[:6] if x]), sep="\n", flush=True)
    return not (wrong or bad)


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--web", action="store_true")
    a.add_argument("--udp", action="store_true")
    a.add_argument("--only", default="")
    a.add_argument("--list", action="store_true")
    a.add_argument("--many", type=int, default=4, help="how many scenes at a time; each has up to three programs")
    o = a.parse_args()
    if o.list:
        return print(*("%-20s %s" % (x.__name__, x.__doc__.split("\n")[0]) for x in SCENES), sep="\n")
    only = [x for x in o.only.split(",") if x]
    lines = [False] * (o.udp or not o.web) + [True] * (o.web or not o.udp)
    jobs = [(x, web) for x in SCENES if not only or x.__name__ in only for web in lines]
    with concurrent.futures.ThreadPoolExecutor(o.many) as pool:
        done = list(pool.map(play, jobs))
    print("%d of %d as they should be" % (sum(done), len(done)))
    sys.exit(0 if done and all(done) else 1)


if __name__ == "__main__":
    main()
