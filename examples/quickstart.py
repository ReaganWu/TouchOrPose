"""Audit three synthetic "models" on synthetic hands. No download, a few seconds on a laptop.   python examples/quickstart.py"""
import numpy as np

from touchorpose import Track, audit

rng = np.random.default_rng(0)
REST = np.array([[0, 0, 0]] + [[x * (0.4 + 0.2 * k) + 0.3 * x, 0.9 + 0.25 * k - 0.15 * abs(x), 0] for x in (-1.2, -0.45, 0, 0.45, 0.9) for k in range(4)], float)


def episode(name, T=240):
    t = np.arange(T); grip = 0.5 + 0.5 * np.sin(t / 17 + rng.uniform(0, 6)); squeeze = np.abs(np.convolve(rng.normal(size=T), np.ones(9) / 3, "same"))
    J = np.repeat(REST[None], T, 0); J[:, 1:, 2] = -grip[:, None] * np.tile([0.1, 0.35, 0.7, 1.0], 5); J += rng.normal(0, 0.004, J.shape)
    force = 12 * grip * squeeze                                  # the pose sets the range, the squeeze is invisible to it
    return Track(name, J, force, scores={
        "pose only": 12 * grip + rng.normal(0, 1, T),            # knows the grip, not the squeeze
        "sees pixels": force + rng.normal(0, 4, T),              # reads part of the squeeze
        "no pixels": 12 * grip + rng.normal(0, 1, T)})


r = audit([episode(f"ep{k}") for k in range(40)], "sees pixels", pose_only="pose only", no_pixels="no pixels")
print(f"{r['pairs']:,} matched pairs in {r['episodes']} episodes")
for m, (v, lo, hi) in r["accuracy"].items():
    print(f"  {m:<12} accuracy {v:.3f} [{lo:.3f}, {hi:.3f}]")
for k in ("excess_over_pose", "pixel_gain"):
    print(f"  {k:<17} {r[k][0]:+.3f} [{r[k][1]:+.3f}, {r[k][2]:+.3f}]")
