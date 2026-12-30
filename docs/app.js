import D from "./data.js";
import C from "./config.js";
import CLIPS from "./clips.js";
import { makeView } from "./glove.js";

const $ = s => document.querySelector(s), NS = "http://www.w3.org/2000/svg";
const el = (tag, attr = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attr)) k === "class" ? e.className = v : k.startsWith("on") ? e.addEventListener(k.slice(2), v) : v === false || v == null ? 0 : e.setAttribute(k, v); e.append(...kids.filter(k => k != null)); return e; };
const sv = (tag, attr = {}, text) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v); if (text != null) e.textContent = text; return e; };
const f3 = v => v.toFixed(3), pc = v => (100 * v).toFixed(1) + "%", signed = v => (v < 0 ? "\u2212" : "+") + (100 * Math.abs(v)).toFixed(1), key = c => el("span", { class: "key", style: `background:${c}` });
const COL = { pose: "var(--pose)", frame: "var(--frame)", hope: "var(--hope)", ta: "var(--ta)", you: "#ffe08a" }, NAME = { pose: "Pose only", frame: "Frame-wise", hope: "HOPE", ta: "TouchAnything" };
const SRC = [["measured", "Measured", "var(--ink)"], ["pose_only", "Pose only", COL.pose], ["hope", "HOPE", COL.hope], ["touchanything", "TouchAnything", COL.ta]];
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, narrow = () => innerWidth < 860;

/* links and text from config.js */
for (const a of document.querySelectorAll("[data-link]")) { const u = C[a.dataset.link]; if (u) { a.href = u; continue; } if (!a.classList.contains("btn")) { a.hidden = true; continue; } a.removeAttribute("href"); a.setAttribute("aria-disabled", "true"); a.append(el("i", { class: "soon" }, "Coming soon")); }
if (C.authors) { $("#authors").textContent = C.authors; $("#authors").hidden = false; }
$("#repoUrl").textContent = C.repo;
const sub = (p, b, s, ready = true) => C.repo && ready ? el("a", { href: C.repo + p }, el("b", {}, b), el("span", {}, s)) : el("div", {}, el("b", {}, b, ready ? null : el("i", { class: "soon" }, "Coming soon")), el("span", {}, s));
if (C.board) $("#links").append(el("a", { href: C.board }, el("b", {}, "Leaderboard"), el("span", {}, "Drop in a CSV of your predictions and see where your model stands")));
if (C.dataset) $("#links").append(el("a", { href: C.dataset }, el("b", {}, "Dataset on Hugging Face"), el("span", {}, "The 99,374 pairs and the pose-only scores for load_dataset")));
$("#links").append(sub("/tree/main/touchorpose", "The audit package", "Matching, accuracy, intervals, pose look-up"), sub("/tree/main/results", "Main results", "The numbers behind the charts on this page"),
  sub("/blob/main/pipeline/REPRODUCE.md", "The full pipeline", "Training, hiding pixels and scoring of every model", C.full), sub("/tree/main/pipeline/docs", "Protocol", "The rules and the predictions that failed", C.full));
$("#copy").onclick = async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText($("#code").textContent); b.textContent = "Copied"; } catch { b.textContent = "Select and copy"; } setTimeout(() => { b.textContent = "Copy"; }, 1500); };

/* tooltip */
const tip = $("#tip");
function hover(node, value, label) {
  const show = (x, y) => { tip.replaceChildren(el("b", {}, value), el("span", {}, label)); tip.hidden = false; tip.style.left = Math.min(x + 14, innerWidth - tip.offsetWidth - 8) + "px"; tip.style.top = Math.max(8, y - tip.offsetHeight - 12) + "px"; };
  node.setAttribute("tabindex", "0"); node.setAttribute("aria-label", `${label}: ${value}`);
  node.addEventListener("pointermove", e => show(e.clientX, e.clientY)); node.addEventListener("pointerleave", () => { tip.hidden = true; });
  node.addEventListener("focus", () => { const r = node.getBoundingClientRect(); show(r.right, r.top); }); node.addEventListener("blur", () => { tip.hidden = true; });
}

