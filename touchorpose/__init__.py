"""TouchOrPose: does a vision-to-touch model see force, or only hand pose?

Inputs are plain numpy arrays, one entry per hand track:
  joints    (T, 21, 3)  3D hand joints in OpenPose/MANO order (0 wrist, 5 index base, 9 middle base, 17 little-finger base)
  pressure  (T,)        measured total pressure
  valid     (T,)        optional, frames with a usable pose
  score     (T,)        what a model predicts for the total pressure; only its order matters
"""
from . import egotouch
from .core import (Track, accuracy, audit, bootstrap, direction_accuracy, match_pairs, paired_difference, palm_joints,
                   pose_lookup)

__all__ = ["Track", "accuracy", "audit", "bootstrap", "direction_accuracy", "egotouch", "match_pairs", "paired_difference", "palm_joints",
           "pose_lookup"]
__version__ = "0.1.0"
