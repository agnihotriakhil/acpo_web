"""Regenerate data.js from the learning-curve figures of the ACPO paper.

The figures in arXiv:2302.00808v4 are matplotlib vector plots embedded as PDF
Form XObjects, so the mean lines, the +-1 std bands and the dashed threshold
line are exact paths. Each panel's tick marks and tick labels give an exact
affine map from PDF coordinates to data coordinates. The curves are then
averaged into 92 bins (about 10^3 iterations each, the paper's evaluation
interval) to keep the file small.

Usage (requires numpy and pdfminer.six):

    curl -L -o acpo.pdf https://arxiv.org/pdf/2302.00808v4
    python tools/digitize_figures.py acpo.pdf > data.js
"""
import json
import sys

import numpy as np
from pdfminer.high_level import extract_pages
from pdfminer.layout import LTChar, LTCurve, LTFigure, LTLine, LTRect

# matplotlib named colours used in the paper, in legend order
PALETTE = [
    (0.392, 0.584, 0.929),  # cornflowerblue
    (0.722, 0.525, 0.043),  # darkgoldenrod
    (0.000, 0.502, 0.000),  # green
    (0.502, 0.000, 0.502),  # purple
    (0.125, 0.698, 0.667),  # lightseagreen
    (0.698, 0.133, 0.133),  # firebrick
]
BASELINES = ["ATRPO", "PPO", "CPO", "PCPO", "BVF-PPO", "ACPO"]
RECOVERY = {0: "t = 0", 1: "t = 0.25", 2: "t = 0.5", 3: "t = 0.75", 5: "t = 1"}

# (page, form name) of every panel; identified from the figure layout and captions
BASELINE_PANELS = {
    "point-gather": ("Point-Gather", "4a", (19, "Im15"), (19, "Im17")),
    "ant-circle": ("Ant-Circle", "4b", (19, "Im16"), (19, "Im18")),
    "ant-gather": ("Ant-Gather", "1a", (7, "Im1"), (7, "Im5")),
    "bottleneck": ("Bottleneck", "1b", (7, "Im2"), (7, "Im6")),
    "grid": ("Grid", "1c", (7, "Im3"), (7, "Im7")),
}
RECOVERY_PANELS = {
    "point-circle": ("Point-Circle", "2", (8, "Im8"), (8, "Im9")),
    "point-gather": ("Point-Gather", "5a", (19, "Im19"), (19, "Im24")),
    "ant-circle": ("Ant-Circle", "5b", (19, "Im20"), (19, "Im25")),
    "ant-gather": ("Ant-Gather", "5c", (19, "Im21"), (19, "Im26")),
    "bottleneck": ("Bottleneck", "5d", (19, "Im22"), (19, "Im27")),
    "grid": ("Grid", "5e", (19, "Im23"), (19, "Im28")),
}

X0, X1, NBINS = 0.225, 9.375, 92  # shared x-limits of every panel, in 10^4 iterations
EDGES = np.linspace(X0, X1, NBINS + 1)
CENTERS = (EDGES[:-1] + EDGES[1:]) / 2


def walk(obj):
    yield obj
    if hasattr(obj, "__iter__") and not isinstance(obj, LTChar):
        for child in obj:
            yield from walk(child)


def gray(c):
    if isinstance(c, (tuple, list)):
        return c[0] if len(c) == 1 else None
    return c


def palette_index(c):
    if not isinstance(c, (tuple, list)) or len(c) != 3:
        return None
    for i, ref in enumerate(PALETTE):
        if all(abs(a - b) < 0.01 for a, b in zip(c, ref)):
            return i
    return None


def tick_labels(chars):
    """Group characters into numeric labels; returns (value, centre x, centre y)."""
    chars = sorted(chars, key=lambda ch: (round(ch.y0), ch.x0))
    groups = []
    for ch in chars:
        if groups and abs(ch.y0 - groups[-1][-1].y0) < 1 and ch.x0 - groups[-1][-1].x1 < 1.5:
            groups[-1].append(ch)
        else:
            groups.append([ch])
    out = []
    for g in groups:
        try:
            value = float("".join(ch.get_text() for ch in g).replace("\u2212", "-"))
        except ValueError:
            continue
        out.append((value, (g[0].x0 + g[-1].x1) / 2, (min(c.y0 for c in g) + max(c.y1 for c in g)) / 2))
    return out


def affine(ticks, labels, coord):
    pairs = []
    for value, cx, cy in labels:
        p = cx if coord == "x" else cy
        t = min(ticks, key=lambda t: abs(t - p))
        if abs(t - p) < 6:
            pairs.append((t, value))
    pos, val = np.array(pairs).T
    a, b = np.polyfit(pos, val, 1)
    if np.max(np.abs(a * pos + b - val)) > 1e-6 * max(1.0, np.ptp(val)):
        raise ValueError("tick labels are not affine in position")
    return lambda v: a * v + b, sorted(set(val.tolist()))