/* one frame: photo with the outline of the estimated hand, or the outline alone */
function picture(p, k, bare, zoom) {
  const w = zoom ? Math.min(640, 1.8 * Math.max(...p.box.map(b => b[2] - b[0]))) : 640, h = w * 0.75, at = (c, size, full) => Math.min(Math.max(c - size / 2, 0), full - size), b = p.box[k];
  const s = sv("svg", { viewBox: `${at((b[0] + b[2]) / 2, w, 640)} ${at((b[1] + b[3]) / 2, h, 480)} ${w} ${h}`, class: bare ? "bare" : "" }); if (!bare) s.append(sv("image", { href: `media/egotouch/pair${String(p.id).padStart(2, "0")}_${"AB"[k]}.webp`, width: 640, height: 480 }));
  s.append(sv("path", { d: p.outline[k], class: "hand", "fill-rule": "evenodd" })); return s;
}
const seg = (box, items, on) => { const b = items.map(([id, ...kids]) => el("button", { type: "button", onclick: () => pick(id, true) }, ...kids)); const pick = (id, user) => { items.forEach(([q], i) => b[i].setAttribute("aria-pressed", q === id)); on(id, user); }; box.replaceChildren(...b); return pick; };

/* clips: video, two gloves and the pressure curve share one clock, the video frame */
if (!C.photos) $("#watch").hidden = true;
else {
  const v = $("#clip"), plot = $("#clipPlot"), btn = $("#clipPlay"), view = makeView($("#clip3d"), D.cells, { count: 2, yaw: -0.12, tilt: 0.98, gap: 24, fit: 28, height: 8, aim: 2.4 }), N = 217, W = 1000, H = 120, HC = ["var(--left)", "var(--right)"], buf = {};
  let c, data, last = -1, held = calm, seen = false, line, dots;
  const tot = ["Left", "Right"].map((n, h) => { const b = el("b", {}, "0"); $("#clipTot").append(el("div", {}, b, el("span", {}, el("span", { class: "key", style: `background:${HC[h]}` }), n))); return b; });
  const show = i => {
    if (i === last || !data) return; last = i; const f = [0, 1].map(h => Float32Array.from(data.subarray((2 * i + h) * N, (2 * i + h + 1) * N), x => x / 255));
    f.forEach((x, h) => { view.snap(h, x, h === 0); tot[h].textContent = c.total[h][i].toFixed(1); dots[h].setAttribute("cx", x_(i)); dots[h].setAttribute("cy", y_(c.total[h][i])); }); line.setAttribute("x1", x_(i)); line.setAttribute("x2", x_(i)); plot.setAttribute("aria-valuenow", i); plot.setAttribute("aria-valuetext", `${(i / c.fps).toFixed(1)} seconds`);
  };
  const x_ = i => i / (c.n - 1) * W, y_ = q => H - 6 - q / c.top * (H - 14), at = t => Math.min(c.n - 1, Math.max(0, Math.floor(t * c.fps + 0.01)));
  const run = () => { const go = seen && !held && !document.hidden; if (go) v.play().catch(() => { held = true; label(); }); else v.pause(); }, label = () => { btn.textContent = held ? "Play" : "Pause"; };
  const seek = i => { v.currentTime = (i + 0.5) / c.fps; show(i); };
  const load = async id => {
    c = CLIPS.find(q => q.id === id); c.top = Math.max(...c.total.flat()); data = null; last = -1; v.pause(); v.poster = `media/clips/${id}.webp`; v.src = `media/clips/${id}.mp4`;
    plot.setAttribute("viewBox", `0 0 ${W} ${H}`); plot.setAttribute("preserveAspectRatio", "none"); plot.setAttribute("aria-valuemax", c.n - 1); line = sv("line", { y1: 0, y2: H, class: "now" }); dots = HC.map(q => sv("circle", { r: 0, fill: q }));
    plot.replaceChildren(...c.total.map((s, h) => sv("path", { d: "M" + s.map((q, i) => `${x_(i).toFixed(1)} ${y_(q).toFixed(1)}`).join("L"), class: "curve", style: `stroke:${HC[h]}` })), line, ...dots);
    const mine = c; buf[id] ??= fetch(`media/clips/${id}.bin`).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(b => new Uint8Array(b)); const d = await buf[id]; if (mine !== c) return; data = d; show(0); run();
  };
  const tick = v.requestVideoFrameCallback ? (_, m) => { show(at(m.mediaTime)); v.requestVideoFrameCallback(tick); } : () => { if (!v.paused) show(at(v.currentTime)); requestAnimationFrame(tick); };
  v.requestVideoFrameCallback ? v.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
  let pick, started = false; pick = seg($("#clipSource"), CLIPS.map(q => [q.id, q.name]), (id, user) => { if (user || started) load(id); });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !started) { started = true; pick(CLIPS[0].id); } else if (data) run(); }, { rootMargin: "120px" }).observe($(".watch")); document.addEventListener("visibilitychange", () => data && run());
  btn.onclick = () => { held = !held; label(); run(); }; v.onclick = btn.onclick; label();
  const drag = e => { const r = plot.getBoundingClientRect(); seek(Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (c.n - 1))); };
  plot.addEventListener("pointerdown", e => { if (!data) return; plot.setPointerCapture(e.pointerId); held = true; label(); run(); drag(e); plot.onpointermove = drag; }); for (const n of ["pointerup", "pointercancel"]) plot.addEventListener(n, () => { plot.onpointermove = null; });
  plot.addEventListener("keydown", e => { const d = { ArrowLeft: -3, ArrowRight: 3 }[e.key]; if (d && data) { held = true; label(); run(); seek(Math.min(c.n - 1, Math.max(0, last + d))); e.preventDefault(); } });
  $("#viewerLink").append(C.viewer ? el("a", { href: C.viewer }, el("b", {}, "Four gloves side by side"), el("span", {}, "Six videos of one minute: the glove sensors next to Pose only, HOPE and TouchAnything, on Hugging Face")) : el("div", {}, el("b", {}, "Longer recordings", el("i", { class: "soon" }, "Coming soon")), el("span", {}, "Six test videos of one minute with the measured pressure and the predictions of three models, on Hugging Face")));
}

