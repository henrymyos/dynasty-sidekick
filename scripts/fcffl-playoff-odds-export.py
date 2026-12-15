"""Export Gridiron's FCFFL playoff-odds run to fcffl-playoff-odds/data.json for the /fcffl-playoff-odds page.

Runs Gridiron's own model (~/Documents/Fantasy/playoffs-2026/sim.py, seeded, so the same data.json gives the
same numbers) and dumps its results plus every team's projected lineups. It also rewrites Gridiron's
HTML report and results.json, with identical content for unchanged data.

Refresh: cd ~/Documents/Fantasy/playoffs-2026-fcffl && python3 pull.py && python3 calib.py   (new Sleeper data)
         python3 scripts/fcffl-playoff-odds-export.py [--as-of "Mon Dec 21"]                (from the repo root)
Then commit fcffl-playoff-odds/data.json. Week-14 notes and the injury chances (AV in sim.py) are Gridiron's judgment.
"""
import json, os, sys, argparse

ap = argparse.ArgumentParser()
ap.add_argument("--sim-dir", default=os.path.expanduser("~/Documents/Fantasy/playoffs-2026-fcffl"))
ap.add_argument("--as-of", default="Tue Dec 15, 2026 (Arizona), week 14 final")
ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "fcffl-playoff-odds", "data.json"))
args = ap.parse_args()
out = os.path.abspath(args.out)

os.chdir(args.sim_dir)
sys.path.insert(0, args.sim_dir)
ns = {"__name__": "sim"}
exec(compile(open("sim.py").read(), "sim.py", "exec"), ns)

NAME, TEAM, S, SEED, K = ns["NAME"], ns["TEAM"], ns["S"], ns["SEED"], ns["K"]
base, sens, amer = ns["base"], ns["sens"], ns["amer"]
R, D, roster, unc, optimal = ns["R"], ns["D"], ns["roster"], ns["unc"], ns["optimal"]
r1 = lambda x: round(x, 1)
r4 = lambda x: round(x, 4)


def week_lineup(rid, wi):
    # same rule as Gridiron's report: players at 50%+ to suit up are in the lineup
    playing = frozenset(p["n"] for p in unc[rid] if p["av"][wi] >= .5)
    lu = optimal(rid, wi, playing)
    used = {x[1]["n"] for x in lu if x[1]}
    starters = [dict(slot=s, n=p["n"] if p else None, pos=p["pos"] if p else None, tm=p["tm"] if p else None,
                     pts=r1(q * K), av=p["av"][wi] if p else 1) for s, p, q in lu]
    bench = sorted(({"n": p["n"], "pos": p["pos"], "tm": p["tm"], "pts": r1((p["q"][wi] or 0) * K), "av": p["av"][wi],
                     "st": p["st"]} for p in roster[rid] if p["n"] not in used), key=lambda b: -b["pts"])
    return dict(total=r1(K * sum(q for _, _, q in lu)), model=r1(base["mu"][rid][wi]), starters=starters, bench=bench)


def game(g):
    a, b, p = g["a"], g["b"], g["p"]
    return dict(a=a, b=b, pA=r4(p), mlA=amer(p), mlB=amer(1 - p), fav=g["fav"], spread=g["spread"], total=g["total"],
                projA=r1(g["ma"]), projB=r1(g["mb"]), **({"meet": r4(g["meet"])} if "meet" in g else {}),
                **({"when": g["when"]} if "when" in g else {}))


SB, EARNED, TIES = ns["SB"], ns["EARNED"], ns["TIES"]
teams = []
for rid in SEED:  # seed order, same fields for every team
    x = SB[rid]
    teams.append(dict(
        id=rid, name=NAME[rid], team=TEAM[rid], seed=S[rid], earned=EARNED[rid],
        w=x["w"], l=x["l"], t=x["t"], pf=x["pf"],
        semi=r4(base["semi"][rid]), final=r4(base["final"][rid]), champ=r4(base["champ"][rid]), odds=amer(base["champ"][rid]),
        champSens=r4(sens["champ"][rid]), weeks=[week_lineup(rid, wi) for wi in range(3)]))

# Sleeper's own bracket, read from the pull (winners_bracket): round-1 pairs and who has a bye
wb = D["bracket"]
rd1 = sorted(sorted([m["t1"], m["t2"]]) for m in wb if m["r"] == 1)
byes = sorted(m["t1"] for m in wb if m["r"] == 2 and "p" not in m and m["t2"] is None)
data = dict(
    asOf=args.as_of, sims=ns["N"], sd=ns["SD"], k=round(K, 3),
    teams=teams,
    field=[dict(id=x["id"], w=x["w"], l=x["l"], t=x["t"], pf=x["pf"]) for x in ns["STAND"]],  # all 12 teams: the seeding rule picks from these
    ties=TIES,
    w15=[game(g) for g in ns["w15"]],
    w16=[game(g) for g in ns["w16"]],
    final=sorted((game(g) for g in ns["fin"]), key=lambda g: -g["meet"]),
    sleeperBracket=dict(byes=byes, round1=rd1, reseeds=D["league"]["settings"]["playoff_seed_type"] == 1),  # read from Sleeper (playoff_seed_type 1 = reseed)
    availability={n: list(v) for n, v in ns["AV"].items()},
)
# self-check: these are Gridiron's numbers, not new ones
assert abs(sum(t["champ"] for t in teams) - 1) < 1e-3 and all(len(t["weeks"][0]["starters"]) == 8 for t in teams)
os.makedirs(os.path.dirname(out), exist_ok=True)
json.dump(data, open(out, "w"), separators=(",", ":"))
print(out, os.path.getsize(out), "bytes")
for t in teams: print(t["name"], f'{100 * t["champ"]:.1f}%', t["odds"], [w["model"] for w in t["weeks"]])
