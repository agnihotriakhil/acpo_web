/* ============================================================
   ACPO project site interactions
   - LaTeX: KaTeX renders the \( … \) and \[ … \] math on load
   - Widget #1: long-run vs discounted cost in a corridor MDP (exact)
   - Widget #2: penalty multipliers of the CPO, ATRPO and ACPO bounds
   - Widget #3: one ACPO update in a two-parameter policy space (exact)
   - Widgets #4/#5: learning curves digitized from the paper (data.js)
   - bibtex copy, color theme toggle
   ============================================================ */

const SVGNS = "http://www.w3.org/2000/svg";
const INK = "#2c3e50";
const C_REWARD = "#5dade2";
const C_COST = "#c1654e";
const C_DISC = "#e08a2e";
const C_TR = "#3a8ecb";
const C_REC = "#9b7fbf";

// ============================================================
// LaTeX. Math in index.html is written as \( … \) (inline) and \[ … \]
// (display) and rendered once here; widgets call tex() for the few symbols
// they generate at run time. If KaTeX fails to load, the LaTeX source shows.
// ============================================================
const KATEX_MACROS = {
  // expectation with its subscripts stacked underneath, as typeset in the paper
  "\\Eu": "\\mathop{\\mathbb{E}}\\limits_{#1}",
};
const HAS_KATEX = typeof katex !== "undefined";

