# ACPO project website

Static project page for the paper *ACPO: A Policy Optimization Algorithm for Average MDPs
with Constraints* (ICML 2024). Plain HTML/CSS/JS with no build step and no external media
beyond `media/logo.svg`. Every figure is inline SVG drawn in the browser, and the equations
are LaTeX rendered in the browser by [KaTeX](https://katex.org).

## Run locally

Open `index.html` in a browser, or serve the folder on your own machine only:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
# then visit http://127.0.0.1:8000
```

## Deploy on GitHub Pages

1. Push this folder to a GitHub repository (e.g. `acpo_web`, branch `main`).
2. In the repo settings, enable **Pages** and point it at the branch and root (`/`).
3. The included empty `.nojekyll` file tells Pages to serve the files as-is.

## Files

- `index.html`: page content and structure
- `style.css`: shared base styles (same theme system as the e-COP, MOPO and FPL pages) plus an
  ACPO-specific additions block
- `script.js`: LaTeX rendering, the five interactive widgets, bibtex copy, theme toggle
- `data.js`: learning curves digitized from the paper (generated, see below)
- `tools/digitize_figures.py`: regenerates `data.js` from the arXiv PDF
- `media/logo.svg`: favicon / footer mark
- `.nojekyll`: serve as-is on GitHub Pages

## Equations

Math in `index.html` is LaTeX: `\( … \)` for inline math and `\[ … \]` for display math.
A numbered equation goes in a box with its number in `data-eq`:

```html
<div class="eq" data-eq="(4)">\[
  J(\pi') - J(\pi) = \Eu{\substack{s\sim d_{\pi'} \\ a\sim\pi'}}\big[\bar A^\pi(s, a)\big]
\]</div>
```

Numbers follow the paper. `\Eu{…}` is a macro for an expectation with its subscripts stacked
underneath, as the paper typesets it; it is defined in `KATEX_MACROS` at the top of
`script.js`. Use `\lt` and `\gt` rather than `<` and `>`. On narrow screens `script.js`
shrinks display equations to fit, down to 60% of their size.

KaTeX 0.19.1 is loaded from jsDelivr, pinned to that version, with Subresource Integrity
hashes. If the CDN is unreachable the page still works and shows the LaTeX source. To move to
a newer KaTeX, change the version in the three URLs in the `<head>` and replace each
`integrity` value with the new file's hash:

```bash
V=0.19.1
for f in katex.min.css katex.min.js contrib/auto-render.min.js; do
  printf '%s sha384-' "$f"
  curl -sL "https://cdn.jsdelivr.net/npm/katex@$V/dist/$f" | openssl dgst -sha384 -binary | openssl base64 -A
  echo
done
```

Labels inside the SVG charts are plain SVG text. Math there is written between `$ … $`
(for example `"step $t$"`), and `script.js` sets it in KaTeX's math fonts with simple `^`
and `_` scripts.

## The widgets

**1. Discounted constraints are short-sighted.** A 30-cell corridor MDP with a hazard in the
last six cells and a one-parameter policy (probability `p` of stepping forward). For each
`γ` and budget `l` it finds the largest feasible `p` under the long-run average cost and
under the normalized discounted cost from the start state, and shows the long-run cost of
the discounted choice. Exact: the stationary distribution is geometric and the discounted
occupancy is one tridiagonal solve.

**2. Why a large discount factor is not the fix.** The multipliers on `2ε·E[D_TV]` in the
CPO bound (`γ/(1−γ)`, after rescaling by `1−γ`), the ATRPO bound (Kemeny's constant `κ*`)
and the ACPO bound (`σ*`, Lemma 3.3), for a lazy random walk on a ring of `n` states, where
`σ* = 1/sin(π/n)` and `κ* = (n²−1)/3` in closed form.

**3. One update, in two dimensions.** The linearized problem of Eq. 13 in a two-parameter
policy space with an anisotropic `H`. It reports which case applies (constraint slack,
binding, or infeasible), the step, and the multipliers from `λHx = g − μa`. In the
infeasible case it shows the recovery step of Eq. 16 for the chosen `t`.

**4. Results** and **5. Choosing the recovery mix t.** Learning curves from Figures 1 and 4
(ACPO against CPO, PCPO, ATRPO, PPO and BVF-PPO) and Figures 2 and 5 (recovery parameter
`t`), with per-task tabs, toggleable methods and an end-of-training table (mean over the
last 10 bins, about the last 10⁴ iterations).

## Where the curve data comes from

The paper's learning-curve figures are matplotlib vector plots, so the mean lines, the ±1 std
bands and the dashed limit lines are exact paths in the PDF. `tools/digitize_figures.py`
reads them with pdfminer, maps them to data coordinates through each panel's tick labels,
and averages them into 92 bins of about 10³ iterations (the paper's evaluation interval).
To regenerate:

```bash
pip install pdfminer.six numpy
curl -L -o acpo.pdf https://arxiv.org/pdf/2302.00808v4
python3 tools/digitize_figures.py acpo.pdf > data.js
```

The limits `l` in the environment table are read from the same dashed lines. The paper does
not list them in the text.

## Notes

- There is no **Code** button yet because the ACPO repository is not public. A commented-out
  button in the hero of `index.html` points at `https://github.com/agnihotriakhil/acpo`.
- The **Paper** button links to the OpenReview PDF, and **arXiv** to arXiv:2302.00808.
- The color theme toggle (top right) is present but hidden by CSS, matching the other pages.
  Set `.theme-toggle { display: flex }` in `style.css` to re-enable the warm palette.
