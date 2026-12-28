"""The EgoTouch test of TouchOrPose: a fixed list of pose-matched pairs and the scores of a pose-only reference.

Your model needs no hand pose. Give the total pressure it predicts for every 10th video frame (0, 10, 20, ...) of each hand track:

    from touchorpose import egotouch
    pred = {(episode, hand): my_total_pressure for episode, hand in egotouch.tracks()}   # (T,), or (seeds, T)
    r = egotouch.score(pred)
    r["accuracy"], r["excess_over_pose"]
"""
import csv
import gzip
from functools import lru_cache
from pathlib import Path

import numpy as np

from .core import MIN_PAIRS, bootstrap, paired_difference

DATA = Path(__file__).with_name("data"); STEP = 10


@lru_cache(None)
def pairs():
    """{(episode, hand): (frame_a, frame_b, a_is_harder)}. Frames count from 0 in the 30 fps video."""
    out = {}
    with gzip.open(DATA / "egotouch_pairs.csv.gz", "rt", newline="") as f:
        for r in csv.DictReader(f):
            out.setdefault((r["episode"], r["hand"]), []).append((int(r["video_frame_a"]), int(r["video_frame_b"]), r["harder"] == "a"))
    return {k: tuple(np.array(c) for c in zip(*v)) for k, v in out.items()}


def tracks():
    """The hand tracks that hold at least one pair, as (episode, hand)."""
    return sorted(pairs())


def pose_only():
    """Predicted total pressure of the pose-only network: {(episode, hand): (3 seeds, T)}, one value per 10th video frame."""
    with np.load(DATA / "egotouch_pose_only.npz") as z:
        return {tuple(k.rsplit("|", 1)): z[k].astype(np.float64) for k in z.files}


def accuracy(pred):
    """{episode: share of correctly ranked pairs}, averaged over seeds, for episodes with at least 30 pairs."""
    buf = {}; missing = [k for k in tracks() if k not in pred]
    if missing:
        raise KeyError(f"no prediction for {len(missing)} of {len(tracks())} tracks, for example {missing[0]}")
    for key, (a, b, harder) in pairs().items():
        s = np.atleast_2d(np.asarray(pred[key], np.float64)); a, b = a // STEP, b // STEP
        if s.shape[1] <= b.max():
            raise ValueError(f"{key}: {s.shape[1]} values, but frame {b.max() * STEP} needs {b.max() + 1}; give one value per 10th video frame")
        d = s[:, a] - s[:, b]
        if not np.isfinite(d).all():
            raise ValueError(f"{key}: prediction is not finite on a matched frame; use 0 where your model finds no hand")
        buf.setdefault(key[0], []).append(np.where(d == 0, 0.5, (d > 0) == harder))
    return {e: float(np.concatenate(c, 1).mean()) for e, c in buf.items() if sum(x.shape[1] for x in c) >= MIN_PAIRS}


def score(pred, no_images=None):
    """Pair accuracy of your model and its excess over the pose-only reference, each as (mean, 95% low, 95% high) over episodes.
    `no_images`: optional predictions of your model retrained without images, to measure what the images add."""
    a, p = accuracy(pred), accuracy(pose_only())
    out = {"pairs": sum(len(v[0]) for v in pairs().values()), "episodes": len(a), "accuracy": bootstrap(a.values()),
           "pose_only": bootstrap(p.values()), "excess_over_pose": paired_difference(a, p)}
    if no_images is not None:
        out["image_gain"] = paired_difference(a, accuracy(no_images))
    return out
