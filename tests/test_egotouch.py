"""The released pairs and pose-only scores give the numbers of the report."""
import numpy as np
import pytest

from touchorpose import egotouch as E


def test_pose_only_gives_the_reported_accuracy():
    r = E.score(E.pose_only())
    assert r["pairs"] == 99374 and r["episodes"] == 128
    assert [round(x, 3) for x in r["accuracy"]] == [0.552, 0.539, 0.565] and r["excess_over_pose"][0] == 0


def test_perfect_constant_and_missing_predictions():
    P = {k: np.zeros(v.shape[1]) for k, v in E.pose_only().items()}
    assert E.score(P)["accuracy"][0] == 0.5
    k = E.tracks()[0]; a, b, harder = E.pairs()[k]; assert (a < b).all() and not (a % 10).any() and not (b % 10).any() and harder.dtype == bool
    with pytest.raises(KeyError): E.score({x: P[x] for x in E.tracks()[1:]})
    with pytest.raises(ValueError): E.score({**P, k: P[k][:1]})