/* hero */
{
  const p = D.pairs[0], view = makeView($("#hero3d"), D.cells, { sway: 0.16, fit: narrow() ? 27 : 29, height: 7.5, aim: 2.2 }); let src = "measured", k = 0, timer;
  const cards = [0, 1].map(i => el("button", { class: "frame", type: "button", onclick: () => { clearInterval(timer); k = i; show(); } }, picture(p, i, !C.photos), el("b", {}, el("span", {}, "Frame " + "AB"[i]), el("span", {}))));
  const show = () => {
    view.set(0, p.cells[src][k], p.hand === "RH"); cards.forEach((c, i) => { c.setAttribute("aria-pressed", i === k); c.querySelector("b").lastChild.textContent = p.total[src][i].toFixed(1); });
    $("#heroNote").textContent = src === "measured" ? `Total glove pressure, two frames ${p.gap.toFixed(2)} s apart. Drag the glove to turn it.` : `${SRC.find(s => s[0] === src)[1]} ranks this pair ${p.right[src] ? "correctly" : "the wrong way round"}.`;
  };
  $("#heroFrames").append(...cards); seg($("#heroSource"), SRC.map(([id, n]) => [id, n]), (id, user) => { src = id; if (user) clearInterval(timer); show(); })("measured");
  if (!calm) timer = setInterval(() => { if (!document.hidden && scrollY < innerHeight) { k = 1 - k; show(); } }, 3600);
}