// KaTeX may break inline math after any relation or operator, which on narrow
// screens strands pieces like "t =" at a line end. Formulas of up to 22 rendered
// symbols are braced into one unbreakable unit; longer ones can still wrap.
// Display math never breaks, so the braces do not change it.
function keepTogether(src) {
  if (!HAS_KATEX || src.includes("\\begin")) return src;
  const html = katex.renderToString(src, { throwOnError: false, macros: KATEX_MACROS });
  const visible = html.slice(html.indexOf('<span class="katex-html"'));
  const symbols = visible.replace(/<[^>]*>/g, "").replace(/[\s\u200b]/g, "").length;
  return symbols <= 22 ? `{${src}}` : src;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

/** Inline LaTeX to HTML. */
function tex(src) {
  return HAS_KATEX
    ? katex.renderToString(keepTogether(src), { throwOnError: false, macros: KATEX_MACROS })
    : escapeHtml(src);
}

/** Plain text with \( … \) segments to HTML. */
function texify(str) {
  return str.split(/(\\\([\s\S]*?\\\))/)
    .map((part) => (part.startsWith("\\(") && part.endsWith("\\)") ? tex(part.slice(2, -2)) : escapeHtml(part)))
    .join("");
}

if (HAS_KATEX && typeof renderMathInElement === "function") {
  renderMathInElement(document.body, {
    delimiters: [
      { left: "\\[", right: "\\]", display: true },
      { left: "\\(", right: "\\)", display: false },
    ],
    macros: KATEX_MACROS,
    preProcess: keepTogether,
    throwOnError: false,
  });
}

// Display equations shrink to fit narrow screens, down to 60% of their CSS size,
// and scroll sideways only below that. They are re-fitted once the math fonts load.
function fitEquations() {
  for (const box of document.querySelectorAll(".eq > span")) {
    const disp = box.querySelector(".katex-display");
    if (!disp) continue;
    disp.style.fontSize = "";
    const need = box.scrollWidth, have = box.clientWidth;
    if (!need || need <= have + 1) continue;
    const base = parseFloat(getComputedStyle(disp).fontSize);
    disp.style.fontSize = `${(base * Math.max(0.6, (0.98 * have) / need)).toFixed(2)}px`;
  }
}

if (HAS_KATEX) {
  fitEquations();
  if (document.fonts) document.fonts.ready.then(fitEquations);
  let fitQueued = false;
  window.addEventListener("resize", () => {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(() => { fitQueued = false; fitEquations(); });
  });
}

// ============================================================
// SVG helpers
// ============================================================
function el(name, attrs) {
  const n = document.createElementNS(SVGNS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  return n;
}

function text(x, y, str, attrs = {}) {
  const t = el("text", {
    x, y,
    "font-family": "JetBrains Mono, monospace",
    "font-size": 10,
    fill: INK,
    ...attrs,
  });
  t.textContent = str;
  return t;
}

// Chart labels can carry math between $…$: letters are set in KaTeX's math
// italic, digits and symbols in its upright font, and ^x, _x, ^{…}, _{…} become
// super- and subscripts. Text outside $…$ keeps the chart's font.
const MATH_LETTER = /[A-Za-z\u0391-\u03A9\u03B1-\u03C9\u03D5\u03F5]/;
const FONT_MATH_IT = "KaTeX_Math, 'Times New Roman', serif";
const FONT_MATH_RM = "KaTeX_Main, 'Times New Roman', serif";

function mathRuns(src) {
  const runs = [];
  const push = (s, kind, level) => {
    const last = runs[runs.length - 1];
    if (last && last.kind === kind && last.level === level) last.s += s;
    else runs.push({ s, kind, level });
  };
  for (const part of src.split(/(\$[^$]*\$)/)) {
    if (!(part.length >= 2 && part.startsWith("$") && part.endsWith("$"))) {
      if (part) push(part, "text", 0);
      continue;
    }
    const m = part.slice(1, -1);
    for (let i = 0; i < m.length; i++) {
      let body = m[i], level = 0;
      if ((body === "^" || body === "_") && i + 1 < m.length) {
        level = body === "^" ? 1 : -1;
        if (m[i + 1] === "{") {
          const j = m.indexOf("}", i + 2);
          const end = j < 0 ? m.length : j;
          body = m.slice(i + 2, end);
          i = end;
        } else {
          body = m[i + 1];
          i += 1;
        }
      }
      for (const ch of body) push(ch, MATH_LETTER.test(ch) ? "it" : "rm", level);
    }
  }
  return runs;
}

function mtext(x, y, src, attrs = {}) {
  const t = text(x, y, "", attrs);
  const fs = +(attrs["font-size"] || 10);
  let shift = 0;
  for (const run of mathRuns(src)) {
    const span = el("tspan", {});
    const target = run.level > 0 ? -0.38 * fs : run.level < 0 ? 0.25 * fs : 0;
    if (target !== shift) {
      span.setAttribute("dy", (target - shift).toFixed(2));
      shift = target;
    }
    if (run.kind !== "text") {
      span.setAttribute("font-family", run.kind === "it" ? FONT_MATH_IT : FONT_MATH_RM);
      span.setAttribute("font-size", (fs * (run.level ? 0.86 : 1.2)).toFixed(1));
      if (run.kind === "it") span.setAttribute("font-style", "italic");
    }
    span.textContent = run.s;
    t.appendChild(span);
  }
  return t;
}

/** Polyline through [x,y] screen points. */
function path(points, attrs) {
  return el("polyline", {
    points: points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "),
    fill: "none",
    "stroke-linejoin": "round",
    "stroke-linecap": "round",
    ...attrs,
  });
}

function polygon(points, attrs) {
  return el("polygon", {
    points: points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" "),
    ...attrs,
  });
}

/** Group clipped to the plot rectangle, so curves never spill over the axes. */
let clipSeq = 0;
function clipGroup(svg, x, y, w, h) {
  const id = `clip-${++clipSeq}`;
  const cp = el("clipPath", { id });
  cp.appendChild(el("rect", { x, y, width: w, height: h }));
  svg.appendChild(cp);
  const g = el("g", { "clip-path": `url(#${id})` });
  svg.appendChild(g);
  return g;
}

/** Fixed decimals with a typographic minus. */
function num(v, digits = 2) {
  const s = Math.abs(v).toFixed(digits);
  return v < 0 && +s !== 0 ? `−${s}` : s;
}

/** Three significant digits with a typographic minus. */
function sig3(v) {
  const a = Math.abs(v);
  const s = a >= 1000 ? Math.round(a).toLocaleString("en-US") : a === 0 ? "0" : String(+a.toPrecision(3));
  return v < 0 && s !== "0" ? `−${s}` : s;
}

function axisFrame(svg, M, W, H) {
  svg.appendChild(el("line", {
    x1: M.l, y1: H - M.b, x2: W - M.r, y2: H - M.b, stroke: INK, "stroke-width": 1.2, opacity: 0.5,
  }));
  svg.appendChild(el("line", {
    x1: M.l, y1: M.t, x2: M.l, y2: H - M.b, stroke: INK, "stroke-width": 1.2, opacity: 0.5,
  }));
}

function gridY(svg, M, W, y, label) {
  svg.appendChild(el("line", {
    x1: M.l, y1: y, x2: W - M.r, y2: y, stroke: INK, "stroke-width": 0.6, opacity: 0.14,
  }));
  svg.appendChild(text(M.l - 7, y + 3.5, label, { "text-anchor": "end", "font-size": 9 }));
}

function gridX(svg, M, H, x, label) {
  svg.appendChild(el("line", {
    x1: x, y1: M.t, x2: x, y2: H - M.b, stroke: INK, "stroke-width": 0.6, opacity: 0.1,
  }));
  svg.appendChild(text(x, H - M.b + 14, label, { "text-anchor": "middle", "font-size": 9 }));
}

function xTitle(svg, M, W, H, str) {
  svg.appendChild(mtext((M.l + W - M.r) / 2, H - 8, str,
    { "text-anchor": "middle", "font-size": 10, opacity: 0.7 }));
}

function yTitle(svg, M, H, str) {
  const cy = (M.t + H - M.b) / 2;
  svg.appendChild(mtext(13, cy, str, {
    "text-anchor": "middle", "font-size": 10, opacity: 0.7, transform: `rotate(-90 13 ${cy})`,
  }));
}

function marker(g, x, y, color, r = 5) {
  g.appendChild(el("circle", { cx: x, cy: y, r, fill: color, stroke: "#fff", "stroke-width": 1.6 }));
}

const HALO = { stroke: "rgba(255,255,255,0.85)", "stroke-width": 3, "paint-order": "stroke" };

// ============================================================
// Widget #1 — discounted constraints are short-sighted
//
// Corridor of N cells, start at cell 0. A stationary policy steps forward
// with probability p and back otherwise (reflecting at both ends).
//   reward r(s) = s / (N - 1)        cost c(s) = 1 in the last K cells
// Long-run quantities use the stationary distribution, which is geometric
// with ratio p / (1 - p). Discounted quantities use the normalized
// occupancy d = (1 - γ) Σ γ^t μ_t, which solves (I - γ Pᵀ) d = (1 - γ) e₀,
// a tridiagonal system. Both costs increase with p, so the best policy
// under either constraint is the largest p that meets the budget.
// ============================================================
(function () {
  const root = document.getElementById("corridor-widget");
  if (!root) return;

  const N = 30, K = 6;
  const P_LO = 0.3, P_HI = 0.99;
  const isHazard = (s) => s >= N - K;
  const reward = (s) => s / (N - 1);

  function longRun(p) {
    const lr = Math.log(p / (1 - p));
    const shift = lr > 0 ? (N - 1) * lr : 0; // keep the exponents <= 0
    let Z = 0, R = 0, C = 0;
    for (let s = 0; s < N; s++) {
      const w = Math.exp(s * lr - shift);
      Z += w;
      R += w * reward(s);
      if (isHazard(s)) C += w;
    }
    return { R: R / Z, C: C / Z };
  }

  function discounted(p, g) {
    // Thomas algorithm on (I - γPᵀ) d = (1 - γ) e₀
    const cp = new Float64Array(N), dp = new Float64Array(N);
    for (let s = 0; s < N; s++) {
      const lower = s > 0 ? -g * p : 0;           // inflow from s - 1 stepping forward
      const upper = s < N - 1 ? -g * (1 - p) : 0;  // inflow from s + 1 stepping back
      const diag = 1 - (s === 0 ? g * (1 - p) : 0) - (s === N - 1 ? g * p : 0);
      const rhs = s === 0 ? 1 - g : 0;
      const m = s > 0 ? diag - lower * cp[s - 1] : diag;
      cp[s] = upper / m;
      dp[s] = (rhs - (s > 0 ? lower * dp[s - 1] : 0)) / m;
    }
    const d = new Float64Array(N);
    d[N - 1] = dp[N - 1];
    for (let s = N - 2; s >= 0; s--) d[s] = dp[s] - cp[s] * d[s + 1];
    let R = 0, C = 0;
    for (let s = 0; s < N; s++) {
      R += d[s] * reward(s);
      if (isHazard(s)) C += d[s];
    }
    return { R, C };
  }

  function largestFeasible(cost, l) {
    let lo = 0.001, hi = P_HI;
    if (cost(hi) <= l) return hi;
    if (cost(lo) > l) return lo;
    for (let i = 0; i < 60; i++) {
      const mid = 0.5 * (lo + hi);
      if (cost(mid) <= l) lo = mid; else hi = mid;
    }
    return lo;
  }

  /** P(s_t in hazard) for t = 0..T, starting from cell 0. */
  function hazardOverTime(p, T) {
    let mu = new Float64Array(N), nx = new Float64Array(N);
    mu[0] = 1;
    const out = new Float64Array(T + 1);
    for (let t = 0; t <= T; t++) {
      let h = 0;
      for (let s = N - K; s < N; s++) h += mu[s];
      out[t] = h;
      nx.fill(0);
      for (let s = 0; s < N; s++) {
        nx[Math.min(s + 1, N - 1)] += p * mu[s];
        nx[Math.max(s - 1, 0)] += (1 - p) * mu[s];
      }
      [mu, nx] = [nx, mu];
    }
    return out;
  }

  const polSvg = document.getElementById("cw-policies");
  const timeSvg = document.getElementById("cw-time");
  const gIn = document.getElementById("cw-gamma");
  const lIn = document.getElementById("cw-budget");
  const gOut = document.getElementById("cw-gamma-out");
  const lOut = document.getElementById("cw-budget-out");
  const out = (id) => document.getElementById(id);

  const W = 460, H = 250;

  function drawPolicies(gamma, l, pAvg, pDisc) {
    const M = { l: 44, r: 12, t: 14, b: 38 };
    polSvg.innerHTML = "";
    const sx = (p) => M.l + ((p - P_LO) / (P_HI - P_LO)) * (W - M.l - M.r);
    const sy = (c) => H - M.b - c * (H - M.t - M.b);

    for (const c of [0, 0.25, 0.5, 0.75, 1]) gridY(polSvg, M, W, sy(c), c.toFixed(2));
    for (const p of [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]) gridX(polSvg, M, H, sx(p), p.toFixed(1));
    axisFrame(polSvg, M, W, H);

    const plot = clipGroup(polSvg, M.l, M.t, W - M.l - M.r, H - M.t - M.b);

    // policies the discounted constraint admits but the long-run budget rules out
    if (pDisc > pAvg + 1e-6) {
      plot.appendChild(el("rect", {
        x: sx(pAvg), y: M.t, width: sx(pDisc) - sx(pAvg), height: H - M.t - M.b,
        fill: C_COST, opacity: 0.09,
      }));
    }

    const ps = Array.from({ length: 140 }, (_, i) => P_LO + (i / 139) * (P_HI - P_LO));
    plot.appendChild(path(ps.map((p) => [sx(p), sy(longRun(p).C)]), { stroke: C_COST, "stroke-width": 2.4 }));
    plot.appendChild(path(ps.map((p) => [sx(p), sy(discounted(p, gamma).C)]), {
      stroke: C_DISC, "stroke-width": 2.2, "stroke-dasharray": "6 4",
    }));
    plot.appendChild(el("line", {
      x1: M.l, y1: sy(l), x2: W - M.r, y2: sy(l),
      stroke: INK, "stroke-width": 1.4, "stroke-dasharray": "5 4", opacity: 0.8,
    }));

    // the long-run cost of the policy the discounted constraint picks
    const cDisc = longRun(pDisc).C;
    plot.appendChild(el("line", {
      x1: sx(pDisc), y1: sy(l), x2: sx(pDisc), y2: sy(cDisc),
      stroke: C_COST, "stroke-width": 1.4, "stroke-dasharray": "2 3",
    }));
    marker(plot, sx(pDisc), sy(cDisc), C_COST, 4);
    marker(plot, sx(pAvg), sy(l), C_REWARD);
    marker(plot, sx(pDisc), sy(l), C_DISC);

    const right = sx(pDisc) > W - M.r - 120;
    polSvg.appendChild(text(sx(pDisc) + (right ? -8 : 8), Math.max(M.t + 10, sy(cDisc) + 4),
      `long-run cost ${cDisc.toFixed(2)}`, {
        fill: C_COST, "font-size": 9.5, "font-weight": 600, ...(right ? { "text-anchor": "end" } : {}), ...HALO,
      }));
    polSvg.appendChild(mtext(W - M.r - 4, sy(l) - 6, `budget $l$ = ${l.toFixed(2)}`,
      { "text-anchor": "end", "font-size": 9, ...HALO }));

    xTitle(polSvg, M, W, H, "probability $p$ of stepping forward");
    yTitle(polSvg, M, H, "cost per step");
  }

  function drawTime(gamma, l, pAvg, pDisc) {
    const M = { l: 44, r: 12, t: 14, b: 38 };
    timeSvg.innerHTML = "";
    const T = Math.round(4 / (1 - gamma));
    const sx = (t) => M.l + (t / T) * (W - M.l - M.r);
    const sy = (c) => H - M.b - c * (H - M.t - M.b);

    for (const c of [0, 0.25, 0.5, 0.75, 1]) gridY(timeSvg, M, W, sy(c), c.toFixed(2));
    const step = T / 4;
    for (let k = 0; k <= 4; k++) gridX(timeSvg, M, H, sx(k * step), String(Math.round(k * step)));
    axisFrame(timeSvg, M, W, H);

    const plot = clipGroup(timeSvg, M.l, M.t, W - M.l - M.r, H - M.t - M.b);
    const stride = Math.max(1, Math.floor(T / 300));
    const ts = [];
    for (let t = 0; t <= T; t += stride) ts.push(t);

    // discount weight γ^t, scaled to 1 at t = 0
    plot.appendChild(polygon(
      [[sx(0), sy(0)], ...ts.map((t) => [sx(t), sy(Math.pow(gamma, t))]), [sx(ts[ts.length - 1]), sy(0)]],
      { fill: "rgba(44,62,80,0.16)" },
    ));

    plot.appendChild(el("line", {
      x1: M.l, y1: sy(l), x2: W - M.r, y2: sy(l),
      stroke: INK, "stroke-width": 1.4, "stroke-dasharray": "5 4", opacity: 0.8,
    }));

    const hd = hazardOverTime(pDisc, T);
    const ha = hazardOverTime(pAvg, T);
    plot.appendChild(path(ts.map((t) => [sx(t), sy(ha[t])]), { stroke: C_REWARD, "stroke-width": 2.4 }));
    plot.appendChild(path(ts.map((t) => [sx(t), sy(hd[t])]), { stroke: C_DISC, "stroke-width": 2.4 }));

    // end-of-curve labels: above the curve unless that collides with the top, the budget
    // line or the other label, in which case below
    const yb = sy(l);
    const place = (y, avoid) => {
      const above = y - 6, below = y + 14;
      const clash = (v) => v < M.t + 10 || Math.abs(v - 3 - yb) < 9 || avoid.some((a) => Math.abs(v - a) < 13);
      return clash(above) && !clash(below) ? below : above;
    };
    const yd = place(sy(hd[T]), []);
    const ya = place(sy(ha[T]), [yd]);
    timeSvg.appendChild(mtext(W - M.r - 4, yd, `discounted pick, $p$ = ${pDisc.toFixed(3)}`,
      { "text-anchor": "end", "font-size": 9.5, "font-weight": 600, fill: C_DISC, ...HALO }));
    timeSvg.appendChild(mtext(W - M.r - 4, ya, `average pick, $p$ = ${pAvg.toFixed(3)}`,
      { "text-anchor": "end", "font-size": 9.5, "font-weight": 600, fill: "#2f86c0", ...HALO }));
    timeSvg.appendChild(mtext(sx(0) + 6, M.t + 13, "$γ^t$", { "font-size": 10, opacity: 0.65 }));

    xTitle(timeSvg, M, W, H, "step $t$");
    yTitle(timeSvg, M, H, "Pr(in hazard at step $t$)");
  }

  function update() {
    const horizon = Math.pow(10, +gIn.value);
    const gamma = 1 - 1 / horizon;
    const l = +lIn.value;
    gOut.textContent = gamma.toFixed(3);
    lOut.textContent = l.toFixed(2);

    const pAvg = largestFeasible((p) => longRun(p).C, l);
    const pDisc = largestFeasible((p) => discounted(p, gamma).C, l);
    drawPolicies(gamma, l, pAvg, pDisc);
    drawTime(gamma, l, pAvg, pDisc);

    const a = longRun(pAvg), d = longRun(pDisc);
    const ratio = d.C / l;
    out("cw-pavg").textContent = pAvg.toFixed(3);
    out("cw-cavg").textContent = a.C.toFixed(2);
    out("cw-pdisc").textContent = pDisc.toFixed(3);
    out("cw-cdisc").textContent = d.C.toFixed(2);
    out("cw-ratio").textContent = `${ratio.toFixed(1)}×`;
    out("cw-rdisc").textContent = d.R.toFixed(2);
    out("cw-ravg").textContent = a.R.toFixed(2);
    out("cw-flag").classList.toggle("flag", ratio > 1.05);
  }

  gIn.addEventListener("input", update);
  lIn.addEventListener("input", update);
  update();
})();

// ============================================================
// Widget #2 — penalty multipliers on 2ϵ·E[D_TV(π'‖π)]
//   CPO (discounted, rescaled by 1 - γ):  γ / (1 - γ)
//   ATRPO (Kemeny's constant):            κ* = Σ_{k≥1} 1 / (1 - λ_k)
//   ACPO (Lemma 3.3):                     σ* = max_{k≥1} (1 - λ_k)^(-1/2)
// for a lazy random walk on a ring of n states, λ_k = (1 + cos(2πk/n)) / 2,
// which gives σ* = 1 / sin(π/n) and κ* = (n² - 1) / 3.
// ============================================================
(function () {
  const svg = document.getElementById("bw-svg");
  if (!svg) return;
  const nIn = document.getElementById("bw-n");
  const gIn = document.getElementById("bw-gamma");
  const nOut = document.getElementById("bw-n-out");
  const gOut = document.getElementById("bw-gamma-out");
  const out = (id) => document.getElementById(id);

  const W = 640, H = 330;
  const M = { l: 58, r: 118, t: 16, b: 50 };
  const X0 = Math.log10(2), X1 = 5; // log10 of the effective horizon 1/(1 - γ)
  const Y0 = 0, Y1 = 5;             // log10 of the multiplier
  const sx = (lh) => M.l + ((lh - X0) / (X1 - X0)) * (W - M.l - M.r);
  const sy = (ly) => H - M.b - ((ly - Y0) / (Y1 - Y0)) * (H - M.t - M.b);
  const POW = ["1", "10", "100", "10³", "10⁴", "10⁵"];

  const LINES = [
    { id: "cpo", label: "CPO bound, $γ/(1−γ)$", color: C_DISC },
    { id: "kemeny", label: "ATRPO bound, $κ^⋆$", color: C_REC },
    { id: "acpo", label: "ACPO bound, $σ^⋆$", color: C_COST },
  ];

  function render() {
    const n = +nIn.value;
    const u = +gIn.value;
    const gamma = 1 - Math.pow(10, -u);
    nOut.textContent = String(n);
    gOut.textContent = gamma.toFixed(Math.max(1, Math.ceil(u - 1e-9))); // 0.9, 0.99, 0.999 at the decades

    const sigma = 1 / Math.sin(Math.PI / n);
    const kemeny = (n * n - 1) / 3;
    const cpoAt = gamma / (1 - gamma);

    svg.innerHTML = "";
    for (let k = 0; k <= 5; k++) gridY(svg, M, W, sy(k), POW[k]);
    [[1, "0.9"], [2, "0.99"], [3, "0.999"], [4, "0.9999"], [5, "0.99999"]].forEach(([lh, lab]) => {
      gridX(svg, M, H, sx(lh), lab);
    });
    axisFrame(svg, M, W, H);
    const plot = clipGroup(svg, M.l, M.t, W - M.l - M.r, H - M.t - M.b);

    const lhs = Array.from({ length: 200 }, (_, i) => X0 + (i / 199) * (X1 - X0));
    plot.appendChild(path(lhs.map((lh) => [sx(lh), sy(Math.log10(Math.pow(10, lh) - 1))]), {
      stroke: C_DISC, "stroke-width": 2.6,
    }));
    plot.appendChild(el("line", {
      x1: M.l, y1: sy(Math.log10(kemeny)), x2: W - M.r, y2: sy(Math.log10(kemeny)),
      stroke: C_REC, "stroke-width": 2.4,
    }));
    plot.appendChild(el("line", {
      x1: M.l, y1: sy(Math.log10(sigma)), x2: W - M.r, y2: sy(Math.log10(sigma)),
      stroke: C_COST, "stroke-width": 2.6,
    }));

    // marker at the selected discount factor
    plot.appendChild(el("line", {
      x1: sx(u), y1: M.t, x2: sx(u), y2: H - M.b,
      stroke: INK, "stroke-width": 1.3, "stroke-dasharray": "5 4", opacity: 0.7,
    }));
    marker(plot, sx(u), sy(Math.log10(cpoAt)), C_DISC);
    marker(plot, sx(u), sy(Math.log10(kemeny)), C_REC);
    marker(plot, sx(u), sy(Math.log10(sigma)), C_COST);

    // line labels in the right margin, pushed apart when they collide
    const labels = [
      { y: sy(Math.min(Y1, Math.log10(Math.pow(10, X1) - 1))), ...LINES[0] },
      { y: sy(Math.log10(kemeny)), ...LINES[1] },
      { y: sy(Math.log10(sigma)), ...LINES[2] },
    ].sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) {
      if (labels[i].y - labels[i - 1].y < 14) labels[i].y = labels[i - 1].y + 14;
    }
    for (const lb of labels) {
      svg.appendChild(mtext(W - M.r + 8, Math.min(H - M.b, Math.max(M.t + 8, lb.y + 3.5)), lb.label, {
        fill: lb.color, "font-size": 9.5, "font-weight": 600,
      }));
    }

    xTitle(svg, M, W, H - 14, "discount factor $γ$ (log scale in $1/(1−γ)$)");
    yTitle(svg, M, H, "penalty multiplier");

    out("bw-g").textContent = gOut.textContent;
    out("bw-cpo").textContent = sig3(cpoAt);
    out("bw-kem").textContent = sig3(kemeny);
    out("bw-sig").textContent = sig3(sigma);
    const ratio = cpoAt / sigma;
    out("bw-cmp").innerHTML = ratio >= 1
      ? `ACPO's penalty is <b>${sig3(ratio)}×</b> smaller than CPO's`
      : `CPO's penalty is <b>${sig3(1 / ratio)}×</b> smaller at this ${tex("\\gamma")}`;
  }

  nIn.addEventListener("input", render);
  gIn.addEventListener("input", render);
  render();
})();

