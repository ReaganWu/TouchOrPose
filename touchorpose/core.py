"""Pose-matched pairs, pair accuracy and paired differences. numpy only."""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

EPS, DELTA, MIN_PAIRS = 0.15, 3.0, 30     # thresholds of the paper: palm lengths, dataset pressure units, pairs per episode


@dataclass
class Track:
    """One hand in one episode. Both hands of an episode share its `episode` name."""
    episode: str
    joints: np.ndarray
    pressure: np.ndarray
    valid: np.ndarray | None = None
    scores: dict = field(default_factory=dict)      # model name -> (T,) or, for several seeds, (S, T)


def palm_joints(joints):
    """Joints relative to the wrist, in palm lengths, in a frame fixed to the palm. Global position, orientation and hand size
    are gone; what is left is the articulation."""
    P = np.asarray(joints, np.float64); P = P - P[:, :1]
    P = P / np.linalg.norm(P[:, 9], axis=-1)[:, None, None].clip(1e-6)
    a = P[:, 9]; b = P[:, 17] - P[:, 5]; b = b - (b * a).sum(-1, keepdims=True) * a
    b = b / np.linalg.norm(b, axis=-1, keepdims=True).clip(1e-6)
    return np.einsum("tij,tkj->tki", np.stack([a, b, np.cross(a, b)], 1), P)


def match_pairs(joints, pressure, valid=None, eps=EPS, delta=DELTA, min_gap=1):
    """Frame pairs (i, j), i < j, whose largest joint displacement is below `eps` and whose pressure differs by at least `delta`.
    `min_gap` is the smallest distance in frames. Returns i, j, pose distance and pressure[i] - pressure[j]."""
    F = np.asarray(pressure, np.float64); ok = np.isfinite(F) & np.isfinite(joints).all((1, 2))
    if valid is not None:
        ok &= np.asarray(valid, bool)
    v = np.flatnonzero(ok); Q = palm_joints(np.asarray(joints)[v]) if len(v) else np.zeros((0, 21, 3)); F = F[v]
    out = [[], [], [], []]
    for s in range(len(v) - 1):                      # row by row, so memory stays linear in the track length
        dF = F[s] - F[s + 1:]; k = np.flatnonzero((np.abs(dF) >= delta) & (v[s + 1:] - v[s] >= min_gap))
        if len(k):
            d = np.linalg.norm(Q[s + 1 + k] - Q[s], axis=-1).max(-1); m = d < eps; k = k[m]
            for o, x in zip(out, (np.full(len(k), v[s]), v[s + 1 + k], d[m], dF[k])):
                o.append(x)
    return tuple(np.concatenate(o) if o else np.zeros(0, t) for o, t in zip(out, (int, int, float, float)))


def _correct(score, i, j, dF):
    d = np.asarray(score, np.float64)[i] - np.asarray(score, np.float64)[j]
    return np.where(d == 0, 0.5, (np.sign(d) == np.sign(dF)).astype(float))


def accuracy(tracks, model, pairs=None, min_pairs=MIN_PAIRS, **match):
    """{episode: share of correctly ranked pairs}, averaged over seeds. Episodes with fewer than `min_pairs` pairs are left out."""
    pairs = pairs or [match_pairs(t.joints, t.pressure, t.valid, **match) for t in tracks]; buf = {}
    for t, (i, j, _, dF) in zip(tracks, pairs):
        if len(i):
            buf.setdefault(t.episode, []).append(np.stack([_correct(s, i, j, dF) for s in np.atleast_2d(t.scores[model])]))
    return {e: float(np.concatenate(c, 1).mean()) for e, c in buf.items() if sum(x.shape[1] for x in c) >= min_pairs}


def bootstrap(values, n=4000, seed=0):
    """Mean and 95% percentile interval over episodes (or over tasks, if you pass one value per task)."""
    x = np.sort(np.asarray(list(values), np.float64)); r = np.random.default_rng(seed)
    b = x[r.integers(0, len(x), (n, len(x)))].mean(1)
    return float(x.mean()), float(np.percentile(b, 2.5)), float(np.percentile(b, 97.5))


def paired_difference(a, b, **kw):
    """Mean of a - b over the episodes that both have, with its interval. Report this, not the raw accuracy."""
    e = sorted(set(a) & set(b)); return bootstrap([a[k] - b[k] for k in e], **kw)


def pose_lookup(train_joints, train_pressure, joints, k=50, chunk=512):
    """Pressure of the k training frames with the closest articulation: a pose-only reference that needs no training.
    Use joints of the same hand side. With motion-capture joints it shows how much force a better pose explains."""
    X = palm_joints(train_joints).reshape(len(train_joints), -1); q = palm_joints(joints).reshape(len(joints), -1)
    y = np.asarray(train_pressure, np.float64); xx = (X ** 2).sum(1); out = np.empty(len(q)); k = min(k, len(X))
    for s in range(0, len(q), chunk):
        z = q[s:s + chunk]; d = (z ** 2).sum(1)[:, None] + xx - 2 * z @ X.T
        out[s:s + chunk] = y[np.argpartition(d, k - 1, axis=1)[:, :k]].mean(1)
    return out


def direction_accuracy(measured, predicted, coords, i, j, min_shift=2.0):
    """Share of pairs whose predicted centre of pressure moves the way the measured one does.
    measured, predicted: (T, C) pressure per cell; coords: (C, 2) cell positions. Pass pairs whose totals are both well above 0."""
    def cop(M):
        M = np.clip(np.asarray(M, np.float64), 0, None); return M @ coords / M.sum(1, keepdims=True).clip(1e-9)
    a, b = cop(measured), cop(predicted); u, w = a[i] - a[j], b[i] - b[j]; m = np.linalg.norm(u, axis=1) >= min_shift
    dot = (u * w).sum(1)[m]; return float(np.where(dot == 0, 0.5, dot > 0).mean()) if m.any() else float("nan")


def audit(tracks, model, pose_only, no_pixels=None, **match):
    """The whole audit for one model. `pose_only` and `no_pixels` name entries of Track.scores."""
    pairs = [match_pairs(t.joints, t.pressure, t.valid, **match) for t in tracks]
    acc = {m: accuracy(tracks, m, pairs) for m in (model, pose_only, no_pixels) if m}
    if not acc[model]:
        raise ValueError(f"no episode has {MIN_PAIRS} matched pairs; check the units of `pressure` against `delta`")
    out = {"pairs": int(sum(len(p[0]) for p in pairs)), "episodes": len(acc[model]), "accuracy": {m: bootstrap(a.values()) for m, a in acc.items()},
           "excess_over_pose": paired_difference(acc[model], acc[pose_only])}
    if no_pixels:
        out["pixel_gain"] = paired_difference(acc[model], acc[no_pixels])
    return out