/* game */
{
  const PLAYERS = [["you", "You", COL.you], ...SRC.slice(1)]; let order, n, score, shown, view, src, bare = !C.photos, choice; $("#outlineSwitch").hidden = !C.photos;
  const board = () => $("#score").replaceChildren(...PLAYERS.map(([id, name, c]) => el("div", {}, el("span", {}, key(c), name), el("b", {}, String(score[id]), el("small", {}, ` / ${shown}`)))));
  const truth = p => p.total.measured[0] > p.total.measured[1] ? 0 : 1;
  const start = () => { order = D.pairs.slice(1).concat(D.pairs[0]).map(p => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map(q => q[1]); n = 0; shown = 0; score = { you: 0, pose_only: 0, hope: 0, touchanything: 0 }; $("#end").hidden = true; $("#photos").hidden = false; document.querySelector(".under").hidden = false; board(); round(); };
  const draw = () => {
    const p = order[n], w = truth(p); $("#photos").replaceChildren(...[0, 1].map(k => el("button", { type: "button", class: "pick" + (choice == null ? "" : k === w ? " win" : " lose"), disabled: choice != null ? "" : null, "aria-label": `Frame ${"AB"[k]} presses harder`, onclick: () => answer(k) }, picture(p, k, bare, true), el("i", {}, "AB"[k]), choice != null && (k === w || k === choice) ? el("em", {}, k === w ? (k === choice ? "Your pick, correct" : "Presses harder") : "Your pick") : null)));
  };
  const round = () => { choice = null; $("#reveal").hidden = true; draw(); const p = order[n]; $("#ask").textContent = `${n + 1} of ${order.length}: ${p.name}, ${p.hand === "RH" ? "right" : "left"} hand. A or B?`; };
  const answer = k => {
    if (choice != null) return; const p = order[n], w = truth(p); choice = k; shown++; score.you += k === w; for (const s of SRC.slice(1)) score[s[0]] += p.right[s[0]]; board(); draw();
    $("#ask").textContent = `${k === w ? "Correct" : "Not this time"}. ${"AB"[w]} measured ${p.total.measured[w].toFixed(1)}, ${"BA"[w]} only ${p.total.measured[1 - w].toFixed(1)}.`; $("#reveal").hidden = false;
    view ??= makeView($("#game3d"), D.cells, { count: 2, fit: 29, gap: 25, height: 5, tilt: 0.95, yaw: -0.3, aim: 3 });
    const mark = ok => el("span", { class: "val " + (ok ? "ok" : "no") }, ok ? "\u2713 right" : "\u2717 wrong");
    const pick = seg($("#gameSource"), SRC.map(([id, name, c]) => [id, key(c), name, id === "measured" ? null : mark(p.right[id])]), id => { src = id; [0, 1].forEach(i => view.set(i, p.cells[id][i], p.hand === "RH")); $("#tot").replaceChildren(...[0, 1].map(i => el("div", {}, el("span", {}, "AB"[i]), el("b", {}, p.total[id][i].toFixed(1))))); }); pick("measured");
    $("#next").textContent = n + 1 < order.length ? "Next round" : "See the result";
  };
  $("#next").onclick = () => {
    if (++n < order.length) { round(); $("#play .score").scrollIntoView({ block: "nearest" }); return; }
    for (const s of ["#photos", "#reveal", ".under"]) $(s).hidden = true;
    $("#end").replaceChildren(el("h3", {}, `You ranked ${score.you} of ${shown} pairs correctly.`), el("p", {}, `On these pairs, TouchAnything got ${score.touchanything}, HOPE ${score.hope} and the pose-only model ${score.pose_only}. On the full test set (${D.n_pairs.toLocaleString("en")} matched pairs, averaged over 128 episodes) their accuracy is ${pc(D.overall.ta[0])}, ${pc(D.overall.hope[0])} and ${pc(D.overall.pose[0])}. A coin gives 50%.`), el("button", { class: "btn main", type: "button", onclick: start }, "Play again")); $("#end").hidden = false;
  };
  $("#outline").onchange = e => { bare = e.target.checked; draw(); };
  addEventListener("keydown", e => { if (e.target.closest?.("input") || e.metaKey || e.ctrlKey || e.altKey) return; const r = $(".game").getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight || $("#photos").hidden) return; const k = "ab".indexOf(e.key.toLowerCase()); if (k >= 0) answer(k); });
  start();
}