// ============================================================
// Widget #3 — one ACPO update in a two-parameter policy space
// Linearized problem (Eq. 13) with x = θ - θ_k:
//   max gᵀx  s.t.  c + aᵀx ≤ 0,  ½ xᵀHx ≤ δ
// - feasible, constraint slack:   x = √(2δ/q) H⁻¹g           (q = gᵀH⁻¹g)
// - feasible, constraint binding: x is the end point of the chord
//   {aᵀx = -c} ∩ {½xᵀHx = δ} with the larger gᵀx
// - infeasible (c > √(2δ s), s = aᵀH⁻¹a): recovery step of Eq. 16
// ============================================================
(function () {
  const svg = document.getElementById("uw-svg");
  if (!svg) return;
  const cIn = document.getElementById("uw-c");
  const angIn = document.getElementById("uw-angle");
  const tIn = document.getElementById("uw-t");
  const cOut = document.getElementById("uw-c-out");
  const angOut = document.getElementById("uw-angle-out");
  const tOut = document.getElementById("uw-t-out");
  const tRow = document.getElementById("uw-t-row");
  const modeEls = [...document.querySelectorAll("#uw-modes [data-mode]")];
  const out = (id) => document.getElementById(id);

  const DELTA = 0.5;
  const ROT = (30 * Math.PI) / 180, H1 = 1.0, H2 = 3.2; // H = R diag(H1, H2) Rᵀ
  const cr = Math.cos(ROT), sr = Math.sin(ROT);
  const Hm = [
    [H1 * cr * cr + H2 * sr * sr, (H1 - H2) * cr * sr],
    [(H1 - H2) * cr * sr, H1 * sr * sr + H2 * cr * cr],
  ];
  const det = Hm[0][0] * Hm[1][1] - Hm[0][1] * Hm[1][0];
  const Hi = [[Hm[1][1] / det, -Hm[0][1] / det], [-Hm[1][0] / det, Hm[0][0] / det]];
  const G_DEG = 78;

  const mv = (A, v) => [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1];
  const add = (u, v) => [u[0] + v[0], u[1] + v[1]];
  const mul = (u, k) => [u[0] * k, u[1] * k];
  const dir = (deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const kl = (x) => 0.5 * dot(x, mv(Hm, x));

  function solve(c, angle, t) {
    const g = dir(G_DEG), a = dir(G_DEG - angle);
    const Hg = mv(Hi, g), Ha = mv(Hi, a);
    const q = dot(g, Hg), s = dot(a, Ha);
    const trpo = mul(Hg, Math.sqrt((2 * DELTA) / q));
    const rec0 = mul(Hg, -Math.sqrt((2 * DELTA) / q)); // t = 0: against the reward gradient
    const rec1 = mul(Ha, -Math.sqrt((2 * DELTA) / s)); // t = 1: CPO's cost-only recovery
    const base = { g, a, trpo, rec0, rec1 };

    if (c - Math.sqrt(2 * DELTA * s) > 1e-12) {
      return { ...base, mode: "recovery", x: add(mul(rec1, t), mul(rec0, 1 - t)) };
    }
    if (c + dot(a, trpo) <= 0) {
      return { ...base, mode: "free", x: trpo, lambda: Math.sqrt(q / (2 * DELTA)), mu: 0 };
    }
    const x0 = mul(a, -c); // closest point of the boundary line to θ_k (|a| = 1)
    const u = [-a[1], a[0]];
    const Hu = mv(Hm, u);
    const A2 = 0.5 * dot(u, Hu), B = dot(x0, Hu), C0 = kl(x0) - DELTA;
    const root = Math.sqrt(Math.max(0, B * B - 4 * A2 * C0));
    const p1 = add(x0, mul(u, (-B + root) / (2 * A2)));
    const p2 = add(x0, mul(u, (-B - root) / (2 * A2)));
    const x = dot(g, p1) >= dot(g, p2) ? p1 : p2;
    // KKT stationarity λHx + μa = g, solved by Cramer's rule
    const Hx = mv(Hm, x);
    const D = Hx[0] * a[1] - Hx[1] * a[0];
    const ok = Math.abs(D) > 1e-9;
    return {
      ...base, mode: "active", x,
      lambda: ok ? (g[0] * a[1] - g[1] * a[0]) / D : NaN,
      mu: ok ? (Hx[0] * g[1] - Hx[1] * g[0]) / D : NaN,
    };
  }

  const S = 480, R = 1.5;
  const sc = S / (2 * R);
  const X = (x) => S / 2 + x * sc;
  const Y = (y) => S / 2 - y * sc;
  const P = (v) => [X(v[0]), Y(v[1])];

  /** Part of the square [-R, R]² where c + aᵀx > 0, plus the boundary segment. */
  function violatedRegion(a, c) {
    const sq = [[-R, -R], [R, -R], [R, R], [-R, R]];
    const f = (p) => c + dot(a, p);
    const poly = [], cut = [];
    for (let i = 0; i < 4; i++) {
      const A = sq[i], B = sq[(i + 1) % 4];
      const fa = f(A), fb = f(B);
      if (fa > 0) poly.push(A);
      if ((fa > 0) !== (fb > 0)) {
        const k = fa / (fa - fb);
        const pt = [A[0] + k * (B[0] - A[0]), A[1] + k * (B[1] - A[1])];
        poly.push(pt);
        cut.push(pt);
      }
    }
    return { poly, cut };
  }

  function arrow(g, from, to, color, width) {
    const [x1, y1] = P(from), [x2, y2] = P(to);
    const ang = Math.atan2(y2 - y1, x2 - x1), L = 11;
    g.appendChild(el("line", {
      x1, y1, x2: x2 - Math.cos(ang) * L * 0.7, y2: y2 - Math.sin(ang) * L * 0.7,
      stroke: color, "stroke-width": width, "stroke-linecap": "round",
    }));
    g.appendChild(polygon([
      [x2, y2],
      [x2 - L * Math.cos(ang - 0.42), y2 - L * Math.sin(ang - 0.42)],
      [x2 - L * Math.cos(ang + 0.42), y2 - L * Math.sin(ang + 0.42)],
    ], { fill: color }));
  }

  function label(g, v, str, color, offset = [0, 0], anchor = "middle") {
    const [x, y] = P(v);
    g.appendChild(mtext(x + offset[0], y + offset[1], str, {
      fill: color, "font-size": 12.5, "font-weight": 600, "text-anchor": anchor, ...HALO,
    }));
  }

  function render() {
    const c = +cIn.value, angle = +angIn.value, t = +tIn.value;
    cOut.textContent = num(c);
    angOut.textContent = `${angle}°`;
    tOut.textContent = t.toFixed(2);

    const r = solve(c, angle, t);
    svg.innerHTML = "";

    for (let v = -1.5; v <= 1.5001; v += 0.5) {
      svg.appendChild(el("line", { x1: X(v), y1: 0, x2: X(v), y2: S, stroke: INK, "stroke-width": 0.6, opacity: 0.08 }));
      svg.appendChild(el("line", { x1: 0, y1: Y(v), x2: S, y2: Y(v), stroke: INK, "stroke-width": 0.6, opacity: 0.08 }));
    }

    // trust region ½xᵀHx ≤ δ, drawn in H's eigenbasis
    const ell = [];
    for (let i = 0; i <= 120; i++) {
      const th = (i / 120) * 2 * Math.PI;
      const e1 = Math.sqrt((2 * DELTA) / H1) * Math.cos(th), e2 = Math.sqrt((2 * DELTA) / H2) * Math.sin(th);
      ell.push(P([cr * e1 - sr * e2, sr * e1 + cr * e2]));
    }
    svg.appendChild(polygon(ell, { fill: "rgba(93,173,226,0.16)", stroke: C_TR, "stroke-width": 1.8 }));

    // linearized cost above its limit
    const { poly, cut } = violatedRegion(r.a, c);
    if (poly.length >= 3) svg.appendChild(polygon(poly.map(P), { fill: "rgba(193,101,78,0.14)" }));
    if (cut.length === 2) {
      svg.appendChild(path(cut.map(P), { stroke: C_COST, "stroke-width": 1.8, "stroke-dasharray": "7 4" }));
    }

    const tip = (v, k) => mul(v, k);
    arrow(svg, [0, 0], tip(r.g, 0.62), C_REWARD, 2.6);
    arrow(svg, [0, 0], tip(r.a, 0.62), C_COST, 2.6);

    if (r.mode === "recovery") {
      svg.appendChild(path([P(r.rec0), P(r.rec1)], { stroke: C_REC, "stroke-width": 2, "stroke-dasharray": "4 4" }));
      marker(svg, ...P(r.rec0), C_REC, 3.5);
      marker(svg, ...P(r.rec1), C_REC, 3.5);
    }
    if (r.mode !== "free") {
      svg.appendChild(el("circle", {
        cx: X(r.trpo[0]), cy: Y(r.trpo[1]), r: 5.5, fill: "#fff", stroke: C_TR, "stroke-width": 2,
      }));
    }
    arrow(svg, [0, 0], r.x, INK, 2.8);
    marker(svg, ...P(r.x), INK, 5.5);
    svg.appendChild(el("circle", { cx: X(0), cy: Y(0), r: 4, fill: INK }));

    // labels last, so they sit above the geometry
    label(svg, tip(r.g, 0.62), "$g$", "#2f86c0", [12 * r.g[0], -12 * r.g[1] + 4]);
    label(svg, tip(r.a, 0.62), "$a$", "#9a4532", [12 * r.a[0], -12 * r.a[1] + 4]);
    label(svg, [0, 0], "$θ_k$", INK, [-13, 17]);
    if (r.mode !== "free") {
      const ts = r.trpo[0] >= 0 ? 1 : -1;
      label(svg, r.trpo, "reward-only step", C_TR, [10 * ts, 4], ts > 0 ? "start" : "end");
    }
    if (r.mode === "recovery") {
      // the step lies on the recovery segment; label the segment's ends on its outer side
      const seg = [r.rec1[0] - r.rec0[0], r.rec1[1] - r.rec0[1]];
      const len = Math.hypot(seg[0], seg[1]);
      const mid = mul(add(r.rec0, r.rec1), 0.5);
      let nrm = len > 1e-9 ? [-seg[1] / len, seg[0] / len] : mul(mid, 1 / (Math.hypot(mid[0], mid[1]) || 1));
      if (dot(nrm, mid) < 0) nrm = mul(nrm, -1);
      const off = [nrm[0] * 22, -nrm[1] * 22 + 4];
      if (len < 0.25) {
        label(svg, mid, "$t = 0 … 1$", C_REC, off);
      } else {
        label(svg, r.rec1, "$t = 1$ (CPO)", C_REC, off);
        label(svg, r.rec0, "$t = 0$", C_REC, off);
      }
    } else {
      const xs = r.x[0] >= 0 ? 1 : -1;
      label(svg, r.x, "ACPO step", INK, [10 * xs, -10], xs > 0 ? "start" : "end");
    }
    tRow.classList.toggle("muted", r.mode !== "recovery");
    for (const m of modeEls) m.hidden = m.dataset.mode !== r.mode;

    const dR = dot(r.g, r.x), cost = c + dot(r.a, r.x);
    const used = kl(r.x) / DELTA;
    out("uw-dr").textContent = num(dR);
    out("uw-cost").textContent = num(cost);
    out("uw-used").textContent = `${Math.round(used * 100)}%`;
    out("uw-mult").textContent = r.mode === "recovery" || !Number.isFinite(r.lambda)
      ? "—" : `${num(r.lambda)}, ${num(r.mu)}`;
  }

  cIn.addEventListener("input", render);
  angIn.addEventListener("input", render);
  tIn.addEventListener("input", render);
  render();
})();

// ============================================================
// Widgets #4/#5 — learning curves digitized from the paper
// FIGURE_DATA (data.js) holds, per task and metric, the paper's axis limits
// and ticks, and per method three rows [mean, mean - std, mean + std] on a
// shared grid of 92 bins over 0.225 .. 9.375 (x 10^4 iterations).
// ============================================================
const BASELINE_COLORS = {
  ATRPO: "#5dade2", PPO: "#d19a2a", CPO: "#5fa855", PCPO: "#9b7fbf", "BVF-PPO": "#45b5aa", ACPO: "#c1654e",
};
const RECOVERY_COLORS = {
  "t = 0": "#5dade2", "t = 0.25": "#d19a2a", "t = 0.5": "#5fa855", "t = 0.75": "#9b7fbf", "t = 1": "#c1654e",
};
const TASK_INFO = {
  "point-gather": String.raw`Point mass (\(S \subseteq \mathbb{R}^9\), \(A \subseteq \mathbb{R}^2\)) rewarded for collecting green balls; the constraint limits how often it collects red ones.`,
  "point-circle": String.raw`Point mass (\(S \subseteq \mathbb{R}^9\), \(A \subseteq \mathbb{R}^2\)) rewarded for running along a circle; the constraint limits how often the circle grows wider than allowed.`,
  "ant-gather": String.raw`Ant robot (\(S \subseteq \mathbb{R}^{32}\), \(A \subseteq \mathbb{R}^8\)) rewarded for collecting green balls; the constraint limits how often it collects red ones.`,
  "ant-circle": String.raw`Ant robot (\(S \subseteq \mathbb{R}^{32}\), \(A \subseteq \mathbb{R}^8\)) rewarded for running along a circle; the constraint limits how often the circle grows wider than allowed.`,
  bottleneck: String.raw`Vehicles merging into a bottleneck (\(S \subseteq \mathbb{R}^{71}\), \(A \subseteq \mathbb{R}^{16}\)), rewarded for throughput; the constraint limits how long uncontrolled vehicles drive slowly.`,
  grid: String.raw`Traffic lights of a 3×3 road grid (\(S \subseteq \mathbb{R}^{96}\), \(A \subseteq \mathbb{R}^4\)), rewarded for throughput; the constraint limits lights staying red for more than 5 s in a row.`,
};

/** Method names: the recovery settings "t = …" are math. */
const nameHtml = (nm) => (nm.startsWith("t = ") ? tex(nm) : escapeHtml(nm));

function initCurves(prefix, study, colors, ours) {
  const tabsEl = document.getElementById(`${prefix}-tabs`);
  const rewardSvg = document.getElementById(`${prefix}-reward`);
  const costSvg = document.getElementById(`${prefix}-cost`);
  const legendEl = document.getElementById(`${prefix}-legend`);
  const noteEl = document.getElementById(`${prefix}-note`);
  const tableEl = document.getElementById(`${prefix}-table`);
  if (!tabsEl || !rewardSvg || typeof FIGURE_DATA === "undefined") return;

  const GRID = FIGURE_DATA.x;
  const xs = Array.from({ length: GRID.n }, (_, i) => GRID.start + i * GRID.step);
  const XMIN = GRID.start - GRID.step / 2, XMAX = GRID.start + (GRID.n - 0.5) * GRID.step;
  const visible = Object.fromEntries(study.legend.map((nm) => [nm, true]));
  let active = study.order[0];

  /** Index runs where mean and band are all defined. */
  function runs(rows) {
    const out = [];
    let cur = [];
    for (let i = 0; i < GRID.n; i++) {
      if (rows.every((r) => r[i] !== null)) cur.push(i);
      else if (cur.length) { out.push(cur); cur = []; }
    }
    if (cur.length) out.push(cur);
    return out;
  }

  function drawPanel(svg, panel, limit, yLabel) {
    const W = 460, H = 250;
    const M = { l: 50, r: 12, t: 12, b: 38 };
    svg.innerHTML = "";
    const [ymin, ymax] = panel.ylim;
    const sx = (x) => M.l + ((x - XMIN) / (XMAX - XMIN)) * (W - M.l - M.r);
    const sy = (y) => H - M.b - ((y - ymin) / (ymax - ymin)) * (H - M.t - M.b);

    for (const y of panel.yticks) gridY(svg, M, W, sy(y), sig3(y));
    for (const x of [2, 4, 6, 8]) gridX(svg, M, H, sx(x), String(x));
    axisFrame(svg, M, W, H);

    const plot = clipGroup(svg, M.l, M.t, W - M.l - M.r, H - M.t - M.b);
    const names = study.legend.filter((nm) => visible[nm] && panel.series[nm]);
    names.sort((a, b) => (a === ours) - (b === ours)); // ours on top

    for (const nm of names) {
      const [m, lo, hi] = panel.series[nm];
      for (const run of runs([m, lo, hi])) {
        const upper = run.map((i) => [sx(xs[i]), sy(hi[i])]);
        const lower = run.slice().reverse().map((i) => [sx(xs[i]), sy(lo[i])]);
        plot.appendChild(polygon(upper.concat(lower), { fill: colors[nm], opacity: nm === ours ? 0.2 : 0.13 }));
      }
    }
    for (const nm of names) {
      const [m, lo, hi] = panel.series[nm];
      for (const run of runs([m, lo, hi])) {
        plot.appendChild(path(run.map((i) => [sx(xs[i]), sy(m[i])]), {
          stroke: colors[nm], "stroke-width": nm === ours ? 2.6 : 1.7,
        }));
      }
    }

    if (limit !== null && limit !== undefined) {
      plot.appendChild(el("line", {
        x1: M.l, y1: sy(limit), x2: W - M.r, y2: sy(limit),
        stroke: INK, "stroke-width": 1.5, "stroke-dasharray": "6 4", opacity: 0.85,
      }));
      svg.appendChild(mtext(W - M.r - 4, sy(limit) - 5, `$l$ = ${sig3(limit)}`, {
        "text-anchor": "end", "font-size": 9.5, "font-weight": 600, ...HALO,
      }));
    }

    xTitle(svg, M, W, H, "iterations (×10⁴)");
    yTitle(svg, M, H, yLabel);
  }

  /** Mean of the last k defined bins (about the last 10^4 iterations for k = 10). */
  function tail(arr, k = 10) {
    const v = arr.filter((x) => x !== null).slice(-k);
    return v.reduce((s, x) => s + x, 0) / v.length;
  }

  function renderTable(task) {
    const limit = task.budget;
    const rows = study.legend
      .filter((nm) => task.reward.series[nm] && task.cost.series[nm])
      .map((nm) => ({ nm, R: tail(task.reward.series[nm][0]), C: tail(task.cost.series[nm][0]) }))
      .sort((a, b) => b.R - a.R);
    tableEl.innerHTML = rows.map(({ nm, R, C }) => {
      const over = (C - limit) / Math.abs(limit);
      const pill = C <= limit
        ? '<span class="ok-pill">within</span>'
        : `<span class="over-pill">+${over < 0.01 ? (over * 100).toFixed(1) : Math.round(over * 100)}%</span>`;
      const cls = [nm === ours ? "ours" : "", visible[nm] ? "" : "dim"].join(" ").trim();
      return `<tr class="${cls}" data-name="${escapeHtml(nm)}"><td><span class="swatch" style="background:${colors[nm]}"></span>${nameHtml(nm)}</td>` +
        `<td class="num">${sig3(R)}</td><td class="num">${sig3(C)}</td><td>${pill}</td></tr>`;
    }).join("");
  }

  function render() {
    const task = study.tasks[active];
    drawPanel(rewardSvg, task.reward, null, "average reward");
    drawPanel(costSvg, task.cost, task.budget, "average cost");
    noteEl.innerHTML = texify(`Figure ${task.figure}. ${TASK_INFO[active] || ""}`);
    renderTable(task);
  }

  study.order.forEach((key, i) => {
    const btn = document.createElement("button");
    btn.className = "tab" + (i === 0 ? " active" : "");
    btn.setAttribute("role", "tab");
    btn.textContent = study.tasks[key].label;
    btn.addEventListener("click", () => {
      tabsEl.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      active = key;
      render();
    });
    tabsEl.appendChild(btn);
  });

  for (const nm of study.legend) {
    const btn = document.createElement("button");
    btn.className = "rlegend active";
    btn.dataset.name = nm;
    btn.innerHTML = `<i style="background:${colors[nm]}"></i>${nameHtml(nm)}`;
    btn.setAttribute("aria-pressed", "true");
    btn.addEventListener("click", () => {
      visible[nm] = !visible[nm];
      btn.classList.toggle("active", visible[nm]);
      btn.setAttribute("aria-pressed", String(visible[nm]));
      render();
    });
    legendEl.appendChild(btn);
  }

  render();
}

if (typeof FIGURE_DATA !== "undefined") {
  initCurves("cv", FIGURE_DATA.baselines, BASELINE_COLORS, "ACPO");
  initCurves("rv", FIGURE_DATA.recovery, RECOVERY_COLORS, "t = 0.75");
}

// ---------- bibtex copy ----------
document.getElementById("copy-bib")?.addEventListener("click", async (e) => {
  const str = document.getElementById("bib-text").innerText;
  try {
    await navigator.clipboard.writeText(str);
    e.target.textContent = "copied!";
    setTimeout(() => (e.target.textContent = "copy"), 1500);
  } catch {
    e.target.textContent = "select + ⌘C";
  }
});

// ---------- color theme toggle (warm ⇄ blue) ----------
(function () {
  const KEY = "acpo-theme";
  const btns = [...document.querySelectorAll("#theme-toggle button")];
  if (!btns.length) return;
  function apply(t) {
    document.documentElement.setAttribute("data-theme", t);
    btns.forEach((b) => b.classList.toggle("active", b.dataset.setTheme === t));
    try { localStorage.setItem(KEY, t); } catch (e) {}
  }
  btns.forEach((b) => b.addEventListener("click", () => apply(b.dataset.setTheme)));
  apply("blue"); // toggle is occluded; force the blue palette as default
})();