def read_panel(fig):
    axes = next(o for o in walk(fig) if isinstance(o, LTRect) and o.fill
                and abs((gray(o.non_stroking_color) or 0) - 0.898) < 0.01)
    ticks_x, ticks_y, chars, budgets = [], [], [], []
    means, bands = {}, {}
    for o in walk(fig):
        if isinstance(o, LTChar):
            chars.append(o)
        elif isinstance(o, LTLine):
            (xa, ya), (xb, yb) = o.pts[0], o.pts[-1]
            g = gray(o.stroking_color)
            if g is not None and abs(g - 0.333) < 0.01:  # tick marks
                if abs(xa - xb) < 1e-3 and abs(ya - yb) < 3:
                    ticks_x.append(xa)
                elif abs(ya - yb) < 1e-3 and abs(xa - xb) < 3:
                    ticks_y.append(ya)
            elif g is not None and g < 0.05 and getattr(o, "dashing_style", None):
                budgets.append(ya)  # dashed black threshold line
        elif isinstance(o, LTCurve) and not isinstance(o, LTRect):
            idx = palette_index(o.stroking_color)
            if idx is not None:
                (bands if o.fill else means)[idx] = np.array(o.pts, dtype=float)

    tx, _ = affine(ticks_x, tick_labels([c for c in chars if c.y1 <= axes.y0 + 0.5]), "x")
    ty, yticks = affine(ticks_y, tick_labels([c for c in chars if c.x1 <= axes.x0 + 0.5]), "y")

    series = {}
    for idx in means:
        band = bands[idx]
        n = (len(band) - 2) // 2  # fill_between polygon: start, upper edge, end, lower edge reversed
        upper, lower = band[1:n + 1], band[n + 2:2 * n + 2]
        to_data = lambda pts: np.c_[tx(pts[:, 0]), ty(pts[:, 1])]
        m = binned(to_data(means[idx]))
        a, b = binned(to_data(upper)), binned(to_data(lower))
        series[idx] = (m, np.fmin(a, b), np.fmax(a, b))
    return {
        "ylim": [ty(axes.y0), ty(axes.y1)],
        "yticks": yticks,
        "budget": ty(budgets[0]) if budgets else None,
        "series": series,
    }


def binned(xy):
    idx = np.digitize(xy[:, 0], EDGES) - 1
    out = np.full(NBINS, np.nan)
    for b in range(NBINS):
        hit = idx == b
        if hit.any():
            out[b] = xy[hit, 1].mean()
    ok = ~np.isnan(out)
    if ok.sum() >= 2:  # interpolate interior gaps only; leading/trailing gaps stay empty
        first, last = np.argmax(ok), NBINS - 1 - np.argmax(ok[::-1])
        inner = np.arange(first, last + 1)
        out[inner] = np.interp(CENTERS[inner], CENTERS[ok], out[ok])
    return out


def sig(v, digits=3):
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return None
    v = float(v)
    if v == 0:
        return 0
    r = round(v, -int(np.floor(np.log10(abs(v)))) + digits - 1)
    return int(r) if r == int(r) and abs(r) >= 1 else r


def panel_json(panel, names):
    return {
        "ylim": [sig(v, 4) for v in panel["ylim"]],
        "yticks": [sig(v, 4) for v in panel["yticks"]],
        "series": {names[i]: [[sig(v) for v in arr] for arr in panel["series"][i]]
                   for i in sorted(panel["series"]) if i in names},
    }


def build(pdf_path):
    forms = {}
    for page_no in (7, 8, 19):
        page = next(extract_pages(pdf_path, page_numbers=[page_no - 1]))
        for fig in page:
            if isinstance(fig, LTFigure) and any(isinstance(o, LTCurve) for o in walk(fig)):
                forms[(page_no, fig.name)] = fig

    def study(spec, names):
        tasks = {}
        for key, (label, figure, rkey, ckey) in spec.items():
            reward, cost = read_panel(forms[rkey]), read_panel(forms[ckey])
            tasks[key] = {
                "label": label,
                "figure": figure,
                "budget": sig(cost["budget"], 4),
                "reward": panel_json(reward, names),
                "cost": panel_json(cost, names),
            }
        return {"legend": [names[i] for i in sorted(names)], "order": list(spec), "tasks": tasks}

    return {
        "source": "arXiv:2302.00808v4, Figures 1, 2, 4 and 5",
        "x": {"start": sig(CENTERS[0], 5), "step": sig(CENTERS[1] - CENTERS[0], 5), "n": NBINS},
        "baselines": study(BASELINE_PANELS, dict(enumerate(BASELINES))),
        "recovery": study(RECOVERY_PANELS, RECOVERY),
    }


if __name__ == "__main__":
    data = build(sys.argv[1] if len(sys.argv) > 1 else "acpo.pdf")
    sys.stdout.write(
        "// Generated by tools/digitize_figures.py from the learning-curve figures of\n"
        "// arXiv:2302.00808v4. Rows are [mean, mean - 1 std, mean + 1 std] per bin.\n"
        "const FIGURE_DATA = " + json.dumps(data, separators=(",", ":")) + ";\n"
    )