/* accuracy against pose difference */
{
  const s = $("#dose"), K = ["ta", "hope", "frame", "pose"], label = d => d.hi > 9 ? `over ${d.lo.toFixed(1)}` : `${d.lo.toFixed(2)} to ${d.hi.toFixed(2)}`, slider = $("#doseSlider"); let cur = 6;
  const plot = () => {
    const W = s.clientWidth || 700, H = narrow() ? 300 : 390, l = 44, r = 128, t = 12, b = 30, x = i => l + (W - l - r) * i / 6, y = v => H - b - (H - t - b) * (v - 0.5) / 0.4; s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.style.height = H + "px"; s.replaceChildren();
    s.append(sv("rect", { x: x(0) - 8, y: t, width: x(1) - x(0) + 16, height: H - t - b, rx: 6, fill: "#f98e3c", opacity: 0.09 }));
    for (const v of [0.5, 0.6, 0.7, 0.8, 0.9]) s.append(sv("line", { x1: l, x2: W - r, y1: y(v), y2: y(v), stroke: v === 0.5 ? "#6b7480" : "#2a303a", "stroke-dasharray": v === 0.5 ? "5 4" : "none" }), sv("text", { x: l - 8, y: y(v) + 5, "text-anchor": "end" }, v === 0.5 ? "50%" : `${Math.round(v * 100)}%`));
    s.append(sv("text", { x: x(1) + 16, y: y(0.5) - 8 }, "coin flip"), sv("text", { x: x(0), y: H - 8 }, narrow() ? "same" : "same pose"), sv("text", { x: x(6), y: H - 8, "text-anchor": "end" }, narrow() ? "different" : "different pose"));
    const ends = K.map(k => [k, y(D.dose[6][k])]); for (let i = 1; i < ends.length; i++) ends[i][1] = Math.max(ends[i][1], ends[i - 1][1] + 18);
    for (const [k, yy] of ends) s.append(sv("path", { d: "M" + D.dose.map((d, i) => `${x(i)} ${y(d[k])}`).join("L"), fill: "none", stroke: COL[k], "stroke-width": 2.5, "stroke-linejoin": "round" }), sv("text", { x: x(6) + 14, y: yy + 5, class: "strong" }, NAME[k]));
    const g = sv("g"); g.append(sv("line", { y1: t, y2: H - b, stroke: "#aab2bd", id: "cross" })); for (const k of K) g.append(sv("circle", { r: 6, fill: COL[k], stroke: "#0f1216", "stroke-width": 2.5, "data-k": k })); s.append(g);
    s._move = i => { g.firstChild.setAttribute("x1", x(i)); g.firstChild.setAttribute("x2", x(i)); g.querySelectorAll("circle").forEach(c => { c.setAttribute("cx", x(i)); c.setAttribute("cy", y(D.dose[i][c.dataset.k])); }); }; s._at = px => Math.min(6, Math.max(0, Math.round((px - l) / (W - l - r) * 6)));
    slider.style.width = W - l - r + 26 + "px"; slider.style.marginLeft = l - 13 + "px"; set(cur);
  };
  const set = i => {
    cur = i; slider.value = i; const d = D.dose[i]; slider.setAttribute("aria-valuetext", `pose difference ${label(d)} palm lengths`); s._move(i);
    $("#doseRead").replaceChildren(el("h3", {}, `Pose difference ${label(d)} palm lengths`), ...K.map(k => el("div", { class: "row" }, key(COL[k]), NAME[k], el("b", {}, pc(d[k])))), el("p", {}, i < 2 ? "This is the matched range. The pose-only model is close to a coin flip, and the video models keep an edge." : i < 5 ? "The pose helps every model here, so a good score does not yet show that a model sees force." : "With very different poses, even the pose-only model does well."));
  };
  slider.oninput = () => set(+slider.value); const drag = e => { if (e.pointerType === "mouse" || e.buttons) set(s._at(e.clientX - s.getBoundingClientRect().left)); }; s.addEventListener("pointermove", drag); s.addEventListener("pointerdown", drag); plot(); addEventListener("resize", plot);
  $("#doseTable").append(el("table", {}, el("tr", {}, el("th", {}, "Pose difference"), ...K.map(k => el("th", {}, NAME[k]))), ...D.dose.map(d => el("tr", {}, el("td", {}, label(d)), ...K.map(k => el("td", {}, f3(d[k])))))));
}

