"""Builds static/files/caremate-bracelet-tag.stl (units: mm). Needs: pip install manifold3d trimesh numpy
Strap goes down one slot, under the tag and up the other, so it never covers the code."""
import os
import sys

import manifold3d as m
import numpy as np
import trimesh

L, W, T = 46.0, 32.0, 4.0            # body
RECESS, DEPTH = 26.0, 0.8            # holds the 25 mm QR sticker
SLOT_L, SLOT_W, SLOT_X = 21.0, 3.2, 17.1   # 20 mm strap


def slab(x, y, z, r):
    r = max(r, 0.01)
    return m.CrossSection.square((x - 2 * r, y - 2 * r), True).offset(r, m.JoinType.Round, 2.0, 96).extrude(z)


def body():
    """Rounded plate with a 0.8 mm bevel on top and bottom, no sharp edge on the skin."""
    b, r = 0.8, 8.0
    mid = slab(L, W, T - 2 * b, r).translate((0, 0, b))
    full = slab(L - 2 * b, W - 2 * b, T, r - b)
    return m.Manifold.batch_hull([mid, full])


tag = body() - slab(RECESS, RECESS, DEPTH + 1, 1.5).translate((0, 0, T - DEPTH))
for s in (-1, 1):
    tag -= slab(SLOT_W, SLOT_L, T + 2, 1.5).translate((s * SLOT_X, 0, -1))

mesh = tag.to_mesh()
out = trimesh.Trimesh(np.asarray(mesh.vert_properties)[:, :3], np.asarray(mesh.tri_verts))
assert out.is_watertight and len(tag.decompose()) == 1
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
    os.path.dirname(__file__), "..", "static", "files", "caremate-bracelet-tag.stl")
out.export(path)
print("size mm", out.extents.round(2), "volume cm3", round(out.volume / 1000, 2), "watertight", out.is_watertight)
