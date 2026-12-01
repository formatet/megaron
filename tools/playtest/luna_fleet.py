#!/usr/bin/env python3
"""Run isolated, bounded Haiku CLI rounds for six players in one configured world.

The world, server, pacing and daily compute cap live in ROOT/fleet.json
(2026-12-01: the fleet moved to its own local world, tools/aiworld.sh).
Every round records its token usage and API-equivalent cost in usage.json;
`status` sums today's spend and `run` starts no round once the cap is reached.
"""
import argparse
import datetime
import secrets
from concurrent.futures import ThreadPoolExecutor
import fcntl
import json
import os
from pathlib import Path
import signal
import subprocess
import threading
import time
import urllib.request

from luna_command import atomic_json, refresh_config

HERE = Path(__file__).resolve().parent
ROOT = Path.home() / ".local/state/megaron-luna"
PLAYERS = ("hephaistos", "talthybios", "pheidon", "damon", "kleio", "lykon", "nausikaa")
MODEL = "claude-haiku-5-5"
# One Sonnet player beside the Haiku fleet (Timothy 2026-12-01): does the stronger model get further?
MODELS = {"nausikaa": "claude-sonnet-5-5"}
DEFAULTS = {"server": "http://localhost:8096", "world": "", "round_gap_ticks": 30, "daily_cap_usd": 20.0}


def fleet_config():
    path = ROOT / "fleet.json"
    cfg = dict(DEFAULTS, **(json.loads(path.read_text()) if path.exists() else {}))
    cfg["server"] = cfg["server"].rstrip("/")
    return cfg


def api(method, url, body=None, token=None):
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json"})
    if token:
        req.add_header("Authorization", "Bearer " + token)
    with urllib.request.urlopen(req, timeout=20) as response:
        raw = response.read()
    return json.loads(raw) if raw else {}


def day_start():
    now = datetime.datetime.now().astimezone()
    return now.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()


def spend_since(since):
    """API-equivalent USD and tokens of every round finished since `since` (epoch)."""
    total = {"usd": 0.0, "rounds": 0, "input_tokens": 0, "cache_read_input_tokens": 0,
             "cache_creation_input_tokens": 0, "output_tokens": 0}
    for usage_file in ROOT.glob("*/rounds/*/usage.json"):
        try:
            u = json.loads(usage_file.read_text())
        except ValueError:
            continue
        if u.get("finished", 0) < since:
            continue
        total["usd"] += float(u.get("total_cost_usd") or 0)
        total["rounds"] += 1
        for key in ("input_tokens", "cache_read_input_tokens", "cache_creation_input_tokens", "output_tokens"):
            total[key] += int((u.get("usage") or {}).get(key) or 0)
    total["usd"] = round(total["usd"], 4)
    return total
stop = threading.Event()
children = {}


def current_tick():
    cfg = fleet_config()
    world = api("GET", cfg["server"] + "/api/v1/worlds/" + cfg["world"])
    if world.get("id") != cfg["world"]:
        raise RuntimeError("Configured world no longer exists; stop rather than rejoin")
    return int(world["current_tick"])


def register():
    """Create each missing player in the configured world: register + join + config."""
    cfg = fleet_config()
    for name in PLAYERS:
        dest = ROOT / name / "config.json"
        if dest.exists():
            continue
        dest.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        password = secrets.token_urlsafe(18)
        tokens = api("POST", cfg["server"] + "/api/v1/auth/register",
                     {"username": name, "email": name + "@aifleet.local", "password": password})
        api("POST", cfg["server"] + "/api/v1/worlds/" + cfg["world"] + "/join", {}, tokens["access_token"])
        atomic_json(dest, {"server": cfg["server"], "world_id": cfg["world"], "username": name,
                           "password": password, "token": tokens["access_token"],
                           "refresh_token": tokens["refresh_token"]})
        print(json.dumps({"registered": name}), flush=True)


def setup():
    ROOT.mkdir(parents=True, exist_ok=True, mode=0o700)
    for name in PLAYERS:
        profile = ROOT / name
        profile.mkdir(exist_ok=True, mode=0o700)
        (profile / "rounds").mkdir(exist_ok=True, mode=0o700)
        cfg = json.loads((profile / "config.json").read_text())
        assert cfg["world_id"] == fleet_config()["world"], name + " belongs to another world"
        # Only this player's working directory enters this player's context.
        kx = profile / "kx"
        kx.write_text("#!/usr/bin/env python3\nimport sys\nfrom pathlib import Path\nsys.path.insert(0," + repr(str(HERE)) + ")\nfrom luna_command import main\nmain(Path(__file__).resolve().parent)\n")
        kx.chmod(0o700)
        (profile / "AGENTS.md").write_text("Only play this Wanax via ./kx. Never inspect configs, other directories, databases or project source. Do not alter any files or run external tools. The final response is saved automatically.\n")