/* dots with intervals, shared by the motion-capture section */
const lerpAttr = (node, to, ms = 650) => { const from = Object.fromEntries(Object.keys(to).map(k => [k, +node.getAttribute(k) || 0])), t0 = performance.now(); node._run = t0; const step = t => { if (node._run !== t0) return; const s = calm ? 1 : Math.min(Math.max(t - t0, 0) / ms, 1), e = 1 - (1 - s) ** 3; for (const k in to) node.setAttribute(k, from[k] + (to[k] - from[k]) * e); if (s < 1) requestAnimationFrame(step); }; step(calm ? t0 + ms : t0); };
{
  const s = $("#twistPlot"), A = D.twist.moc_ref, B = D.twist.moc, ci = v => { const s = x => signed(x).replace("+", ""); return `${s(v[0])} points, 95% interval ${s(v[1])} to ${s(v[2])}`; };
  const MODE = {
    est: { d: A, ref: "ref_est", name: "Pose look-up, estimated pose", h: "With the estimated pose, both models look strong", p: [`HOPE beats the look-up by ${ci(A.diff.hope_est)}; TouchAnything by ${ci(A.diff.ta_est)}.`, `${A.ref_est[3]} episodes, ${A.pairs.toLocaleString("en")} pairs matched by estimated pose.`] },
    cap: { d: A, ref: "ref_cap", name: "Pose look-up, captured pose", h: "A better pose closes the gap", p: [`Same pairs, better pose. HOPE now trails the look-up (${ci(A.diff.hope_cap)}), and TouchAnything is no longer clearly ahead of it (${ci(A.diff.ta_cap)}). Much of what looked like seeing force may be pose that the estimator missed.`] },
    match: { d: B, ref: "ref_cap", name: "Pose look-up, captured pose", h: "Match by captured pose, and pixels still help", p: [`With the captured pose matched, removing the pixels still costs HOPE ${ci(B.diff.hope_pix)}, and TouchAnything ${ci(B.diff.ta_pix)}.`, `Against the look-up, TouchAnything is ahead by ${ci(B.diff.ta_cap)}. For HOPE the interval includes zero (${ci(B.diff.hope_cap)}).`, `${B.ref_cap[3]} episodes, ${B.pairs.toLocaleString("en")} pairs.`] },
  };
  let mode = "est", parts;
  const plot = () => {
    const W = s.clientWidth || 700, H = 292, l = 4, r = 66, x = v => l + (W - l - r) * (v - 0.48) / 0.32; s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.style.height = H + "px"; s.replaceChildren();
    for (const v of [0.5, 0.6, 0.7, 0.8]) s.append(sv("line", { x1: x(v), x2: x(v), y1: 6, y2: H - 30, stroke: v === 0.5 ? "#6b7480" : "#2a303a", "stroke-dasharray": v === 0.5 ? "5 4" : "none" }), sv("text", { x: x(v), y: H - 8, "text-anchor": "middle" }, `${Math.round(v * 100)}%`));
    const band = sv("rect", { x: x(0.5), y: 6, width: 0, height: H - 36, fill: "#c3c9d1", opacity: 0.09 }); s.append(band);
    parts = { band, rows: [["ref", COL.pose], ["hope", COL.hope], ["ta", COL.ta]].map(([k, c], i) => { const y = 54 + i * 82, line = sv("line", { x1: x(0.5), x2: x(0.5), y1: y, y2: y, stroke: c, "stroke-width": 3, "stroke-linecap": "round" }), dot = sv("circle", { cx: x(0.5), cy: y, r: 9, fill: c, stroke: "#0f1216", "stroke-width": 2.5 }), name = sv("text", { x: x(0.5) + 10, y: y - 22, class: "strong" }), val = sv("text", { x: W, y: y + 6, "text-anchor": "end", class: "strong", style: "font-size:20px" }), hit = sv("rect", { x: 0, y: y - 40, width: W, height: 78, fill: "transparent" }); s.append(line, dot, name, val, hit); return { k, line, dot, name, val, hit }; }), x }; set(mode);
  };
  const set = m => {
    mode = m; const q = MODE[m], x = parts.x; for (const r of parts.rows) { const v = q.d[r.k === "ref" ? q.ref : r.k]; lerpAttr(r.line, { x1: x(v[1]), x2: x(v[2]) }); lerpAttr(r.dot, { cx: x(v[0]) }); r.name.textContent = r.k === "ref" ? q.name : NAME[r.k]; r.val.textContent = pc(v[0]); const h = r.hit.cloneNode(); r.hit.replaceWith(h); r.hit = h; hover(h, pc(v[0]), `${r.name.textContent}, 95% interval ${pc(v[1])} to ${pc(v[2])}`); if (r.k === "ref") lerpAttr(parts.band, { width: x(v[0]) - x(0.5) }); }
    $("#twistRead").replaceChildren(el("h3", {}, q.h), ...q.p.map(t => el("p", {}, t)));
  };
  plot(); seg($("#twistMode"), [["est", "Estimated pose"], ["cap", "Captured pose"], ["match", "Matched by captured pose"]], set)("est"); addEventListener("resize", plot);
}

