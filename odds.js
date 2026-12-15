// Shared renderer for the playoff-odds pages. The page sets window.ODDS = { data, league, injuries, avSkip?, bracketNote(ctx) }.
// Every team is rendered with the same components, in the same order rules (by title odds, or by seed): nobody is singled out.
(async () => {
  const cfg = window.ODDS;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pct = (x, d = 1) => (100 * x).toFixed(d) + "%";
  const ml = s => String(s).replace("-", "−");
  const pts = x => Number(x).toFixed(1);
  const $ = id => document.getElementById(id);
  let d;
  try {
    const r = await fetch(cfg.data, { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    d = await r.json();
  } catch (e) { $("err").style.display = "block"; $("dek").textContent = ""; return; }

  const T = Object.fromEntries(d.teams.map(t => [t.id, t]));
  const nm = id => esc(T[id].name);
  const byOdds = [...d.teams].sort((a, b) => b.champ - a.champ);
  const bySeed = Object.fromEntries(d.teams.map(t => [t.seed, t]));
  const s = bySeed, fav = byOdds[0], second = byOdds[1], byes = d.teams.filter(t => t.seed <= 2).sort((a, b) => a.seed - b.seed);
  const WEEKS = [15, 16, 17];
  const chev = '<svg class="chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const w15p = Object.fromEntries(d.w15.flatMap(g => [[g.a, g.pA], [g.b, 1 - g.pA]]));
  const seedChip = t => `<span class="seed" title="Seed ${t.seed}">${t.seed}</span>`;

  // Header
  $("headline").textContent = `${fav.name} is the favorite at ${pct(fav.champ, 0)}`;
  $("dek").innerHTML = `Six teams, three weeks. Odds come from ${d.sims.toLocaleString()} simulations of weeks 15–17 with every team starting its best projected lineup. Updated ${esc(d.asOf)}.`;
  $("tiles").innerHTML = [
    [pct(fav.champ, 0), `${esc(fav.name)}, the favorite`],
    [pct(second.champ, 0), `${esc(second.name)}, next best`],
    [byes.length, `Byes: ${byes.map(t => esc(t.name)).join(", ")}`],
    [d.sims.toLocaleString(), "Simulated playoffs"],
  ].map(([n, l]) => `<div class="tile"><b>${n}</b><span>${l}</span></div>`).join("");
  $("w15sub").textContent = `Round one. ${byes.map(t => t.name).join(" and ")} have byes.`;

  // Lineup table for one team-week
  const avTag = p => p.av < 1 ? `<span class="tag${p.av === 0 ? " out" : ""}">${p.av === 0 ? "out" : Math.round(100 * p.av) + "%"}</span>` : "";
  const benchTag = p => p.av === 0 ? `<span class="tag out">${esc(p.st || "out")}</span>` : avTag(p);
  function lineup(t, wi, withBench = true) {
    const w = t.weeks[wi];
    const rows = w.starters.map(x => `<tr><td class="slot">${x.slot}</td><td>${x.n ? esc(x.n) + ` <small>${esc(x.pos)} · ${esc(x.tm)}</small>` + avTag(x) : '<span class="muted">empty</span>'}</td><td class="num">${pts(x.pts)}</td></tr>`).join("");
    const bench = withBench ? w.bench.filter(b => b.pts > 0 || b.av === 0) : [];
    const brows = bench.length ? `<tr class="hdr"><td colspan="3">Bench</td></tr>` + bench.map(b => `<tr class="bench"><td class="slot">BN</td><td>${esc(b.n)} <small>${esc(b.pos)} · ${esc(b.tm)}</small>${benchTag(b)}</td><td class="num">${b.av === 0 ? "–" : pts(b.pts)}</td></tr>`).join("") : "";
    return `<table class="lu"><tbody>${rows}<tr class="tot"><td></td><td>Lineup total</td><td class="num">${pts(w.total)}</td></tr>${brows}</tbody></table>`;
  }

  // Championship odds: one row per team, same layout for all, ordered by title odds
  $("odds").innerHTML = byOdds.map(t => {
    const bye = t.seed <= 2, first = bye ? 1 : 0;
    const seg = WEEKS.map((n, i) => `<button type="button" data-w="${i}" aria-pressed="${i === first}" ${bye && i === 0 ? "disabled" : ""}>Week ${n}<small>${bye && i === 0 ? "bye" : pts(t.weeks[i].model) + " proj"}</small></button>`).join("");
    return `<details>
      <summary class="t-sum" aria-label="${esc(t.name)}: ${pct(t.champ)} title odds, show lineups">
        ${seedChip(t)}
        <div class="who"><strong>${esc(t.name)}</strong><small>${esc(t.team)}</small></div>
        <div class="pct">${pct(t.champ)}<small class="muted">${ml(t.odds)}</small></div>
        ${chev}
        <div class="bar" role="img" aria-label="${pct(t.champ)} title chance"><i style="width:${(100 * t.champ / fav.champ).toFixed(1)}%"></i></div>
      </summary>
      <div class="t-body" data-team="${t.id}">
        <div class="stats"><div class="stat"><span>Reach semis</span><b>${bye ? "Bye" : pct(t.semi, 0)}</b></div><div class="stat"><span>Reach final</span><b>${pct(t.final, 0)}</b></div><div class="stat"><span>Win title</span><b>${pct(t.champ)}</b></div></div>
        <div class="seg" role="group" aria-label="Week">${seg}</div>
        <div class="lu-wrap">${lineup(t, first)}</div>
        <p class="note">Week buttons show the model's average projection after injury chances. Lineup total = this lineup if everyone listed plays. Gold % = chance that player suits up.</p>
      </div>
    </details>`;
  }).join("");
  $("odds").addEventListener("click", e => {
    const b = e.target.closest(".seg button");
    if (!b || b.disabled) return;
    const body = b.closest(".t-body"), t = T[body.dataset.team];
    body.querySelectorAll(".seg button").forEach(x => x.setAttribute("aria-pressed", x === b));
    body.querySelector(".lu-wrap").innerHTML = lineup(t, +b.dataset.w);
  });

  // Bracket: three rounds, same slot component everywhere (week 16 reseeds: 1 plays the lowest seed left, 2 the other winner)
  const slot = (t, p, cls = "") => `<div class="slot ${cls}">${seedChip(t)}<span class="nm">${esc(t.name)}</span><span class="p">${p}</span></div>`;
  const tbd = l => `<div class="slot tbd"><span class="seed">–</span><span class="nm">${l}</span></div>`;
  const reachList = byOdds.map(t => `<span>${esc(t.name)} <b>${pct(t.final, 0)}</b></span>`).join("");
  $("bracket").innerHTML = `
    <div class="rd"><h3>Week 15 · Round 1</h3><div class="col">
      <div class="card match">${slot(s[3], pct(w15p[s[3].id], 0))}${slot(s[6], pct(w15p[s[6].id], 0))}</div>
      <div class="card match">${slot(s[4], pct(w15p[s[4].id], 0))}${slot(s[5], pct(w15p[s[5].id], 0))}</div>
    </div></div>
    <div class="rd"><h3>Week 16 · Semifinals</h3><div class="col">
      <div class="card match">${slot(s[1], "bye", "bye")}${tbd("Lowest seed left")}</div>
      <div class="card match">${slot(s[2], "bye", "bye")}${tbd("The other winner")}</div>
    </div></div>
    <div class="rd"><h3>Week 17 · Championship</h3><div class="col">
      <div class="card match">${tbd("Semifinal 1 winner")}${tbd("Semifinal 2 winner")}</div>
    </div></div>`;
  $("reach").innerHTML = `<span>Reach the final:</span>${reachList}`;
  $("bracket-note").innerHTML = cfg.bracketNote({ d, s, T, nm, pct, esc });

  // Week 15 lines
  const lineRows = g => [[g.a, g.pA, g.mlA, g.projA], [g.b, 1 - g.pA, g.mlB, g.projB]].map(([id, p, m, pr]) => {
    const isFav = id === g.fav, sp = g.spread === 0 ? "PK" : (isFav ? "−" : "+") + g.spread;
    return `<tr><td><div class="tm">${seedChip(T[id])}<strong>${nm(id)}</strong></div></td><td>${pts(pr)}</td><td${isFav ? ' class="fav"' : ""}>${pct(p)}</td><td>${sp}</td><td>${ml(m)}</td></tr>`;
  }).join("");
  $("w15").innerHTML = d.w15.map(g => `<article class="card game">
    <div class="game-top"><h3>${nm(g.a)} vs ${nm(g.b)}</h3><small>O/U ${g.total}</small></div>
    <div class="pad"><table class="lines"><thead><tr><th>Team</th><th>Proj</th><th>Win</th><th>Spread</th><th>Money</th></tr></thead><tbody>${lineRows(g)}</tbody></table></div>
    <details><summary class="sum"><span>Projected lineups</span>${chev}</summary>
      <div class="vs">${[g.a, g.b].map(id => `<div><h4>${nm(id)}</h4>${lineup(T[id], 0, false)}</div>`).join("")}</div>
    </details>
  </article>`).join("");

  // Conditional semis and finals
  const ifCard = g => {
    const when = g.when ? `<div class="w">if ${g.when.map(nm).join(" and ")} win${g.when.length === 1 ? "s" : ""} in round 1</div>` : "";
    const spread = g.spread === 0 ? "PK" : `${nm(g.fav)} −${g.spread}`;
    return `<div class="card if"><div class="t"><b>${nm(g.a)} vs ${nm(g.b)}</b><span class="h">${g.meet < .005 ? "&lt;1%" : pct(g.meet, 0)} likely</span></div>${when}
      <div class="d"><span>Win <b>${nm(g.a)} ${pct(g.pA, 0)}</b></span><span>Spread <b>${spread}</b></span><span>Money <b>${ml(g.mlA)} / ${ml(g.mlB)}</b></span><span>O/U <b>${g.total}</b></span><span>Proj <b>${pts(g.projA)}–${pts(g.projB)}</b></span></div></div>`;
  };
  $("w16").innerHTML = d.w16.map(ifCard).join("");
  $("w17").innerHTML = d.final.map(ifCard).join("");

  // Seeds (all six the same way; the rule strip shows how each seat is earned)
  const first = g => g;
  const r1 = { 3: "plays " + esc(s[6].name), 6: "plays " + esc(s[3].name), 4: "plays " + esc(s[5].name), 5: "plays " + esc(s[4].name), 1: "bye", 2: "bye" };
  const short = e => (e || "").includes("record") ? "Record" : "Points";
  const sorted = [...d.teams].sort((a, b) => a.seed - b.seed);
  $("rule").innerHTML = sorted.map(t => `<li>${seedChip(t)}${t.earned ? esc(t.earned) : ""}</li>`).join("");
  $("seeds").innerHTML = `<thead><tr><th>#</th><th>Team</th><th class="n">W-L</th><th class="n">PF</th><th>Earned</th><th class="hide-sm">Week 15</th></tr></thead><tbody>` +
    sorted.map(t => `<tr><td>${seedChip(t)}</td><td><strong>${esc(t.name)}</strong><small>${esc(t.team)}</small></td><td class="n">${t.w}-${t.l}${t.t ? "-" + t.t : ""}</td><td class="n">${t.pf.toFixed(2)}</td><td>${short(t.earned)}</td><td class="hide-sm">${r1[t.seed]}</td></tr>`).join("") + "</tbody>";
  $("seed-notes").innerHTML = (d.ties || []).map(x => `<p>${esc(x)}</p>`).join("") + `<p>Week 14 is final and counted once; stat corrections can still move points.</p>`;

  // Assumptions
  const av = Object.entries(d.availability).filter(([n]) => !(cfg.avSkip || []).includes(n));
  $("how").innerHTML = `
    <p><b>Score model.</b> Each team's weekly score = its best projected lineup (Sleeper projections, league scoring, ×${d.k}) plus random noise with a ${d.sd}-point standard deviation. Both numbers were measured on weeks 1–14 of this season. ${d.sims.toLocaleString()} simulated playoffs.</p>
    <p><b>Lines are fair.</b> Moneylines carry no vig; spreads and totals are set at even money. Odds are rounded.</p>
    <p><b>Injuries.</b> ${cfg.injuries} ${av.map(([n, a]) => `${esc(n)} ${a.map(x => Math.round(100 * x)).join("/")}`).join(", ")}.</p>
    <p><b>How much to trust it.</b> Rough guide only; weeks 16–17 projections are early. If projections are off on a team by a further ±10 points a week, title odds become ${[...d.teams].sort((a, b) => b.champSens - a.champSens).map(t => `${esc(t.name)} ${pct(t.champSens)}`).join(", ")}.</p>
    <p><b>Snapshot.</b> Data as of ${esc(d.asOf)}. For fun, not real betting.</p>`;
})();