def run_round(name):
    with (ROOT / name / "round.lock").open("a") as guard:
        try:
            fcntl.flock(guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return {"player": name, "state": "already_running"}
        return _run_round(name)


def _run_round(name):
    profile = ROOT / name
    status_file = profile / "status.json"
    old = json.loads(status_file.read_text()) if status_file.exists() else {}
    number = int(old.get("round", 0)) + 1
    begin_tick = current_tick()
    round_dir = profile / "rounds" / f"{number:05d}"
    round_dir.mkdir(mode=0o700)
    gap = int(fleet_config()["round_gap_ticks"])
    base = dict(player=name, round=number, begin_tick=begin_tick, next_tick=begin_tick + gap,
                state="running", model=MODELS.get(name, MODEL), started=time.time())
    atomic_json(status_file, base)
    try:
        refresh_config(profile / "config.json")
        note_path = profile / "last-summary.md"
        note = note_path.read_text()[-8000:] if note_path.exists() else "First independent round: inspect your own realm; do not assume others' locations."
        prompt = (HERE / "luna_prompt.md").read_text() + f"\nYour player account: {name}. Current game day at start: {begin_tick}.\nYour own previous state card:\n{note}\n"
        # Claude Haiku plays (Timothy 2026-10-21) so Codex quota goes to development.
        # json output carries the final text plus usage and cost (compute log, 2026-12-01).
        command = ["claude", "-p", "--model", MODELS.get(name, MODEL), "--permission-mode", "dontAsk",
                   "--allowedTools", "Bash(./kx:*)", "--strict-mcp-config", "--no-session-persistence",
                   "--output-format", "json"]
        env = dict(os.environ, MEGARON_LUNA_ROUND=str(round_dir))
        # No API-key billing or inherited player identity for this workload.
        for key in ("ANTHROPIC_API_KEY", "OPENAI_API_KEY", "CODEX_API_KEY", "POLEIA_CONFIG", "POLEIA_TOKEN", "POLEIA_SERVER"):
            env.pop(key, None)
        with (round_dir / "result.json").open("w") as out, (round_dir / "stderr.txt").open("w") as err:
            proc = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=out, stderr=err,
                                    text=True, env=env, cwd=profile, start_new_session=True)
            children[name] = proc
            try:
                proc.communicate(prompt, timeout=480)
                code = proc.returncode
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGTERM)
                try:
                    proc.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    os.killpg(proc.pid, signal.SIGKILL)
                    proc.wait()
                code = 124
            finally:
                children.pop(name, None)
        summary = round_dir / "summary.md"
        record_usage(round_dir, summary)
        audit = round_dir / "commands.jsonl"
        rows = [json.loads(l) for l in audit.read_text().splitlines()] if audit.exists() else []
        if code == 0 and summary.exists() and any(row["code"] == 0 for row in rows):
            note_path.write_text(summary.read_text()[-8000:])
            base.update(state="waiting", exit_code=code, commands=len(rows),
                        successful_commands=sum(r["code"] == 0 for r in rows), failures=0)
        else:
            base.update(state="error", exit_code=code, commands=len(rows), failures=old.get("failures", 0) + 1)
        base["finished"] = time.time()
    except Exception as exc:
        base.update(state="error", error=type(exc).__name__, failures=old.get("failures", 0) + 1,
                    finished=time.time())
    # A completed round doesn't immediately trigger another after a slow call.
    try:
        base["next_tick"] = current_tick() + (4 * gap if base.get("failures", 0) >= 3 else gap)
    except Exception:
        pass
    atomic_json(status_file, base)
    print(json.dumps(base), flush=True)
    return base


def record_usage(round_dir, summary):
    """Split claude's json result into summary.md (the player's memory) and usage.json."""
    try:
        result = json.loads((round_dir / "result.json").read_text())
    except (OSError, ValueError):
        return
    if isinstance(result, list):  # claude -p json is the event list; the last "result" event holds usage
        result = next((e for e in reversed(result) if isinstance(e, dict) and e.get("type") == "result"), {})
    summary.write_text(result.get("result") or "")
    atomic_json(round_dir / "usage.json", {
        "finished": time.time(), "model": MODELS.get(round_dir.parent.parent.name, MODEL), "total_cost_usd": result.get("total_cost_usd"),
        "usage": result.get("usage"), "num_turns": result.get("num_turns"),
        "duration_ms": result.get("duration_ms"), "is_error": result.get("is_error")})


def run():
    with (ROOT / "fleet.lock").open("a") as guard:
        fcntl.flock(guard, fcntl.LOCK_EX | fcntl.LOCK_NB)
        signal.signal(signal.SIGTERM, lambda *_: stop.set())
        signal.signal(signal.SIGINT, lambda *_: stop.set())
        futures = {}
        with ThreadPoolExecutor(max_workers=2) as pool:
            while not stop.is_set():
                try:
                    cap = float(fleet_config()["daily_cap_usd"])
                    if spend_since(day_start())["usd"] >= cap:
                        # The day's compute is spent: finish running rounds, start none.
                        stop.wait(60)
                        continue
                    tick = current_tick()
                    for name in PLAYERS:
                        if name in futures:
                            if not futures[name].done():
                                continue
                            futures.pop(name).result()
                        path = ROOT / name / "status.json"
                        state = json.loads(path.read_text()) if path.exists() else {}
                        if tick >= state.get("next_tick", -1):
                            futures[name] = pool.submit(run_round, name)
                except Exception as exc:
                    print(json.dumps({"fleet_error": type(exc).__name__}), flush=True)
                stop.wait(5)
            for proc in list(children.values()):
                try:
                    os.killpg(proc.pid, signal.SIGTERM)
                except ProcessLookupError:
                    pass


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=("register", "setup", "run", "once", "status"))
    parser.add_argument("player", choices=PLAYERS, nargs="?")
    args = parser.parse_args()
    if args.command == "register":
        register()
    elif args.command == "setup":
        setup()
    elif args.command == "run":
        run()
    elif args.command == "once":
        if not args.player:
            parser.error("once needs one player")
        run_round(args.player)
    else:
        cfg = fleet_config()
        today = spend_since(day_start())
        print(json.dumps({"world": cfg["world"], "server": cfg["server"], "today": today,
                          "daily_cap_usd": cfg["daily_cap_usd"], "capped": today["usd"] >= float(cfg["daily_cap_usd"])}))
        for name in PLAYERS:
            path = ROOT / name / "status.json"
            print(json.dumps(json.loads(path.read_text())) if path.exists() else json.dumps({"player": name, "state": "not_started"}))


if __name__ == "__main__":
    main()