/* hide pixels */
if (!C.photos) $("#maskImg").hidden = true;
{
  const s = $("#maskPlot"), K = ["frame", "hope", "ta"], imgs = {}; let cur;
  if (C.photos) for (const m of D.masks) $("#maskImg").append(imgs[m.key] = el("img", { src: `media/egotouch/mask_${m.key}.webp`, alt: `Input image: ${m.label.toLowerCase()}`, loading: "lazy" }));
  let rows, x; const plot = () => {
    const W = s.clientWidth || 480, H = 190, r = 58; x = v => W - r + (W - r - 6) * v / 0.15; s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.style.height = H + "px"; s.replaceChildren(sv("line", { x1: x(0), x2: x(0), y1: 0, y2: H - 6, stroke: "#6b7480" }));
    rows = K.map((k, i) => { const y = 38 + i * 60, bar = sv("rect", { x: x(0), y: y - 6, width: 0, height: 16, rx: 4, fill: COL[k] }), ci = sv("line", { x1: x(0), x2: x(0), y1: y + 2, y2: y + 2, stroke: "#f2f4f7", "stroke-width": 1.5 }), val = sv("text", { x: W, y: y + 8, "text-anchor": "end", class: "strong", style: "font-size:17px" }), hit = sv("rect", { x: 0, y: y - 30, width: W, height: 58, fill: "transparent" }); s.append(sv("text", { x: x(0) - 8, y: y - 14, "text-anchor": "end", class: "strong" }, NAME[k]), bar, ci, val, hit); return { k, bar, ci, val, hit }; }); if (cur) set(cur);
  };
  const set = id => {
    cur = id; const m = D.masks.find(q => q.key === id); for (const k in imgs) imgs[k].classList.toggle("on", k === id);
    for (const r of rows) { const v = m[r.k] || [0, 0, 0]; lerpAttr(r.bar, { x: x(Math.min(v[0], 0)), width: Math.abs(x(0) - x(v[0])) }); lerpAttr(r.ci, { x1: x(v[1]), x2: x(v[2]) }); r.val.textContent = m[r.k] ? signed(v[0]) : "0"; const h = r.hit.cloneNode(); r.hit.replaceWith(h); r.hit = h; hover(h, m[r.k] ? `${signed(v[0])} points` : "No change", m[r.k] ? `${NAME[r.k]}, 95% interval ${signed(v[1])} to ${signed(v[2])}` : NAME[r.k]); }
  };
  plot(); seg($("#maskBtns"), D.masks.map(m => [m.key, m.label]), set)("none"); addEventListener("resize", plot);
}
