"""The package gives the same accuracies and intervals as the research code behind our results.
reference.npz holds synthetic hands together with the answers of that code."""
from pathlib import Path

import numpy as np

import touchorpose as T

R = np.load(Path(__file__).with_name("reference.npz")); J0 = R["J"][0].astype(float)


def test_same_as_research_code():
    tracks = [T.Track(str(e), J.astype(float), F, v, {"m": s}) for J, F, v, s, e in zip(R["J"], R["F"], R["v"], R["s"], R["ep"])]
    a = T.accuracy(tracks, "m"); assert sorted(a) == list(R["acc_ep"])
    assert np.allclose([a[k] for k in sorted(a)], R["acc"], atol=1e-9) and np.allclose(T.bootstrap(a.values()), R["boot"], atol=1e-9)


def test_pose_distance_ignores_global_motion_and_size():
    a = 0.7; Rz = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    i, j, d, dF = T.match_pairs(np.stack([J0[0], 1.7 * J0[0] @ Rz.T + 4]), np.array([0.0, 9.0]))
    assert len(i) == 1 and d[0] < 1e-9 and dF[0] == -9


def test_ties_count_half_and_short_episodes_drop():
    J = np.repeat(J0[:1], 40, 0); F = np.arange(40.0) * 4; t = T.Track("a", J, F, scores={"flat": np.zeros(40), "good": F, "bad": -F})
    assert T.accuracy([t], "flat")["a"] == 0.5 and T.accuracy([t], "good")["a"] == 1 and T.accuracy([t], "bad")["a"] == 0
    assert T.accuracy([T.Track("b", J[:5], F[:5], scores={"m": F[:5]})], "m") == {}


def test_lookup_and_direction():
    F = R["F"][0].astype(float); assert np.allclose(T.pose_lookup(J0, F, J0, k=1), F)
    c = np.array([[0, 0], [10, 0], [0, 10.0]]); M = np.eye(3) * 5
    assert T.direction_accuracy(M, M, c, np.array([0]), np.array([1])) == 1 and T.direction_accuracy(M, M[[1, 0, 2]], c, np.array([0]), np.array([1])) == 0
