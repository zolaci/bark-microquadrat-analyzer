"""Bark Microquadrat Quantitative Analyzer. Requires Tk, Pillow, NumPy and OpenCV."""
APP_VERSION = "53.0"

import tkinter as tk
from tkinter import filedialog, messagebox, simpledialog
from PIL import Image, ImageTk
import cv2
import numpy as np
import os
import csv
import webbrowser
import zipfile
import json
import threading

# ==============================================================================
# SPINE SETTINGS  (v51)  -- pattern thresholds are attributes of the analyzer
# ==============================================================================
# Maximum number of SIDE BRANCHES per fissure / ridge patch.
#   0 = exactly ONE continuous line per patch.
# A side branch is only added where the patch REALLY SPLITS into arms (V, Y, ^, X, + shapes):
# the arm must be clearly longer than it is wide. A wide, well-defined area with bumps or
# lobes keeps its single central spine.
SPINE_MAX_BRANCHES = 3
# How elongated an arm must be to count as a true branch:
#   arm length beyond the main line  >=  SPINE_BRANCH_ELONGATION  x  arm width
# Higher = fewer branches (only very clear arms); lower = more branches.
SPINE_BRANCH_ELONGATION = 2.0
# The decision "is this a true branch?" is made on a reduced-size copy of big patches
# (about this many pixels). Only changes speed, not the result. Lower = faster.
SPINE_BRANCH_SEARCH_PIXELS = 10000
# How strongly the line is pulled to the centre of the patch (higher = more centred).
SPINE_CENTER_POWER = 2.0
# A spine end that is closer than this many pixels to the picture frame counts as
# "touching the frame" and is moved to the CENTRE of the patch's contact with that frame edge.
SPINE_FRAME_TOL_PX = 4
# Elongated patches that LIE ALONG a picture edge (instead of leaving through it):
# if the contact with the frame is at least this many times longer than the patch is deep,
# the frame is treated like any other patch edge (like a neighbouring class). The spine then
# runs through the whole patch instead of stopping at the middle of the contact.
# Higher = only very clearly elongated patches; lower = more patches treated this way.
SPINE_FRAME_HUG_RATIO = 2.5
# v48: EXITS THROUGH THE PICTURE FRAME. A patch that touches the frame usually continues outside the
# picture, so its spine has to continue to the frame there too. Every stretch where the patch
# touches the frame (an "exit") that is at least this long (cm) gets a spine that ends in the
# centre of that stretch, however wide or short the exit is. Spine ends that are near an exit are
# extended to it (no extra branch). 0 = off (v47 behaviour: only clearly elongated arms branch).
SPINE_FRAME_EXIT_MIN_CM = 0.3
# Maximum number of exit arms that are added to ONE patch (safety limit).
SPINE_MAX_FRAME_ARMS = 12

# ------------------------------------------------------------------------------
# V- AND X-INDEX  (v42)  -- counted separately for FISSURE spines and RIDGE spines
# ------------------------------------------------------------------------------
# A "branching point" (= one V) is a place where one spine ends on another spine (two spines meet).
#   V-index = number of branching points (V's).
#   X-index = closely associated junction pairs. ONE X = TWO nearby V units
#             (this also covers the "H" look and a '+' crossing, where the two V's are at the same spot).
# Maximum distance (cm) between two branching points for them to count as ONE X:
SPINE_X_TOLERANCE_CM = 0.5
# True : the 2 V's that form an X are NOT counted in the V-index
#        (V = single branchings only, X = X-shapes only; each X takes away 2 V).
# False: the V-index counts ALL V's (the 2 V's of every X are included in V as well).
SPINE_V_EXCLUDES_X = True
# Contact points closer together than this (cm) are treated as the same branching point.
SPINE_JUNCTION_MERGE_CM = 0.1
# Length (cm) of the spine pieces that are highlighted around every V / X on the canvas (display only):
SPINE_VX_SHOW_RADIUS_CM = 0.5

# ------------------------------------------------------------------------------
# SMOOTH CLASS BORDERS  (v45)
# ------------------------------------------------------------------------------
# At the very end of the analysis the borders of the classes are smoothed. Priority:
#   1. FISSURE   2. RIDGE   3. SIDE (side gets what is left over)
# - The spine paths and the V/X-index are retained. Widths and coverage use the final masks.
# - Area is targeted during smoothing. Protected cores and contact corrections have priority.
# - A band around every fissure spine and every ridge spine is protected: nothing along a spine
#   (including thin arms and the connections between arms) can be lost.
# Value = smoothing scale in cm:  0 = off (pixel-level borders),  0.15 = default,  0.25 = very smooth.
BORDER_SMOOTHING_CM = 0.15

import heapq

_N8 = [(-1, -1, 1.41421356), (-1, 0, 1.0), (-1, 1, 1.41421356),
       (0, -1, 1.0),                        (0, 1, 1.0),
       (1, -1, 1.41421356),  (1, 0, 1.0),   (1, 1, 1.41421356)]


_INF = float('inf')


def _spine_dijkstra(mask, cost, sources, target=None, need_parent=True):
    """Shortest-path search inside the patch (8 directions). Returns (distance, parent).
    If target=(x, y) is given, the search stops as soon as the target is reached.
    v43: same search as before (same order, same arithmetic, same results) but faster:
    plain Python lists, a 1-pixel border so no edge checks are needed, unrolled neighbours.
    need_parent=False skips the parent bookkeeping (parent is then returned as None)."""
    h, w = mask.shape
    W2 = w + 2
    n_pad = (h + 2) * W2
    mp = np.zeros((h + 2, W2), dtype=bool)
    mp[1:-1, 1:-1] = mask > 0
    allowed = mp.ravel().tolist()
    cp = np.zeros((h + 2, W2), dtype=np.float64)
    cp[1:-1, 1:-1] = cost
    cost_l = cp.ravel().tolist()
    dist = [_INF] * n_pad
    parent = [-1] * n_pad if need_parent else None
    heap = []
    for (sx, sy) in sources:
        i = (int(sy) + 1) * W2 + int(sx) + 1
        dist[i] = 0.0
        heap.append((0.0, i))
    heapq.heapify(heap)
    t_idx = -1 if target is None else (int(target[1]) + 1) * W2 + int(target[0]) + 1
    pop, push = heapq.heappop, heapq.heappush
    o1, o2, o3, o4, o5, o6, o7, o8 = -W2 - 1, -W2, -W2 + 1, -1, 1, W2 - 1, W2, W2 + 1
    s_d = 1.41421356 * 0.5      # diagonal step * 0.5 (exactly as before)
    s_s = 1.0 * 0.5             # straight step * 0.5
    if need_parent:
        while heap:
            d, i = pop(heap)
            if d > dist[i]:
                continue
            if i == t_idx:
                break
            ci = cost_l[i]
            j = i + o1
            if allowed[j]:
                nd = d + s_d * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; parent[j] = i; push(heap, (nd, j))
            j = i + o2
            if allowed[j]:
                nd = d + s_s * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; parent[j] = i; push(heap, (nd, j))
            j = i + o3
            if allowed[j]:
                nd = d + s_d * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; parent[j] = i; push(heap, (nd, j))
            j = i + o4
            if allowed[j]:
                nd = d + s_s * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; parent[j] = i; push(heap, (nd, j))
            j = i + o5
            if allowed[j]:
                nd = d + s_s * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; parent[j] = i; push(heap, (nd, j))
            j = i + o6
            if allowed[j]:
                nd = d + s_d * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; parent[j] = i; push(heap, (nd, j))
            j = i + o7
            if allowed[j]:
                nd = d + s_s * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; parent[j] = i; push(heap, (nd, j))
            j = i + o8
            if allowed[j]:
                nd = d + s_d * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; parent[j] = i; push(heap, (nd, j))
    else:
        while heap:
            d, i = pop(heap)
            if d > dist[i]:
                continue
            if i == t_idx:
                break
            ci = cost_l[i]
            j = i + o1
            if allowed[j]:
                nd = d + s_d * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; push(heap, (nd, j))
            j = i + o2
            if allowed[j]:
                nd = d + s_s * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; push(heap, (nd, j))
            j = i + o3
            if allowed[j]:
                nd = d + s_d * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; push(heap, (nd, j))
            j = i + o4
            if allowed[j]:
                nd = d + s_s * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; push(heap, (nd, j))
            j = i + o5
            if allowed[j]:
                nd = d + s_s * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; push(heap, (nd, j))
            j = i + o6
            if allowed[j]:
                nd = d + s_d * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; push(heap, (nd, j))
            j = i + o7
            if allowed[j]:
                nd = d + s_s * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; push(heap, (nd, j))
            j = i + o8
            if allowed[j]:
                nd = d + s_d * (ci + cost_l[j])
                if nd < dist[j]:
                    dist[j] = nd; push(heap, (nd, j))
    # back to the un-padded (h x w) numbering used by the callers
    dist_out = np.array(dist, dtype=np.float64).reshape(h + 2, W2)[1:-1, 1:-1].ravel()
    if not need_parent:
        return dist_out, None
    p = np.array(parent, dtype=np.int64).reshape(h + 2, W2)[1:-1, 1:-1].ravel()
    ok = p >= 0
    par_out = np.full(h * w, -1, dtype=np.int64)
    pv = p[ok]
    par_out[ok] = (pv // W2 - 1) * w + (pv % W2 - 1)
    return dist_out, par_out


def _spine_sweep(mask, sources):
    """v43: distance from `sources` to every patch pixel when every pixel costs the same (1.0).
    Gives exactly the same numbers as _spine_dijkstra(mask, ones, sources)[0], only faster."""
    h, w = mask.shape
    W2 = w + 2
    n_pad = (h + 2) * W2
    mp = np.zeros((h + 2, W2), dtype=bool)
    mp[1:-1, 1:-1] = mask > 0
    allowed = mp.ravel().tolist()
    dist = [_INF] * n_pad
    heap = []
    for (sx, sy) in sources:
        i = (int(sy) + 1) * W2 + int(sx) + 1
        dist[i] = 0.0
        heap.append((0.0, i))
    heapq.heapify(heap)
    pop, push = heapq.heappop, heapq.heappush
    o1, o2, o3, o4, o5, o6, o7, o8 = -W2 - 1, -W2, -W2 + 1, -1, 1, W2 - 1, W2, W2 + 1
    sd, ss = 1.41421356, 1.0
    while heap:
        d, i = pop(heap)
        if d > dist[i]:
            continue
        j = i + o1
        if allowed[j]:
            nd = d + sd
            if nd < dist[j]:
                dist[j] = nd; push(heap, (nd, j))
        j = i + o2
        if allowed[j]:
            nd = d + ss
            if nd < dist[j]:
                dist[j] = nd; push(heap, (nd, j))
        j = i + o3
        if allowed[j]:
            nd = d + sd
            if nd < dist[j]:
                dist[j] = nd; push(heap, (nd, j))
        j = i + o4
        if allowed[j]:
            nd = d + ss
            if nd < dist[j]:
                dist[j] = nd; push(heap, (nd, j))
        j = i + o5
        if allowed[j]:
            nd = d + ss
            if nd < dist[j]:
                dist[j] = nd; push(heap, (nd, j))
        j = i + o6
        if allowed[j]:
            nd = d + sd
            if nd < dist[j]:
                dist[j] = nd; push(heap, (nd, j))
        j = i + o7
        if allowed[j]:
            nd = d + ss
            if nd < dist[j]:
                dist[j] = nd; push(heap, (nd, j))
        j = i + o8
        if allowed[j]:
            nd = d + sd
            if nd < dist[j]:
                dist[j] = nd; push(heap, (nd, j))
    return np.array(dist, dtype=np.float64).reshape(h + 2, W2)[1:-1, 1:-1].ravel()


def _spine_trace(parent, w, end_xy):
    """Walk back from end_xy to the source. Returns list of (x, y) from source to end."""
    path = []
    i = int(end_xy[1]) * w + int(end_xy[0])
    while i != -1:
        path.append((i % w, i // w))
        i = parent[i]
    return path[::-1]


def _spine_farthest(dist, w):
    d = np.where(np.isfinite(dist), dist, -1.0)
    i = int(np.argmax(d))
    return (i % w, i // w), float(d[i])


def _spine_frame_runs(mask, flags, tol):
    """
    Where does the patch touch the picture frame?
    flags = (left, top, right, bottom): which sides of this crop lie on the picture frame.
    Returns a list of contact runs. A run is one uninterrupted stretch of the patch along ONE
    frame edge. Each run has: side, a/b (first/last position along the edge), 'center'
    (the middle of the stretch, always a patch pixel), 'pixels' (the contact pixels) and
    'hug' (True when the patch lies ALONG the frame: contact much longer than the patch is deep).
    """
    h, w = mask.shape
    runs = []

    def _add(side, full, tdepth):
        # full: rows = position along the frame edge, columns = depth from the frame (0 = at frame)
        band = full[:, :tdepth + 1]
        line = band.any(axis=1)
        on = np.concatenate(([0], line.astype(np.int8), [0]))
        dd = np.diff(on)
        starts = np.where(dd == 1)[0]
        ends = np.where(dd == -1)[0] - 1
        for a, b in zip(starts, ends):
            m = int((a + b) // 2)
            depth0 = int(np.argmax(band[m] > 0))
            kk, dpt = np.where(band[a:b + 1] > 0)
            kk = kk + a
            # how far does the patch reach into the picture along this stretch?
            depths = []
            for k in range(int(a), int(b) + 1):
                row = full[k]
                s0 = int(np.argmax(row[:tdepth + 1] > 0))
                z = np.where(row[s0:] == 0)[0]
                depths.append(int(z[0]) if len(z) else len(row) - s0)
            depth_med = float(np.median(depths))
            hug = (int(b) - int(a) + 1) >= SPINE_FRAME_HUG_RATIO * max(1.0, depth_med)
            if side == 'L':
                center, px = (depth0, m), list(zip(dpt.tolist(), kk.tolist()))
            elif side == 'R':
                center, px = (w - 1 - depth0, m), list(zip((w - 1 - dpt).tolist(), kk.tolist()))
            elif side == 'T':
                center, px = (m, depth0), list(zip(kk.tolist(), dpt.tolist()))
            else:
                center, px = (m, h - 1 - depth0), list(zip(kk.tolist(), (h - 1 - dpt).tolist()))
            runs.append({'side': side, 'a': int(a), 'b': int(b), 'center': center,
                         'pixels': px, 'hug': bool(hug)})

    tw, th = min(tol, w - 1), min(tol, h - 1)
    if flags[0]:
        _add('L', mask, tw)
    if flags[2]:
        _add('R', mask[:, ::-1], tw)
    if flags[1]:
        _add('T', mask.T, th)
    if flags[3]:
        _add('B', mask[::-1, :].T, th)
    return runs


def _lateral_light_gain(lightness, pxcm):
    """Estimate broad, uneven lighting at the sides of a curved trunk.

    Work on a coarse L* image so bark texture and narrow grooves contribute
    little to the estimate. Also return the interior lightness for comparison.
    """
    h, w = lightness.shape
    if w < 16:
        return None, 0.0
    sw, sh = max(4, w // 4), max(1, h // 4)
    small = cv2.resize(lightness, (sw, sh), interpolation=cv2.INTER_AREA).astype(np.float32)
    sx = max(0.5, 0.4 * pxcm * sw / w)
    sy = max(0.5, 0.6 * pxcm * sh / h)
    bg = cv2.GaussianBlur(small, (0, 0), sigmaX=sx, sigmaY=sy)
    reference = float(np.median(bg[:, sw // 4:3 * sw // 4]))
    # Compare the brighter bark within each margin with the interior.
    # A single dark groove, even at the boundary, should not trigger a boost.
    band = max(1, sw // 8)
    inside = np.percentile(small[:, sw // 4:3 * sw // 4], 70)
    edges = np.stack((small[:, :band], small[:, -band:]), axis=1)
    shoulder = np.percentile(edges, 70, axis=2).astype(np.float32)
    shoulder = cv2.GaussianBlur(shoulder, (1, 0), sy)
    if reference <= 0 or inside <= 0:
        return None, reference
    # Each margin ramps up independently for drops of 10–20%. Fade
    # the gain inward so the central 40% receives no direct correction.
    relative_light = np.maximum(shoulder / float(inside), bg[:, [0, -1]] / reference)
    strength = np.clip((0.9 - relative_light) / 0.10, 0, 1)
    if not np.any(strength):
        return None, reference
    x = (np.arange(sw, dtype=np.float32) + 0.5) / sw
    taper = np.clip((0.30 - np.minimum(x, 1 - x)) / 0.15, 0, 1)
    weight = strength[:, (x >= 0.5).astype(int)] * taper
    # Correct only part of the deficit and cap the gain in deep shadows.
    gain = 1 + weight * (np.clip(0.9 * reference / np.maximum(bg, 1), 1, 2.6) - 1)
    return cv2.resize(gain, (w, h), interpolation=cv2.INTER_LINEAR), reference


def _reclassify_side_islands(ridge_mask, fissure_mask, side_mask, min_contact_px=4,
                             lateral_gain=None):
    """
    A side normally borders both ridge and fissure. At a shaded lateral
    frame edge the neighbouring ridge may lie outside the photograph.
      - side area that borders only ridge    -> becomes ridge     (an island inside a ridge)
      - side area that borders only fissure  -> becomes fissure   (an island inside a fissure)
      - side area that borders both          -> stays side
      - side area that borders neither       -> stays side
    The three masks (uint8, 0/255) are changed in place.
    """
    h, w = side_mask.shape[:2]
    n, lab, st, _ = cv2.connectedComponentsWithStats((side_mask > 0).astype(np.uint8), connectivity=8)
    if n <= 1:
        return
    ridge0 = (ridge_mask > 0).astype(np.uint8)      # snapshots: decisions don't affect each other
    fiss0 = (fissure_mask > 0).astype(np.uint8)
    elem = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    for i in range(1, n):
        x, y, bw, bh = int(st[i, 0]), int(st[i, 1]), int(st[i, 2]), int(st[i, 3])
        x0, y0 = max(0, x - 3), max(0, y - 3)
        x1, y1 = min(w, x + bw + 3), min(h, y + bh + 3)
        comp = (lab[y0:y1, x0:x1] == i).astype(np.uint8)
        ring = cv2.dilate(comp, elem)
        touch_r = int(np.count_nonzero(ring & ridge0[y0:y1, x0:x1]))
        touch_f = int(np.count_nonzero(ring & fiss0[y0:y1, x0:x1]))
        r_ok, f_ok = touch_r >= min_contact_px, touch_f >= min_contact_px
        if r_ok == f_ok:
            continue                                  # both (true side) or neither: keep
        if f_ok and lateral_gain is not None and (x == 0 or x + bw == w):
            edge_labels = lab[y:y + bh, [0, -1]]
            shaded = lateral_gain[y:y + bh, [0, -1]] > 1
            if np.any((edge_labels == i) & shaded):
                continue
        sel = comp > 0
        target = ridge_mask if r_ok else fissure_mask
        target[y0:y1, x0:x1][sel] = 255
        side_mask[y0:y1, x0:x1][sel] = 0


def _nearest_on_polyline(pt, poly):
    """Nearest point of the polyline `poly` (N x 2) to `pt`.
    Returns (distance, nearest_xy, distance_from_nearest_point_to_the_closest_polyline_end)."""
    a, b = poly[:-1], poly[1:]
    ab = b - a
    denom = np.maximum(np.einsum('ij,ij->i', ab, ab), 1e-9)
    tt = np.clip(np.einsum('ij,ij->i', pt[None, :] - a, ab) / denom, 0.0, 1.0)
    proj = a + tt[:, None] * ab
    d = np.hypot(proj[:, 0] - pt[0], proj[:, 1] - pt[1])
    k = int(np.argmin(d))
    p = proj[k]
    d_end = min(float(np.hypot(*(p - poly[0]))), float(np.hypot(*(p - poly[-1]))))
    return float(d[k]), p, d_end


def _spine_junctions(segs, attach_tol, merge_px):
    """
    Branching points of ONE patch: places where the end of one spine line touches another
    spine line of the same patch. Returns a list of (x, y, n_branches, line_ids), where n_branches is
    how many different spine lines end at that point (1 = Y/V/^ split, 2 = crossing / '+').
    """
    pts = [np.asarray(s, dtype=np.float64) for s in segs if len(s) >= 2]
    att = []                                   # (segment i, segment j, point)
    for i, a in enumerate(pts):
        for end in (a[0], a[-1]):
            best = None
            for j, b in enumerate(pts):
                if j == i:
                    continue
                d, p, d_end = _nearest_on_polyline(end, b)
                if d <= attach_tol and d_end > attach_tol:      # touching the BODY of the other line
                    if best is None or d < best[0]:
                        best = (d, j, p)
            if best is not None:
                att.append((i, best[1], best[2]))
    if not att:
        return []
    parent = list(range(len(att)))             # merge contact points that are the same place
    def find(u):
        while parent[u] != u:
            parent[u] = parent[parent[u]]
            u = parent[u]
        return u
    for u in range(len(att)):
        for v in range(u + 1, len(att)):
            if float(np.hypot(*(att[u][2] - att[v][2]))) <= merge_px:
                parent[find(u)] = find(v)
    groups = {}
    for u in range(len(att)):
        groups.setdefault(find(u), []).append(u)
    nodes = []
    for members in groups.values():
        pairs = {frozenset((att[u][0], att[u][1])) for u in members}   # same two lines = same contact
        xy = np.mean([att[u][2] for u in members], axis=0)
        ids = set()
        for u in members:
            ids.update((att[u][0], att[u][1]))
        nodes.append((float(xy[0]), float(xy[1]), len(pairs), ids))
    return nodes


def _v_x_items(nodes, x_tol_px, v_excludes_x=True):
    """
    From the branching points of one patch, find the V's and X's.
      Every place where one spine ends on another spine is ONE V.
      An X is made of exactly TWO V's that lie within x_tol_px of each other
      (two V's at the same spot, e.g. a '+' crossing, are distance 0). Every V is used for at
      most one X; the closest V's are paired first.
      v_excludes_x=True : V = the V's that are not part of an X   (each X takes away 2 V)
      v_excludes_x=False: V = all V's (the V's of an X are counted in V as well)
    Returns (n_v, n_x, items); items = list of (kind 'V' or 'X', [(x, y), ...], set of spine-line ids).
    """
    units = []                                  # one entry per V
    for (x, y, n, ids) in nodes:
        units.extend([(x, y, ids)] * int(n))
    total = len(units)
    cand = []
    for k in range(total):
        for l in range(k + 1, total):
            d = float(np.hypot(units[k][0] - units[l][0], units[k][1] - units[l][1]))
            if d <= x_tol_px:
                cand.append((d, k, l))
    used = [False] * total
    items = []
    n_x = 0
    for d, k, l in sorted(cand):
        if not used[k] and not used[l]:
            used[k] = used[l] = True
            n_x += 1
            items.append(("X", [(units[k][0], units[k][1]), (units[l][0], units[l][1])], units[k][2] | units[l][2]))
    for k in range(total):
        if (not v_excludes_x) or (not used[k]):
            items.append(("V", [(units[k][0], units[k][1])], units[k][2]))
    n_v = total - 2 * n_x if v_excludes_x else total
    return n_v, n_x, items


def _count_v_x(nodes, x_tol_px, v_excludes_x=True):
    """(V, X) of one patch, see _v_x_items."""
    n_v, n_x, _ = _v_x_items(nodes, x_tol_px, v_excludes_x)
    return n_v, n_x


def _spine_arms_near(lines, ids, points, radius_px):
    """Pieces of the spine lines `ids` that lie within radius_px of any of `points` (for display)."""
    arms = []
    pts = np.asarray(points, dtype=np.float64).reshape(-1, 2)
    for i in sorted(ids):
        seg = lines[i]
        d = np.hypot(np.diff(seg[:, 0]), np.diff(seg[:, 1]))
        cum = np.concatenate([[0.0], np.cumsum(d)])
        total = float(cum[-1])
        if total <= 0:
            continue
        s = np.linspace(0.0, total, max(2, int(total / 2.0) + 1))
        xs = np.interp(s, cum, seg[:, 0])
        ys = np.interp(s, cum, seg[:, 1])
        dmin = np.min(np.hypot(xs[:, None] - pts[None, :, 0], ys[:, None] - pts[None, :, 1]), axis=1)
        near = dmin <= radius_px
        start = None
        for k in range(len(s) + 1):
            on = k < len(s) and near[k]
            if on and start is None:
                start = k
            elif (not on) and start is not None:
                if k - start >= 2:
                    arms.append([(float(xs[q]), float(ys[q])) for q in range(start, k)])
                start = None
    return arms


def _spine_dt(mask, flags):
    """Distance of every patch pixel to the nearest patch edge. Along the picture frame the
    patch is extended outwards, so the frame does NOT count as a patch edge."""
    h, w = mask.shape
    P = int(min(max(h, w), 256))
    pad_l, pad_t = (P if flags[0] else 0), (P if flags[1] else 0)
    pad_r, pad_b = (P if flags[2] else 0), (P if flags[3] else 0)
    padded = np.pad(mask, ((pad_t, pad_b), (pad_l, pad_r)), mode='edge')
    padded = np.pad(padded, 1, mode='constant')
    dt_full = cv2.distanceTransform(padded, cv2.DIST_L2, 5)
    return dt_full[1 + pad_t:1 + pad_t + h, 1 + pad_l:1 + pad_l + w].astype(np.float64)


def _spine_snap_to_frame(tip, runs, w, h, tol):
    """If `tip` touches the picture frame, return the contact run it belongs to (else None).
    At a corner the longer contact run wins."""
    x, y = tip
    best = None
    for r in runs:
        s = r['side']
        if s == 'L':
            off, pos = x, y
        elif s == 'R':
            off, pos = (w - 1) - x, y
        elif s == 'T':
            off, pos = y, x
        else:
            off, pos = (h - 1) - y, x
        if off <= tol and r['a'] - tol <= pos <= r['b'] + tol:
            if best is None or (r['b'] - r['a']) > (best['b'] - best['a']):
                best = r
    return best


# ==============================================================================
# SECTION 1: UI COMPONENTS & UTILITY CLASSES
# ==============================================================================

class CollapsibleSection(tk.Frame):
    """Collapsible panel section for compact UI workflow layout."""
    def __init__(self, parent, title="", bg="#263238", fg="white"):
        super().__init__(parent, bg=bg)
        self.is_expanded = True
        self.title_text = title

        self.header_btn = tk.Button(
            self, text=f"▼  {title}", command=self.toggle,
            font=("Arial", 9, "bold"), fg=fg, bg="#37474f",
            activebackground="#455a64", activeforeground="white",
            relief=tk.FLAT, anchor="w", padx=8, pady=3
        )
        self.header_btn.pack(fill=tk.X, expand=True)

        self.content_frame = tk.Frame(self, bg=bg)
        self.content_frame.pack(fill=tk.X, expand=True, padx=2, pady=2)

    def toggle(self):
        if self.is_expanded:
            self.content_frame.pack_forget()
            self.header_btn.config(text=f"►  {self.title_text}")
            self.is_expanded = False
        else:
            self.content_frame.pack(fill=tk.X, expand=True, padx=2, pady=2)
            self.header_btn.config(text=f"▼  {self.title_text}")
            self.is_expanded = True


# ==============================================================================
# SECTION 2: MAIN APPLICATION CORE
# ==============================================================================

class BarkMicroquadratAnalyzer:
    def __init__(self, root):
        self.root = root
        self.root.title(f"Bark Microquadrat Quantitative Analyzer v{APP_VERSION} (Ridge & Side Edition)")
        self.root.geometry("1600x1000")
        self.root.minsize(1150, 720)

        # --- Pipeline State Variables ---
        self.img = None
        self.raw_img = None
        self.path = None
        self.tkimg = None
        self.current_pxcm = None

        # Undo Crop Variables
        self.undo_img = None
        self.undo_raw_img = None

        # Canvas View Transformations
        self.scale = 1.0
        self.pan_x = 0.0
        self.pan_y = 0.0
        self.drag_start_pan = None

        # Interactive Modes
        self.mode = None
        self.temp_polyline = []
        self.lines = []
        self.current_line = None
        self.calib_ref1_idx = None
        self.calib_ref2_idx = None

        # Crop variables
        self.crop_start_pt = None
        self.crop_end_pt = None

        # Quantitative Analysis State
        self._reset_measurements()
        self.zoom_box_active = False
        self.zoom_box_start = None
        self.zoom_box_end = None
        self.preview_tick_pt = None
        self.preview_tick_normal = None
        self.show_ridge_spine_var = tk.BooleanVar(value=True)
        self.show_vx_var = tk.BooleanVar(value=False)    # v46: V / X overlay (off by default)

        self.extra_metadata = {
            "ID": "",
            "Species": "",
            "Circumference_cm": "",
            "DBH_cm": "",
            "Bark_thickness_mm": "",
            "Orientation": "",
            "Comment": ""
        }
        self._hover_fissure_id = None
        self.fissure_spine_pts = {}  # fissure_id -> list of (x, y) pixel coords

        # Feature Flags & Toggles
        self.analyze_sides_var = tk.BooleanVar(value=False)
        self.show_mask_var = tk.BooleanVar(value=True)
        self.show_ridge_var = tk.BooleanVar(value=True)
        self.show_side_var = tk.BooleanVar(value=True)
        self.show_spine_var = tk.BooleanVar(value=True)
        self.fissure_tone_var = tk.StringVar(value="")  # "Dark", "Light", "Mixed"
        self.reddish_brown_detected = False

        # v49: batch analysis state (a whole folder of pictures, one after the other)
        self.batch_state = None         # None | "ready" | "running" | "paused"
        self.batch_todo = []            # full paths of the pictures that still have to be analysed
        self.batch_width_cm = None      # width of ALL pictures in cm
        self.batch_total = 0            # number of pictures in this batch
        self.batch_done = 0             # pictures analysed and saved
        self._batch_review = []
        self.batch_failed = []          # (file name, reason) of pictures that could not be saved
        self.batch_stop_requested = False
        self._batch_after_id = None
        self._batch_last_error = ""
        self._batch_thread = None
        self._batch_result = None

        self.build_menu()
        self.build_ui()
        self.bind_shortcuts()

    # --------------------------------------------------------------------------
    # BLOCK 2.1: MENU & USER INTERFACE INITIALIZATION
    # --------------------------------------------------------------------------
    def build_menu(self):
        menubar = tk.Menu(self.root)

        file_menu = tk.Menu(menubar, tearoff=0)
        file_menu.add_command(label="Open raw image...", command=self.load_image)
        file_menu.add_command(label="Open pre-rectified image...", command=self.open_pre_rectified_image)
        file_menu.add_separator()
        file_menu.add_command(label="Export single-row CSV...", command=self.export_csv_results)
        file_menu.add_command(label="Merge multiple CSVs...", command=self.merge_csv_files)
        file_menu.add_separator()
        file_menu.add_command(label="Save .bark session...", command=self.save_bark_session)
        file_menu.add_command(label="Open .bark session...", command=self.load_bark_session)
        file_menu.add_separator()
        file_menu.add_command(label="Exit", command=self.root.quit)
        menubar.add_cascade(label="File", menu=file_menu)

        help_menu = tk.Menu(menubar, tearoff=0)
        help_menu.add_command(label="User manual", command=self.show_user_manual)
        help_menu.add_separator()
        help_menu.add_command(label="About", command=self.show_about)
        menubar.add_cascade(label="Help", menu=help_menu)

        self.root.config(menu=menubar)

    def build_ui(self):
        panel_container = tk.Frame(self.root, width=380, bg="#263238")
        panel_container.pack(side=tk.LEFT, fill=tk.Y)
        panel_container.pack_propagate(False)

        self.panel_canvas = tk.Canvas(panel_container, bg="#263238", highlightthickness=0)
        panel_scrollbar = tk.Scrollbar(panel_container, orient=tk.VERTICAL, command=self.panel_canvas.yview)

        self.panel = tk.Frame(self.panel_canvas, bg="#263238")
        self.panel.bind("<Configure>", lambda e: self.panel_canvas.configure(scrollregion=self.panel_canvas.bbox("all")))

        self.panel_canvas.create_window((0, 0), window=self.panel, anchor="nw", width=360)
        self.panel_canvas.configure(yscrollcommand=panel_scrollbar.set)

        self.panel_canvas.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        panel_scrollbar.pack(side=tk.RIGHT, fill=tk.Y)
        self.root.bind("<MouseWheel>", self._on_panel_scroll)

        tk.Label(self.panel, text="BARK ANALYSIS", font=("Arial", 13, "bold"), fg="#80deea", bg="#263238", pady=6).pack()

        def button(parent, text, command, state=tk.NORMAL, bg="#37474f", fg="white"):
            b = tk.Button(parent, text=text, command=command, state=state, font=("Arial", 8, "bold"),
                          bg=bg, fg=fg, activebackground="#455a64", activeforeground="white", pady=2, relief=tk.RAISED)
            b.pack(fill=tk.X, padx=8, pady=1)
            return b

        # SUB-SECTION 1: IMPORT OPTIONS
        sec_import = CollapsibleSection(self.panel, title="1. Import options")
        sec_import.pack(fill=tk.X, padx=6, pady=2)

        self.load_btn = button(sec_import.content_frame, "Load raw field image", self.load_image)
        self.open_rect_btn = button(sec_import.content_frame, "Open pre-rectified image", self.open_pre_rectified_image, bg="#5c6bc0")
        self.open_batch_btn = button(sec_import.content_frame, "Open folder for batch analysis", self.open_batch_folder, bg="#00796b")
        self.load_bark_btn = button(sec_import.content_frame, "Open .bark session", self.load_bark_session, bg="#6a1b9a")

        # SUB-SECTION 2: RECTIFICATION UI
        sec1 = CollapsibleSection(self.panel, title="2. Rectification")
        sec1.pack(fill=tk.X, padx=6, pady=2)

        self.line_btn = button(sec1.content_frame, "1. Draw ruler path (TOP)", self.start_polyline, tk.DISABLED)

        sens_frame = tk.Frame(sec1.content_frame, bg="#263238")
        sens_frame.pack(fill=tk.X, padx=8, pady=1)
        tk.Label(sens_frame, text="Tick detection sensitivity (%):", font=("Arial", 8), fg="#b0bec5", bg="#263238").pack(anchor="w")
        self.sens_slider = tk.Scale(sens_frame, from_=1, to=100, orient=tk.HORIZONTAL, bg="#263238", fg="white", highlightthickness=0)
        self.sens_slider.set(70)
        self.sens_slider.pack(fill=tk.X)

        self.edit_pts_btn = button(sec1.content_frame, "Edit tick marks (+/- points)", self.toggle_edit_points_mode, tk.DISABLED)
        self.add_pt_btn = self.edit_pts_btn
        self.del_pt_btn = self.edit_pts_btn
        self.calib_btn = button(sec1.content_frame, "Calibrate scale (2 points)", self.start_calibration, tk.DISABLED)
        self.clear_space = tk.Frame(sec1.content_frame, height=6, bg="#263238")
        self.clear_space.pack(fill=tk.X)
        self.clear_btn = button(sec1.content_frame, "Clear active ruler", self.clear_current, tk.DISABLED, bg="#b71c1c", fg="#ffffff")
        self.rect_btn = button(sec1.content_frame, "2. Execute rectification", self.rectify, tk.DISABLED, bg="#00897b")

        # SUB-SECTION 2: CROPPING UI
        sec2 = CollapsibleSection(self.panel, title="3. Cropping")
        sec2.pack(fill=tk.X, padx=6, pady=2)

        tk.Label(sec2.content_frame, text="", font=("Arial", 8, "italic"), fg="#b0bec5", bg="#263238").pack(anchor="w", padx=8, pady=1)
        self.crop_interactive_btn = button(sec2.content_frame, "Draw crop rectangle", self.enable_interactive_crop, tk.DISABLED, bg="#3949ab")

        crop_grid = tk.Frame(sec2.content_frame, bg="#263238")
        crop_grid.pack(fill=tk.X, padx=8, pady=2)

        tk.Label(crop_grid, text="Top margin (mm):", font=("Arial", 8), fg="#b0bec5", bg="#263238").grid(row=0, column=0, sticky="w")
        self.top_crop_entry = tk.Entry(crop_grid, width=6)
        self.top_crop_entry.insert(0, "0.0")
        self.top_crop_entry.grid(row=0, column=1, padx=5, pady=1)

        tk.Label(crop_grid, text="Bottom margin (mm):", font=("Arial", 8), fg="#b0bec5", bg="#263238").grid(row=1, column=0, sticky="w")
        self.bot_crop_entry = tk.Entry(crop_grid, width=6)
        self.bot_crop_entry.insert(0, "0.0")
        self.bot_crop_entry.grid(row=1, column=1, padx=5, pady=1)

        self.crop_margins_btn = button(sec2.content_frame, "Crop by margins", self.crop_margins, tk.DISABLED)
        self.undo_crop_btn = button(sec2.content_frame, "Undo last crop", self.undo_crop, tk.DISABLED, bg="#f4511e")

        # SUB-SECTION 3: QUANTITATIVE ANALYSIS
        sec3 = CollapsibleSection(self.panel, title="4. Quantitative analysis")
        sec3.pack(fill=tk.X, padx=6, pady=2)

        # --- Choose Fissure Tone ---
        tone_frame = tk.LabelFrame(sec3.content_frame, text="Choose fissure tone", font=("Arial", 8, "bold"), fg="#ffd740", bg="#263238", padx=6, pady=4)
        tone_frame.pack(fill=tk.X, padx=8, pady=(4, 2))
        tk.Label(tone_frame, text="Select fissure tone to enable analysis:", font=("Arial", 8), fg="#b0bec5", bg="#263238").pack(anchor="w")
        tone_combo_frame = tk.Frame(tone_frame, bg="#263238")
        tone_combo_frame.pack(fill=tk.X)
        self.tone_menu = tk.OptionMenu(
            tone_combo_frame, self.fissure_tone_var,
            "Dark", "Reddish-brown", "Mixed (Dark & Reddish-brown)", "Light",
            command=self._on_tone_selected
        )
        self.tone_menu.config(
            bg="#37474f", fg="white", activebackground="#455a64",
            activeforeground="white", relief=tk.FLAT,
            font=("Arial", 9), width=28
        )
        self.tone_menu["menu"].config(bg="#37474f", fg="white")
        self.tone_menu.pack(anchor="w", pady=2)

        fiss_frame = tk.Frame(sec3.content_frame, bg="#263238")
        fiss_frame.pack(fill=tk.X, padx=8, pady=1)

        tk.Label(fiss_frame, text="Structuring kernel (cm):", font=("Arial", 8), fg="#b0bec5", bg="#263238").pack(anchor="w")
        self.kernel_slider = tk.Scale(fiss_frame, from_=0.01, to=1.0, resolution=0.01, orient=tk.HORIZONTAL, bg="#263238", fg="white", highlightthickness=0)
        self.kernel_slider.set(0.05)
        self.kernel_slider.pack(fill=tk.X)

        tk.Label(fiss_frame, text="Minimum fissure area (cm²):", font=("Arial", 8), fg="#b0bec5", bg="#263238").pack(anchor="w")
        self.area_slider = tk.Scale(fiss_frame, from_=0.01, to=5.0, resolution=0.01, orient=tk.HORIZONTAL, bg="#263238", fg="white", highlightthickness=0)
        self.area_slider.set(0.15)
        self.area_slider.pack(fill=tk.X)

        tk.Label(fiss_frame, text="Minimum fissure spine length (cm):", font=("Arial", 8), fg="#80deea", bg="#263238").pack(anchor="w")
        self.width_slider = tk.Scale(fiss_frame, from_=0.01, to=2.0, resolution=0.01, orient=tk.HORIZONTAL, bg="#263238", fg="white", highlightthickness=0)
        self.width_slider.set(0.05)
        self.width_slider.pack(fill=tk.X)

        side_box = tk.Frame(sec3.content_frame, bg="#1c242b", padx=6, pady=2, highlightbackground="#37474f", highlightthickness=1)
        side_box.pack(fill=tk.X, padx=8, pady=2)
        tk.Checkbutton(side_box, text="Enable side analysis",
                       variable=self.analyze_sides_var, bg="#1c242b", fg="#ffd740", selectcolor="#263238",
                       activebackground="#1c242b", font=("Arial", 8, "bold"), justify=tk.LEFT).pack(anchor="w")


        depth_box = tk.LabelFrame(sec3.content_frame, text="Fissure depth & 3D side area", font=("Arial", 8, "bold"), fg="#80deea", bg="#263238", padx=6, pady=2)
        depth_box.pack(fill=tk.X, padx=8, pady=2)
        self.add_depth_btn = button(depth_box, "+ Add fissure depth (click)", self.enable_add_depth_mode, tk.DISABLED, bg="#7b1fa2")

        self.detect_btn = button(sec3.content_frame, "Run analysis", self.on_detect_button, tk.DISABLED, bg="#d81b60")
        self.metadata_btn = button(sec3.content_frame, "Additional metadata...", self.open_metadata_dialog, tk.NORMAL, bg="#00838f")

        # Clear overlays & masks moved to bottom with extra separation (v36)
        self.clear_sep_frame = tk.Frame(sec3.content_frame, height=12, bg="#263238")
        self.clear_sep_frame.pack(fill=tk.X)
        self.clear_canvas_btn = button(sec3.content_frame, "Clear overlays & masks", self.clear_canvas, tk.DISABLED, bg="#455a64")

        # RIGHT SIDE PANEL
        self.right_panel = tk.Frame(self.root, width=280, bg="#1c242b", highlightbackground="#37474f", highlightthickness=1)
        self.right_panel.pack(side=tk.RIGHT, fill=tk.Y)
        self.right_panel.pack_propagate(False)

        # 1. VIEW & OVERLAYS
        r_sec1 = CollapsibleSection(self.right_panel, title="VIEW & OVERLAYS", bg="#1c242b")
        r_sec1.pack(fill=tk.X, padx=4, pady=2)

        tgl_frame = tk.Frame(r_sec1.content_frame, bg="#1c242b")
        tgl_frame.pack(fill=tk.X, padx=4, pady=1)
        tk.Checkbutton(tgl_frame, text="Fissures", variable=self.show_mask_var, bg="#1c242b", fg="#ff5252",
                       selectcolor="#37474f", activebackground="#1c242b", font=("Arial", 9, "bold"), command=self.refresh).pack(anchor="w", pady=0)
        tk.Checkbutton(tgl_frame, text="Ridge", variable=self.show_ridge_var, bg="#1c242b", fg="#00ff00",
                       selectcolor="#37474f", activebackground="#1c242b", font=("Arial", 9, "bold"), command=self.refresh).pack(anchor="w", pady=0)
        tk.Checkbutton(tgl_frame, text="Side", variable=self.show_side_var, bg="#1c242b", fg="#ff00ff",
                       selectcolor="#37474f", activebackground="#1c242b", font=("Arial", 9, "bold"), command=self.refresh).pack(anchor="w", pady=0)
        tk.Checkbutton(tgl_frame, text="Fissure spines", variable=self.show_spine_var, bg="#1c242b", fg="#40c4ff",
                       selectcolor="#37474f", activebackground="#1c242b", font=("Arial", 9, "bold"), command=self.refresh).pack(anchor="w", pady=0)
        tk.Checkbutton(tgl_frame, text="Ridge spines", variable=self.show_ridge_spine_var, bg="#1c242b", fg="#ff9800",
                       selectcolor="#37474f", activebackground="#1c242b", font=("Arial", 9, "bold"), command=self.refresh).pack(anchor="w", pady=0)
        tk.Checkbutton(tgl_frame, text="V / X spine segments", variable=self.show_vx_var, bg="#1c242b", fg="#ffea00",
                       selectcolor="#37474f", activebackground="#1c242b", font=("Arial", 9, "bold"), command=self.refresh).pack(anchor="w", pady=0)

        # Toggle all layers button (v36)
        self.toggle_all_btn = button(r_sec1.content_frame, "Show / Hide all overlays", self.toggle_all_overlays, bg="#37474f", fg="white")

        # Interactive Box-Zoom button at bottom of section (v36)
        self.zoom_btn = button(r_sec1.content_frame, "Zoom", self.toggle_zoom_mode, bg="#37474f", fg="white")

        # 2. SYSTEM INFO
        r_sec2 = CollapsibleSection(self.right_panel, title="SYSTEM INFO", bg="#1c242b")
        r_sec2.pack(fill=tk.X, padx=4, pady=2)

        self.status = tk.Label(r_sec2.content_frame, text="Load an image to begin.", font=("Arial", 9),
                               fg="#e0e0e0", bg="#1c242b", justify=tk.LEFT, anchor="nw", wraplength=250)
        self.status.pack(fill=tk.X, padx=8, pady=1)

        self.calstatus = tk.Label(r_sec2.content_frame, text="Scale: Uncalibrated", font=("Arial", 9, "bold"),
                                  fg="#80deea", bg="#1c242b", justify=tk.LEFT, anchor="nw", wraplength=250)
        self.calstatus.pack(fill=tk.X, padx=8, pady=1)

        self.pt_list_label = tk.Label(r_sec2.content_frame, text="Active points: None", font=("Arial", 8),
                                      fg="#b0bec5", bg="#1c242b", justify=tk.LEFT, anchor="nw", wraplength=250)
        self.pt_list_label.pack(fill=tk.X, padx=8, pady=1)

        # 3. EXPORT OPTIONS
        r_sec3 = CollapsibleSection(self.right_panel, title="EXPORT OPTIONS", bg="#1c242b")
        r_sec3.pack(fill=tk.X, padx=4, pady=2)

        self.save_bark_btn = button(r_sec3.content_frame, "Export as .bark file", self.save_bark_session, tk.DISABLED, bg="#4a148c")
        self.export_csv_btn = button(r_sec3.content_frame, "Export as CSV", self.export_csv_results, tk.DISABLED, bg="#2e7d32")
        self.export_canvas_btn = button(r_sec3.content_frame, "Save canvas as PNG", self.export_canvas_image, tk.DISABLED, bg="#00838f")
        self.merge_csv_btn = button(r_sec3.content_frame, "CSV merger", self.merge_csv_files, tk.NORMAL, bg="#00796b")

        # 4. STATISTICS PANEL — auto-expands when upper sections collapse, has scrollbar
        r_sec4 = CollapsibleSection(self.right_panel, title="STATISTICS", bg="#1c242b")
        r_sec4.pack(fill=tk.BOTH, expand=True, padx=4, pady=2)

        stats_frame = tk.Frame(r_sec4.content_frame, bg="#1c242b")
        stats_frame.pack(fill=tk.BOTH, expand=True, padx=4, pady=2)

        stats_vscroll = tk.Scrollbar(stats_frame, orient=tk.VERTICAL)
        stats_vscroll.pack(side=tk.RIGHT, fill=tk.Y)

        self.stats_text = tk.Text(
            stats_frame,
            bg="#1c242b", fg="#e0e0e0",
            font=("Arial", 9),
            wrap=tk.WORD,
            relief=tk.FLAT,
            highlightthickness=0,
            state="disabled",
            yscrollcommand=stats_vscroll.set
        )
        self.stats_text.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        stats_vscroll.config(command=self.stats_text.yview)

        # Write initial placeholder
        self._reset_stats_text()

        # --- CENTER CANVAS AREA ---
        center_frame = tk.Frame(self.root, bg="#111820")
        center_frame.pack(side=tk.LEFT, expand=True, fill=tk.BOTH)

        self.hbar = tk.Scrollbar(center_frame, orient=tk.HORIZONTAL)
        self.vbar = tk.Scrollbar(center_frame, orient=tk.VERTICAL)

        self.canvas = tk.Canvas(center_frame, bg="#111820", cursor="crosshair", xscrollcommand=self.hbar.set, yscrollcommand=self.vbar.set, highlightthickness=0)

        self.hbar.config(command=self.canvas.xview)
        self.vbar.config(command=self.canvas.yview)

        self.vbar.pack(side=tk.RIGHT, fill=tk.Y)
        self.hbar.pack(side=tk.BOTTOM, fill=tk.X)
        self.canvas.pack(side=tk.LEFT, expand=True, fill=tk.BOTH)

        self.canvas.bind("<ButtonPress-1>", self.on_left_click)
        self.canvas.bind("<B1-Motion>", self.on_left_drag)
        self.canvas.bind("<ButtonRelease-1>", self.on_left_release)
        self.canvas.bind("<ButtonPress-2>", self.on_pan_start)
        self.canvas.bind("<B2-Motion>", self.on_pan_drag)
        self.canvas.bind("<ButtonPress-3>", self.on_right_click)
        self.canvas.bind("<Motion>", self.on_mouse_move)

        self.canvas.bind("<MouseWheel>", self.on_zoom)
        self.canvas.bind("<Button-4>", lambda e: self.on_zoom_step(e, 1.1))
        self.canvas.bind("<Button-5>", lambda e: self.on_zoom_step(e, 0.9))

        self.root.bind("<Configure>", self.resize)

    # --------------------------------------------------------------------------
    # BLOCK 2.1b: V36 UI & INTERACTIVE EXTENSIONS
    # --------------------------------------------------------------------------
    def toggle_all_overlays(self):
        """Toggle all overlay masks and spines on or off simultaneously (v36)."""
        vars_list = [
            self.show_mask_var,
            self.show_ridge_var,
            self.show_side_var,
            self.show_spine_var,
            self.show_ridge_spine_var
        ]
        any_on = any(v.get() for v in vars_list)
        new_val = not any_on
        for v in vars_list:
            v.set(new_val)
        self.refresh()

    def toggle_zoom_mode(self):
        """Toggle interactive box-zoom mode on/off (v36)."""
        self.zoom_box_active = not getattr(self, "zoom_box_active", False)
        if self.zoom_box_active:
            self.zoom_btn.config(bg="#00b0ff", fg="white", text="Zoom (Active)")
            try:
                self.canvas.config(cursor="sizing")
            except Exception:
                self.canvas.config(cursor="crosshair")
            self.set_status("ZOOM AREA:\nClick and drag a rectangle on the canvas to zoom in.\nClick Zoom again to disable.")
        else:
            self.zoom_btn.config(bg="#37474f", fg="white", text="Zoom")
            self.canvas.config(cursor="crosshair")
            self.zoom_box_start = None
            self.zoom_box_end = None
            self.canvas.delete("zoom_box")
            self.set_status("Zoom mode disabled.")

    def export_canvas_image(self):
        """Export the current canvas rendering to a PNG image file (v36)."""
        if self.img is None:
            messagebox.showwarning("Warning", "No image loaded to export.")
            return

        if self.path:
            base_name = os.path.splitext(os.path.basename(self.path))[0]
        else:
            base_name = "bark_analysis"
        default_name = f"{base_name}.png"

        p = filedialog.asksaveasfilename(
            title="Save Canvas Image as PNG",
            initialfile=default_name,
            defaultextension=".png",
            filetypes=[("PNG Image", "*.png"), ("All Files", "*.*")]
        )
        if not p: return

        try:
            cw = max(self.canvas.winfo_width(), 100)
            ch = max(self.canvas.winfo_height(), 100)

            # Canvas background #111820 -> BGR (32, 24, 17)
            canvas_img = np.full((ch, cw, 3), (32, 24, 17), dtype=np.uint8)

            display_img = self.img.copy()
            overlay = display_img.copy()
            has_overlay = False

            if self.show_ridge_var.get() and self.ridge_mask is not None and self.ridge_mask.shape[:2] == display_img.shape[:2]:
                overlay[self.ridge_mask == 255] = [0, 255, 0]
                has_overlay = True

            if self.show_side_var.get() and self.side_mask is not None and self.side_mask.shape[:2] == display_img.shape[:2]:
                overlay[self.side_mask == 255] = [255, 0, 255]
                has_overlay = True

            if self.show_mask_var.get() and self.fissure_mask is not None and self.fissure_mask.shape[:2] == display_img.shape[:2]:
                overlay[self.fissure_mask == 255] = [0, 0, 255]
                has_overlay = True

            if has_overlay:
                display_img = cv2.addWeighted(display_img, 0.65, overlay, 0.35, 0)

            if self.show_spine_var.get() and self.fissure_skeleton is not None and self.fissure_skeleton.shape[:2] == display_img.shape[:2]:
                display_img[self.fissure_skeleton == 255] = [255, 0, 0]

            if self.show_ridge_spine_var.get() and self.ridge_skeleton is not None and self.ridge_skeleton.shape[:2] == display_img.shape[:2]:
                display_img[self.ridge_skeleton == 255] = [0, 165, 255]

            h, w = display_img.shape[:2]
            nw = max(1, int(round(w * self.scale)))
            nh = max(1, int(round(h * self.scale)))

            interp = cv2.INTER_AREA if self.scale < 1.0 else cv2.INTER_LINEAR
            small = cv2.resize(display_img, (nw, nh), interpolation=interp)

            x0_can = max(0, int(round(self.pan_x)))
            y0_can = max(0, int(round(self.pan_y)))
            x1_can = min(cw, int(round(self.pan_x + nw)))
            y1_can = min(ch, int(round(self.pan_y + nh)))

            x0_sm = max(0, -int(round(self.pan_x)))
            y0_sm = max(0, -int(round(self.pan_y)))
            x1_sm = x0_sm + (x1_can - x0_can)
            y1_sm = y0_sm + (y1_can - y0_can)

            if x1_can > x0_can and y1_can > y0_can:
                canvas_img[y0_can:y1_can, x0_can:x1_can] = small[y0_sm:y1_sm, x0_sm:x1_sm]

            # Draw depth highlighted sub-segments
            if self.show_spine_var.get() and getattr(self, "fissure_depth_records", None):
                for rec in self.fissure_depth_records:
                    sub_seg = rec.get("sub_seg", [])
                    if len(sub_seg) < 2:
                        continue
                    pts_c = np.array([self.i2c(px, py) for px, py in sub_seg], dtype=np.int32).reshape((-1, 1, 2))
                    cv2.polylines(canvas_img, [pts_c], isClosed=False, color=(255, 255, 255), thickness=7, lineType=cv2.LINE_AA)
                    cv2.polylines(canvas_img, [pts_c], isClosed=False, color=(255, 196, 64), thickness=4, lineType=cv2.LINE_AA)

            # v46: V / X spine segments (only if the checkbox is ticked)
            if self.show_vx_var.get() and getattr(self, "vx_records", None):
                for rec in self.vx_records:
                    col_bgr = (0, 234, 255) if rec["kind"] == "V" else (255, 255, 24)
                    for arm in rec["arms"]:
                        if len(arm) < 2:
                            continue
                        pts_c = np.array([self.i2c(px, py) for px, py in arm], dtype=np.int32).reshape((-1, 1, 2))
                        cv2.polylines(canvas_img, [pts_c], isClosed=False, color=(255, 255, 255), thickness=7, lineType=cv2.LINE_AA)
                        cv2.polylines(canvas_img, [pts_c], isClosed=False, color=col_bgr, thickness=4, lineType=cv2.LINE_AA)
                    for j, (px, py) in enumerate(rec["points"]):
                        qx, qy = [int(round(v)) for v in self.i2c(px, py)]
                        cv2.circle(canvas_img, (qx, qy), 5, col_bgr, -1, lineType=cv2.LINE_AA)
                        cv2.circle(canvas_img, (qx, qy), 5, (255, 255, 255), 1, lineType=cv2.LINE_AA)
                        if j == 0:
                            short = f"{'F' if rec['cls'] == 'fissure' else 'R'}-{rec['kind']}{rec['id']}"
                            cv2.putText(canvas_img, short, (qx + 8, qy - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.4, col_bgr, 1, cv2.LINE_AA)

            # Draw lines / rulers
            for L in self.lines:
                if L.get("polyline"):
                    poly_c = np.array([self.i2c(*pt) for pt in L["polyline"]], dtype=np.int32).reshape((-1, 1, 2))
                    cv2.polylines(canvas_img, [poly_c], isClosed=False, color=(255, 229, 0), thickness=1, lineType=cv2.LINE_AA)
                for j, pt in enumerate(L.get("points", [])):
                    qx, qy = [int(round(v)) for v in self.i2c(*pt)]
                    if 0 <= qx < cw and 0 <= qy < ch:
                        cv2.circle(canvas_img, (qx, qy), 4, (255, 229, 0), -1, lineType=cv2.LINE_AA)
                        cv2.circle(canvas_img, (qx, qy), 4, (0, 0, 0), 1, lineType=cv2.LINE_AA)
                        cv2.putText(canvas_img, str(j+1), (qx + 7, qy - 7), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (255, 229, 0), 1, cv2.LINE_AA)

            if self.current_line:
                if self.current_line.get("polyline"):
                    poly_c = np.array([self.i2c(*pt) for pt in self.current_line["polyline"]], dtype=np.int32).reshape((-1, 1, 2))
                    cv2.polylines(canvas_img, [poly_c], isClosed=False, color=(0, 204, 255), thickness=1, lineType=cv2.LINE_AA)
                for j, pt in enumerate(self.current_line.get("points", [])):
                    qx, qy = [int(round(v)) for v in self.i2c(*pt)]
                    if 0 <= qx < cw and 0 <= qy < ch:
                        cv2.circle(canvas_img, (qx, qy), 4, (0, 204, 255), -1, lineType=cv2.LINE_AA)
                        cv2.circle(canvas_img, (qx, qy), 4, (0, 0, 0), 1, lineType=cv2.LINE_AA)
                        cv2.putText(canvas_img, str(j+1), (qx + 7, qy - 7), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (0, 204, 255), 1, cv2.LINE_AA)

            # Draw scale rectangle if calibrated
            if self.current_pxcm is not None:
                x0, y0 = [int(round(v)) for v in self.i2c(0, 0)]
                x1, y1 = [int(round(v)) for v in self.i2c(w, h)]
                cv2.rectangle(canvas_img, (x0, y0), (x1, y1), (118, 230, 0), 2, lineType=cv2.LINE_AA)

            is_success, buf = cv2.imencode(".png", canvas_img)
            if is_success:
                with open(p, "wb") as fh:
                    fh.write(buf)
                messagebox.showinfo("Export Successful", f"Canvas image saved successfully:\n{os.path.basename(p)}")
                self.set_status(f"Canvas image saved: {os.path.basename(p)}")
            else:
                messagebox.showerror("Export Error", "Failed to encode canvas image as PNG.")
        except Exception as e:
            messagebox.showerror("Export Error", f"Failed to save canvas image:\n{str(e)}")

    @staticmethod
    def _project_point_on_polyline(poly_pts, mouse_pt):
        """
        Projects mouse_pt onto poly_pts. Returns: (proj_pt, dist, normal_vector)
        where normal_vector is the unit normal perpendicular to the segment.
        """
        pts = np.array(poly_pts, dtype=np.float32)
        m = np.array(mouse_pt, dtype=np.float32)
        best_dist = float("inf")
        best_proj = None
        best_normal = (0.0, 1.0)
        for i in range(len(pts) - 1):
            p1, p2 = pts[i], pts[i+1]
            v = p2 - p1
            v_len_sq = float(np.sum(v**2))
            if v_len_sq < 1e-12:
                continue
            u = float(np.clip(np.dot(m - p1, v) / v_len_sq, 0.0, 1.0))
            proj = p1 + u * v
            d = float(np.hypot(m[0] - proj[0], m[1] - proj[1]))
            if d < best_dist:
                best_dist = d
                best_proj = (float(proj[0]), float(proj[1]))
                L = float(np.hypot(v[0], v[1]))
                best_normal = (float(-v[1] / L), float(v[0] / L))
        return best_proj, best_dist, best_normal

    def update_rectification_ui_state(self):
        """
        Dynamically updates the states and labels of rectification buttons (v36).
        Only enables actions that are currently valid in the workflow.
        """
        num_rulers = len(self.lines)
        if self.img is None:
            self.line_btn.config(state=tk.DISABLED, text="1. Draw ruler path (TOP)")
            self.edit_pts_btn.config(state=tk.DISABLED, text="Edit tick marks (+/- points)", bg="#37474f")
            self.calib_btn.config(state=tk.DISABLED)
            self.clear_btn.config(state=tk.DISABLED)
            self.rect_btn.config(state=tk.DISABLED)
            return

        if self.current_pxcm is not None:
            self.line_btn.config(state=tk.DISABLED, text="1. Draw ruler path")
            self.edit_pts_btn.config(state=tk.DISABLED, text="Edit tick marks (+/- points)", bg="#37474f")
            self.calib_btn.config(state=tk.DISABLED)
            self.clear_btn.config(state=tk.DISABLED)
            self.rect_btn.config(state=tk.DISABLED)
            return

        if self.current_line is not None:
            self.line_btn.config(state=tk.DISABLED)
            self.clear_btn.config(state=tk.NORMAL)

            pts_count = len(self.current_line.get("points", []))
            if self.mode == "EDIT_POINTS":
                self.edit_pts_btn.config(state=tk.NORMAL, text="Finish editing tick marks", bg="#00838f")
            else:
                self.edit_pts_btn.config(state=tk.NORMAL, text="Edit tick marks (+/- points)", bg="#37474f")

            if pts_count >= 2 and self.mode != "DRAW_POLYLINE":
                self.calib_btn.config(state=tk.NORMAL)
            else:
                self.calib_btn.config(state=tk.DISABLED)
            self.rect_btn.config(state=tk.DISABLED)
        else:
            self.edit_pts_btn.config(state=tk.DISABLED, text="Edit tick marks (+/- points)", bg="#37474f")
            self.calib_btn.config(state=tk.DISABLED)
            self.clear_btn.config(state=tk.DISABLED)

            if num_rulers == 0:
                self.line_btn.config(state=tk.NORMAL, text="1. Draw ruler path (TOP)")
                self.rect_btn.config(state=tk.DISABLED)
            elif num_rulers == 1:
                self.line_btn.config(state=tk.NORMAL, text="1. Draw ruler path (BOTTOM)")
                self.rect_btn.config(state=tk.DISABLED)
            else:
                self.line_btn.config(state=tk.DISABLED, text="1. Draw ruler path (Done)")
                self.rect_btn.config(state=tk.NORMAL)

    def toggle_edit_points_mode(self):
        """Toggle tick mark point editing on/off (v36)."""
        if self.mode == "EDIT_POINTS":
            self.mode = None
            self.preview_tick_pt = None
            self.set_status("Tick point editing finished.\nClick 'Calibrate scale (2 points)' when ready.")
        else:
            self.mode = "EDIT_POINTS"
            self.set_status("EDIT TICK MARKS:\n• Hover over ruler: preview tick mark\n• Left click: Add tick point on ruler path\n• Right click: Delete nearby tick point")
        self.update_rectification_ui_state()
        self.draw()

    def bind_shortcuts(self):
        self.root.bind("<Key-r>", lambda e: self.reset_view())
        self.root.bind("<Key-R>", lambda e: self.reset_view())
        self.root.bind("<Escape>", lambda e: self.clear_active_mode())

    def _on_tone_selected(self, value):
        """Enable/disable Run analysis button based on fissure tone selection."""
        if value in ("Dark", "Reddish-brown", "Mixed (Dark & Reddish-brown)", "Light"):
            # Only enable if image is loaded and calibrated
            if self.img is not None and self.current_pxcm is not None:
                self.detect_btn.config(state=tk.NORMAL)
            else:
                self.detect_btn.config(state=tk.DISABLED)
        else:
            self.detect_btn.config(state=tk.DISABLED)
        if self.batch_state is not None:
            self._batch_update_button()          # v49: batch buttons follow the tone choice

    def _on_panel_scroll(self, event):
        x, y = self.root.winfo_pointerxy()
        try:
            widget = self.root.winfo_containing(x, y)
            if widget and str(widget).startswith(str(self.panel_canvas)):
                self.panel_canvas.yview_scroll(int(-1 * (event.delta / 120)), "units")
        except Exception:
            pass

    def show_user_manual(self):
        manual_text = (
            f"BARK MICROQUADRAT QUANTITATIVE ANALYZER v{APP_VERSION}\n"
            "=============================================\n\n"
            "1. RECTIFICATION & CROPPING:\n"
            "   - Load field image, draw ruler paths on top and bottom rulers.\n"
            "   - Point index numbers (1, 2, 3...) appear next to points and in Info Panel.\n"
            "   - Calibrate scale using 2 points (using cm) and execute perspective rectification.\n"
            "   - Crop tool is available at any time to remove boundaries. (Values in mm!)\n\n"
            "2. DIRECT PRE-RECTIFIED ANALYSIS:\n"
            "   - Click 'Open Pre-Rectified Image...' and enter image width in cm.\n\n"
            "   - 'Open folder for batch analysis': choose a folder, enter the width (cm) of ALL pictures,\n"
            "     choose the tone and settings, then 'Run batch analysis'. Every picture is saved as\n"
            "     <picture name>.bark and <picture name>.csv in the same folder. Use Stop / Continue as needed.\n\n"
            "3. FISSURES AND RIDGES\n"
            "   Align the stem vertically. Choose the fissure tone and check the masks on each bark type.\n"
            "   Dark and Mixed modes compensate for broad shading at the left and right edges. "
            "Check dark fissures near the frame. The image width stays unchanged.\n"
            "   In Statistics, Ecological Indices follows Quadrat. Orientation vector (σ) measures "
            "the spread of local fissure axes in degrees, weighted by spine length. "
            "Parallel axes give 0°. No usable axis or a zero resultant gives N/A. "
            "The fissure pattern is Longitudinal, Tessellated or Irregular. "
            "These labels describe the alignment of the sampled spines. "
            "A transverse network alone falls under Irregular.\n"
            "   The V-index counts single junctions. The X-index counts closely associated junction pairs "
            "within 0.5 cm, including coincident points. Counts are separate for fissures and ridges. "
            "Enable V / X spine segments and hover to see numbered locations.\n"
            "   Branching intensity counts junctions per cm of spine. Edge density measures internal "
            "fissure boundary length per cm². Enclosed ridge patches do not touch the frame.\n\n"
            "4. DEPTH AND SURFACE\n"
            "   Enable side analysis before detection for surface estimates. Click + Add fissure depth "
            "and a blue spine, then enter depth in mm. Right-click a marker to remove a reading. "
            "Each reading covers up to 1 cm on each side along one branch. Overlap is averaged. "
            "D/W is the median of local depth-to-width ratios. SD describes spread, in cm.\n"
            "   Volume assumes triangular fissures along measured intervals only. For the Rugosity Index (RI), "
            "unmeasured lengths and fissure floors are planar. Compare sampled length percentages. "
            "Both quantities are estimates. Rerunning detection replaces depth readings after confirmation.\n\n"
            "5. QUALITY AND EXPORT\n"
            "   Check Analysis_Status before pooling data. A completed zero is exported. Low contrast "
            "or a full mask produces a flagged row with blank measurements. Blank means unavailable. "
            "A .bark session retains the masks and measurements. Older sessions keep the original "
            "segmentation until you run detection again. Verify old aspect metadata. "
            "The CSV merger checks that columns match."
        )
        win = tk.Toplevel(self.root)
        win.title("User manual")
        win.geometry("660x600")
        txt = tk.Text(win, wrap=tk.WORD, font=("Arial", 9), bg="#eceff1", fg="#263238", padx=12, pady=12)
        txt.insert(tk.END, manual_text)
        txt.config(state=tk.DISABLED)
        scroll = tk.Scrollbar(win, command=txt.yview)
        scroll.pack(side=tk.RIGHT, fill=tk.Y)
        txt.config(yscrollcommand=scroll.set)
        txt.pack(side=tk.LEFT, expand=True, fill=tk.BOTH)

    def show_about(self):
        win = tk.Toplevel(self.root)
        win.title("About")
        win.geometry("500x250")
        tk.Label(win, text=f"Bark Microquadrat Quantitative Analyzer v{APP_VERSION}", font=("Arial", 12, "bold")).pack(pady=15)
        tk.Label(win, text="Készítő: László Zoltán\nEötvös Loránd University\nDepartment of Plant Systematics, Ecology and Theoretical Biology.", font=("Arial", 10), justify=tk.CENTER).pack(pady=5)

        link = tk.Label(win, text="e-mail: laszlo.zoltan@ttk.elte.hu", fg="blue", cursor="hand2", font=("Arial", 10, "underline"))
        link.pack(pady=10)
        link.bind("<Button-1>", lambda e: webbrowser.open("mailto:laszlo.zoltan@ttk.elte.hu"))

    def set_status(self, text):
        self.status.config(text=text)


    def open_metadata_dialog(self):
        """Open popup dialog for entering optional extra metadata."""
        win = tk.Toplevel(self.root)
        win.title("Additional metadata")
        win.resizable(False, False)
        win.configure(bg="#263238")
        win.grab_set()

        lbl_cfg = dict(bg="#263238", fg="#b0bec5", font=("Arial", 9), anchor="w")
        entry_cfg = dict(bg="#37474f", fg="white", insertbackground="white",
                         relief=tk.FLAT, font=("Arial", 9), width=26)

        v_id      = tk.StringVar(value=self.extra_metadata["ID"])
        v_species = tk.StringVar(value=self.extra_metadata["Species"])
        v_circ    = tk.StringVar(value=self.extra_metadata["Circumference_cm"])
        v_dbh     = tk.StringVar(value=self.extra_metadata["DBH_cm"])
        v_bark    = tk.StringVar(value=self.extra_metadata["Bark_thickness_mm"])
        v_orient  = tk.StringVar(value=self.extra_metadata["Orientation"])
        v_comment = tk.StringVar(value=self.extra_metadata["Comment"])

        rows = [
            ("ID:", v_id), ("Species:", v_species),
            ("Circumference (cm):", v_circ), ("DBH (cm):", v_dbh),
            ("Total bark thickness (mm):", v_bark),
        ]
        for r, (lbl, var) in enumerate(rows):
            tk.Label(win, text=lbl, **lbl_cfg).grid(row=r, column=0, padx=(12, 6), pady=4, sticky="w")
            tk.Entry(win, textvariable=var, **entry_cfg).grid(row=r, column=1, padx=(0, 12), pady=4, sticky="ew")

        tk.Label(win, text="Orientation:", **lbl_cfg).grid(row=5, column=0, padx=(12, 6), pady=4, sticky="w")
        orient_menu = tk.OptionMenu(win, v_orient, "", "North", "South")
        orient_menu.config(bg="#37474f", fg="white", activebackground="#455a64",
                           relief=tk.FLAT, font=("Arial", 9))
        orient_menu.grid(row=5, column=1, padx=(0, 12), pady=4, sticky="ew")

        tk.Label(win, text="Comment:", **lbl_cfg).grid(row=6, column=0, padx=(12, 6), pady=4, sticky="w")
        tk.Entry(win, textvariable=v_comment, **entry_cfg).grid(row=6, column=1, padx=(0, 12), pady=4, sticky="ew")

        def _auto_dbh(*_):
            try:
                c = float(v_circ.get())
                if c > 0:
                    v_dbh.set(f"{c / 3.141592653589793:.2f}")
            except ValueError:
                pass
        v_circ.trace_add("write", _auto_dbh)

        def _save():
            self.extra_metadata["ID"]               = v_id.get().strip()
            self.extra_metadata["Species"]           = v_species.get().strip()
            self.extra_metadata["Circumference_cm"]  = v_circ.get().strip()
            self.extra_metadata["DBH_cm"]            = v_dbh.get().strip()
            self.extra_metadata["Bark_thickness_mm"] = v_bark.get().strip()
            self.extra_metadata["Orientation"]       = v_orient.get()
            self.extra_metadata["Comment"]           = v_comment.get().strip()
            self.update_stats_display()
            win.destroy()

        btn_frame = tk.Frame(win, bg="#263238")
        btn_frame.grid(row=7, column=0, columnspan=2, pady=10)
        tk.Button(btn_frame, text="Save", command=_save,
                  bg="#00838f", fg="white", font=("Arial", 9, "bold"),
                  relief=tk.FLAT, padx=16, pady=4).pack(side=tk.LEFT, padx=6)
        tk.Button(btn_frame, text="Cancel", command=win.destroy,
                  bg="#37474f", fg="white", font=("Arial", 9),
                  relief=tk.FLAT, padx=16, pady=4).pack(side=tk.LEFT, padx=6)
        win.columnconfigure(1, weight=1)

    # --------------------------------------------------------------------------
    # BLOCK 2.1b: STATS TEXT WIDGET HELPERS
    # --------------------------------------------------------------------------
    def _reset_stats_text(self):
        """Reset the stats_text widget to the initial placeholder."""
        self.stats_text.config(state="normal")
        self.stats_text.delete("1.0", tk.END)
        self.stats_text.insert(tk.END, "No analysis run yet.")
        self.stats_text.config(state="disabled")

    @property
    def fissure_orientation_vector(self):
        """The v50 label σ denotes dispersion. Use the axial SD of the sampled spines."""
        return self.network_stats.get("axial_sd_deg")

    def _result_row(self):
        """One source of truth for the on-screen summary, CSV and .bark session."""
        name = os.path.basename(self.path or "")
        stem = os.path.splitext(name)[0]
        meta, cfg, n = self.extra_metadata, self.run_settings, self.network_stats
        area = self.img.shape[0] * self.img.shape[1] / self.current_pxcm**2
        ok = self.analysis_status in ("ok", "zero_detected")
        count = len(self.fissure_metrics)
        depths = list(self.fissure_depths.values())
        length = n.get("total_length_cm") or 0.0
        ridge_length = n.get("ridge_length_cm") or 0.0
        f, r, s = (n.get(cls + "_area_cm2", 0.0) for cls in ("fissure", "ridge", "side"))

        def density(num):
            return num * 10000.0 / area

        def intensity(v, x, cm):
            return (v + (2 * x if SPINE_V_EXCLUDES_X else 0)) / cm if cm else None

        row = dict(
            Sample_ID=meta.get("ID") or stem, Species=meta.get("Species", ""),
            Circumference_cm=meta.get("Circumference_cm", ""), DBH_cm=meta.get("DBH_cm", ""),
            Bark_thickness_mm=meta.get("Bark_thickness_mm", ""), Orientation=meta.get("Orientation", ""),
            Comment=meta.get("Comment", ""), ID=stem, Image_Name=name,
            Scale_px_per_cm=self.current_pxcm, Image_Area_cm2=area,
            Analysis_Status=self.analysis_status, Analyzer_Version=APP_VERSION,
            Segmentation_Version=self.source_version, Fissure_Tone=cfg.get("fissure_tone"),
            Side_Analysis=cfg.get("analyze_sides"), Kernel_cm=cfg.get("slider_kernel"),
            Min_Area_cm2=cfg.get("slider_area"), Min_Spine_cm=cfg.get("slider_width"))
        values = dict(
            Total_Fissures=count, Fissure_Count_per_m2=density(count),
            Total_Fissure_Length_cm=length, Mean_Fissure_Length_cm=length / count if count else None,
            Total_Fissure_Area_cm2=f, Fissure_Coverage_pct=100 * f / area,
            Mean_Fissure_Width_cm=n.get("mean_width_cm"), Fissure_Width_SD_cm=n.get("width_sd_cm"),
            Median_Fissure_Width_cm=n.get("median_width_cm"), Fissure_Width_IQR_cm=n.get("width_iqr_cm"),
            Fissure_Width_P90_cm=n.get("width_p90_cm"),
            Fissure_Pattern=self.fissure_pattern, Vertical_Orientation_Ratio_pct=n.get("vertical_ratio_pct"),
            Fissure_Edge_Length_cm=n.get("fissure_edge_length_cm"),
            Fissure_Edge_Density_cm_per_cm2=n.get("fissure_edge_density_cm_per_cm2"),
            V_Index_Fissure=self.v_index_fissure, X_Index_Fissure=self.x_index_fissure,
            V_Index_Fissure_per_m2=density(self.v_index_fissure),
            X_Index_Fissure_per_m2=density(self.x_index_fissure),
            Branching_Intensity_Fissure_per_cm=intensity(self.v_index_fissure, self.x_index_fissure, length),
            Ridge_Area_cm2=r, Ridge_Coverage_pct=100 * r / area,
            Total_Ridge_Length_cm=ridge_length,
            V_Index_Ridge=self.v_index_ridge, X_Index_Ridge=self.x_index_ridge,
            V_Index_Ridge_per_m2=density(self.v_index_ridge), X_Index_Ridge_per_m2=density(self.x_index_ridge),
            Branching_Intensity_Ridge_per_cm=intensity(self.v_index_ridge, self.x_index_ridge, ridge_length),
            Enclosed_Ridge_Count=n.get("enclosed_ridge_count"),
            Enclosed_Ridge_Density_per_m2=n.get("enclosed_ridge_density_per_m2"),
            Side_Area_cm2=s, Side_Coverage_pct=100 * s / area,
            Measured_Depths_Count=len(depths), Mean_Fissure_Depth_cm=float(np.mean(depths)) if depths else None,
            Fissure_Depth_SD_cm=float(np.std(depths)) if len(depths) > 1 else None,
            Measured_Length_cm=self.measured_length_cm, Measured_Length_pct=self.measured_length_pct,
            Depth_Width_Ratio=self.depth_to_width_ratio, Depth_Width_IQR=self.depth_width_iqr,
            Fissure_Volume_cm3=self.fissure_volume_cm3,
            Fissure_Volume_Density_cm3_per_cm2=self.fissure_volume_density,
            Estimated_Side_3D_Area_cm2=self.estimated_3d_side_area_cm2, Ratio_3D_vs_2D=self.ratio_3d_vs_2d,
            Rugosity_Index=self.rugosity_index,
            Fissure_Orientation_Vector_deg=self.fissure_orientation_vector,
            Side_Width_Fallback_Count=self.side_width_fallback_count if self.rugosity_index is not None else None,
            Excluded_Depths_Count=len(self.excluded_depth_records),
            # Legacy totals are retained for existing analyses. Use class columns for comparisons.
            V_Index=self.v_index, X_Index=self.x_index,
            V_Index_per_m2=density(self.v_index), X_Index_per_m2=density(self.x_index))
        row.update(values if ok else dict.fromkeys(values))
        return row

    def update_stats_display(self):
        if self.analysis_status == "not_run":
            self._reset_stats_text()
            return
        row = self._result_row()
        lines = ["── QUADRAT ───────────────────", row["Image_Name"],
                 self.QC_MESSAGES[self.analysis_status]]
        for k, label in (("Sample_ID", "ID"), ("Species", "Species"), ("Circumference_cm", "Circumference (cm)"),
                         ("DBH_cm", "DBH (cm)"), ("Bark_thickness_mm", "Bark thickness (mm)"),
                         ("Orientation", "Aspect"), ("Comment", "Comment"), ("Fissure_Tone", "Tone")):
            if row[k]:
                lines.append(f"{label}  {row[k]}")
        lines.append(f"Scale  {self.current_pxcm:.2f} px/cm")
        lines.append(f"Area  {row['Image_Area_cm2']:.3f} cm²")
        if self.source_version != APP_VERSION:
            lines.append(f"Saved segmentation  {self.source_version}")
        def show(title, entries):
            lines.extend(("", "── " + title + " ──────────────────"))
            for k, label, unit, dp in entries:
                value = row[k]
                if value is None:
                    text = "N/A"
                elif isinstance(value, str):
                    text = value
                else:
                    text = f"{value:.{dp}f}{unit}"
                lines.append(f"{label}  {text}")

        def branch_entries(cls):
            return [(f"V_Index_{cls}", "V-index", "", 0),
                    (f"X_Index_{cls}", "X-index", "", 0),
                    (f"V_Index_{cls}_per_m2", "V-index density", " /m²", 2),
                    (f"X_Index_{cls}_per_m2", "X-index density", " /m²", 2)]

        if self.analysis_status in ("ok", "zero_detected"):
            # Restore the three v50 entries together. Show each additional
            # ecological index once, separate from the class measurements.
            show("ECOLOGICAL INDICES", [
                ("Rugosity_Index", "Rugosity Index (RI)", "", 5),
                ("Fissure_Orientation_Vector_deg", "Orientation vector (σ)", "°", 2),
                ("Depth_Width_Ratio", "Depth/Width ratio (D/W)", "", 4),
                ("Fissure_Pattern", "Fissure pattern", "", 0),
                ("Fissure_Edge_Density_cm_per_cm2", "Fissure edge density", " cm/cm²", 4),
                ("Branching_Intensity_Fissure_per_cm", "Fissure branching intensity", " /cm", 3),
                ("Branching_Intensity_Ridge_per_cm", "Ridge branching intensity", " /cm", 3),
                ("Fissure_Volume_Density_cm3_per_cm2", "Fissure volume density", " cm³/cm²", 6),
                ("Enclosed_Ridge_Density_per_m2", "Enclosed ridge patch density", " /m²", 2)
            ])
            if row["Fissure_Pattern"] and row["Fissure_Orientation_Vector_deg"] is None:
                lines.append("σ is undefined without a preferred axis.")
            if row["Rugosity_Index"] is None:
                if not row["Total_Fissures"]:
                    lines.append("RI requires a detected fissure.")
                elif not row["Side_Analysis"]:
                    lines.append("For RI, enable side analysis and rerun.")
                elif not row["Side_Area_cm2"]:
                    lines.append("RI unavailable. No side area mapped.")
                else:
                    lines.append("For RI, add a fissure depth.")
            show("FISSURES", [
                ("Total_Fissures", "Count", "", 0),
                ("Fissure_Count_per_m2", "Density", " /m²", 2),
                ("Total_Fissure_Area_cm2", "Area", " cm²", 3),
                ("Fissure_Coverage_pct", "Cover", "%", 2),
                ("Total_Fissure_Length_cm", "Total length", " cm", 3),
                ("Mean_Fissure_Length_cm", "Mean length", " cm", 3),
                ("Mean_Fissure_Width_cm", "Mean width", " cm", 4),
                ("Fissure_Width_SD_cm", "Width SD", " cm", 4),
                ("Vertical_Orientation_Ratio_pct", "Vertical length", "%", 1)
            ] + branch_entries("Fissure"))
            show("RIDGES", [
                ("Ridge_Area_cm2", "Area", " cm²", 3),
                ("Ridge_Coverage_pct", "Cover", "%", 2),
                ("Total_Ridge_Length_cm", "Total length", " cm", 3),
                ("Enclosed_Ridge_Count", "Enclosed patches", "", 0)
            ] + branch_entries("Ridge"))
            if not row["Side_Analysis"]:
                lines.append("Sides off. Ridge includes all non-fissure pixels.")
            show("DEPTHS", [
                ("Measured_Depths_Count", "Measurements", "", 0),
                ("Mean_Fissure_Depth_cm", "Mean depth", " cm", 4),
                ("Fissure_Depth_SD_cm", "Depth SD", " cm", 4),
                ("Measured_Length_cm", "Unique length sampled", " cm", 3),
                ("Measured_Length_pct", "Length sampled", "%", 1)
            ])
            if self.excluded_depth_records:
                lines.append(f"Excluded readings  {len(self.excluded_depth_records)}")
            show("SIDE AND SURFACE", [
                ("Side_Area_cm2", "Projected side area", " cm²", 3),
                ("Side_Coverage_pct", "Side cover", "%", 2),
                ("Estimated_Side_3D_Area_cm2", "Estimated side surface", " cm²", 3),
                ("Ratio_3D_vs_2D", "Side surface / projected", "", 4),
                ("Side_Width_Fallback_Count", "Fallback side widths", "", 0)
            ])
        self.stats_text.config(state="normal")
        self.stats_text.delete("1.0", tk.END)
        self.stats_text.insert(tk.END, "\n".join(lines))
        self.stats_text.config(state="disabled")

    # --------------------------------------------------------------------------
    # BLOCK 2.2: IMAGE LOADING & VIEW NAVIGATION
    # --------------------------------------------------------------------------
    def load_image(self):
        if not self._batch_leave_ok(): return
        p = filedialog.askopenfilename(filetypes=[("Images", "*.jpg *.jpeg *.png *.tif *.tiff *.bmp"), ("All Files", "*.*")])
        if not p: return

        data = np.fromfile(p, dtype=np.uint8)
        img = cv2.imdecode(data, cv2.IMREAD_COLOR)
        if img is None:
            messagebox.showerror("Error", "Failed to load image file.")
            return

        self.path = p
        self.raw_img = img.copy()
        self.img = img.copy()
        self.undo_img = None
        self.undo_raw_img = None

        self.lines = []
        self.current_line = None
        self.current_pxcm = None
        self._reset_measurements()
        self.extra_metadata = {
            "ID": "",
            "Species": "",
            "Circumference_cm": "",
            "DBH_cm": "",
            "Bark_thickness_mm": "",
            "Orientation": "",
            "Comment": ""
        }
        self._hover_fissure_id = None
        self.fissure_spine_pts = {}  # fissure_id -> list of (x, y) pixel coords
        self.fissure_tone_var.set("")
        self.mode = None

        self.preview_tick_pt = None
        self.crop_interactive_btn.config(state=tk.NORMAL)
        self.crop_margins_btn.config(state=tk.NORMAL)
        self.undo_crop_btn.config(state=tk.DISABLED)
        self.export_canvas_btn.config(state=tk.NORMAL)
        self.update_rectification_ui_state()
        self.clear_canvas_btn.config(state=tk.NORMAL)
        self.detect_btn.config(state=tk.DISABLED)
        self.add_depth_btn.config(state=tk.DISABLED)
        self.export_csv_btn.config(state=tk.DISABLED)
        self.export_canvas_btn.config(state=tk.NORMAL)
        self.save_bark_btn.config(state=tk.NORMAL)
        self._reset_stats_text()

        self.update_rectification_ui_state()
        self.reset_view()
        self.set_status(f"Raw image loaded ({img.shape[1]}×{img.shape[0]} px).\nClick '1. Draw ruler path (TOP)' to start rectification.")
        self.update_calstatus()
        self.refresh()

    def open_pre_rectified_image(self):
        if not self._batch_leave_ok(): return
        p = filedialog.askopenfilename(title="Select Pre-Rectified Image", filetypes=[("Images", "*.jpg *.jpeg *.png *.tif *.tiff *.bmp"), ("All Files", "*.*")])
        if not p: return

        data = np.fromfile(p, dtype=np.uint8)
        img = cv2.imdecode(data, cv2.IMREAD_COLOR)
        if img is None:
            messagebox.showerror("Error", "Failed to load image file.")
            return

        width_cm = simpledialog.askfloat(
            "Image Scale Calibration",
            "Enter total width of the rectified image in centimeters (cm):",
            minvalue=0.1, maxvalue=1000.0
        )
        if width_cm is None: return

        self._load_rectified_image(p, width_cm, img)

    def _load_rectified_image(self, p, width_cm, img):
        """Put a pre-rectified picture (width known) into the program. Used by the normal
        'Open pre-rectified image' and, since v49, by the batch analysis."""
        self.path = p
        self.raw_img = img.copy()
        self.img = img.copy()
        self.undo_img = None
        self.undo_raw_img = None

        width_px = img.shape[1]
        self.current_pxcm = width_px / width_cm

        self.lines = []
        self.current_line = None
        self._reset_measurements()
        self.export_csv_btn.config(state=tk.DISABLED)
        self.add_depth_btn.config(state=tk.DISABLED)
        self.extra_metadata = {
            "ID": "",
            "Species": "",
            "Circumference_cm": "",
            "DBH_cm": "",
            "Bark_thickness_mm": "",
            "Orientation": "",
            "Comment": ""
        }
        self._hover_fissure_id = None
        self.fissure_spine_pts = {}  # fissure_id -> list of (x, y) pixel coords
        self.mode = None

        self.clear_canvas_btn.config(state=tk.NORMAL)
        if self.fissure_tone_var.get() in ("Dark", "Reddish-brown", "Mixed (Dark & Reddish-brown)", "Light"):
            self.detect_btn.config(state=tk.NORMAL)
        else:
            self.detect_btn.config(state=tk.DISABLED)
        self.preview_tick_pt = None
        self.crop_interactive_btn.config(state=tk.NORMAL)
        self.crop_margins_btn.config(state=tk.NORMAL)
        self.undo_crop_btn.config(state=tk.DISABLED)
        self.export_canvas_btn.config(state=tk.NORMAL)
        self.update_rectification_ui_state()
        self.save_bark_btn.config(state=tk.NORMAL)
        self._reset_stats_text()

        self.reset_view()
        self.update_calstatus()
        self.set_status(f"Pre-rectified image loaded ({img.shape[1]}×{img.shape[0]} px).\nWidth: {width_cm:.2f} cm -> Scale: {self.current_pxcm:.2f} px/cm.")
        self.refresh()

    # --------------------------------------------------------------------------
    # BLOCK 2.1b: BATCH ANALYSIS OF A WHOLE FOLDER (v49)
    # --------------------------------------------------------------------------
    BATCH_IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png", ".tif", ".tiff", ".bmp")
    BATCH_TONES = ("Dark", "Reddish-brown", "Mixed (Dark & Reddish-brown)", "Light")

    def _batch_tone_chosen(self):
        return self.fissure_tone_var.get() in self.BATCH_TONES

    def _batch_leave_ok(self):
        """Called before another picture / session is loaded. Returns False if that must not happen now."""
        st = self.batch_state
        if st is None:
            return True
        if st == "running":
            messagebox.showinfo("Batch analysis", "A batch analysis is running.\n\nClick 'Stop batch analysis' first.")
            return False
        if st == "paused":
            if not messagebox.askyesno(
                    "Batch analysis",
                    f"A batch analysis is paused ({self.batch_done + len(self.batch_failed)} of "
                    f"{self.batch_total} pictures done).\n\nLeave it and load something else?\n"
                    "(The pictures already analysed keep their saved files.)"):
                return False
        self._batch_reset()
        return True

    def _batch_reset(self):
        if self._batch_after_id is not None:
            try:
                self.root.after_cancel(self._batch_after_id)
            except Exception:
                pass
        self._batch_after_id = None
        self._batch_release_grab()
        self.batch_state = None
        self.batch_todo = []
        self.batch_total = 0
        self.batch_done = 0
        self._batch_review = []
        self.batch_failed = []
        self.batch_stop_requested = False
        self.root.config(cursor="")
        self.canvas.config(cursor="crosshair")
        self._batch_update_button()

    def _batch_update_button(self):
        """The 'Run analysis' button is Run / Stop / Continue, depending on the batch state."""
        st = self.batch_state
        processed = self.batch_done + len(self.batch_failed)
        if st == "ready":
            self.detect_btn.config(text=f"Run batch analysis ({self.batch_total} pictures)", bg="#d81b60",
                                   state=tk.NORMAL if self._batch_tone_chosen() else tk.DISABLED)
        elif st == "running":
            if self.batch_stop_requested:
                self.detect_btn.config(text="Stopping... (finishing this picture)", bg="#8d6e63", state=tk.DISABLED)
            else:
                self.detect_btn.config(text=f"Stop batch analysis ({processed} of {self.batch_total} done)",
                                       bg="#f4511e", state=tk.NORMAL)
        elif st == "paused":
            self.detect_btn.config(text=f"Continue batch analysis ({processed} of {self.batch_total} done)",
                                   bg="#00897b", state=tk.NORMAL)
        else:
            ok = self._batch_tone_chosen() and self.img is not None and self.current_pxcm is not None
            self.detect_btn.config(text="Run analysis", bg="#d81b60", state=tk.NORMAL if ok else tk.DISABLED)

    @staticmethod
    def _batch_read_image(path):
        try:
            data = np.fromfile(path, dtype=np.uint8)
            return cv2.imdecode(data, cv2.IMREAD_COLOR)
        except Exception:
            return None

    def open_batch_folder(self):
        """Choose a folder; every picture in it will be analysed with the settings of the panel."""
        if not self._batch_leave_ok(): return
        folder = filedialog.askdirectory(title="Select the folder with the pictures to analyse")
        if not folder: return

        names = sorted(f for f in os.listdir(folder)
                       if f.lower().endswith(self.BATCH_IMAGE_EXTENSIONS) and os.path.isfile(os.path.join(folder, f)))
        if not names:
            messagebox.showwarning("Batch analysis", "No pictures (jpg, png, tif, bmp) were found in this folder.")
            return

        width_cm = simpledialog.askfloat(
            "Image Scale Calibration",
            f"{len(names)} pictures found.\n\nEnter the total width of ALL these pictures in centimeters (cm):",
            initialvalue=10.0, minvalue=0.1, maxvalue=1000.0
        )
        if width_cm is None: return

        paths = [os.path.join(folder, f) for f in names]
        stems = [os.path.splitext(f)[0].lower() for f in names]
        dup = sorted({s for s in stems if stems.count(s) > 1})
        if dup:
            if not messagebox.askyesno(
                    "Batch analysis",
                    "Some pictures have the same name and differ only in the file extension "
                    f"(for example: {dup[0]}).\nTheir results would overwrite each other.\n\nContinue anyway?"):
                return

        todo = paths
        have = [p for p in paths
                if os.path.exists(os.path.splitext(p)[0] + ".bark") and os.path.exists(os.path.splitext(p)[0] + ".csv")]
        if have:
            ans = messagebox.askyesnocancel(
                "Existing results",
                f"{len(have)} of {len(paths)} pictures already have a .bark and a .csv file in this folder.\n\n"
                "Yes = analyse them again (the old files are overwritten)\n"
                "No = skip them and analyse only the others\n"
                "Cancel = do not open this folder")
            if ans is None:
                return
            if ans is False:
                todo = [p for p in paths if p not in have]
                if not todo:
                    messagebox.showinfo("Batch analysis", "All pictures in this folder already have results.")
                    return

        self.batch_todo = list(todo)
        self.batch_width_cm = float(width_cm)
        self.batch_total = len(todo)
        self.batch_done = 0
        self._batch_review = []
        self.batch_failed = []
        self.batch_stop_requested = False
        self.batch_state = "ready"

        first = self._batch_read_image(todo[0])
        if first is not None:
            self._load_rectified_image(todo[0], self.batch_width_cm, first)   # show the first picture
        self._batch_update_button()
        self.set_status(f"Batch analysis ready: {len(todo)} pictures, width {self.batch_width_cm:g} cm each.\n"
                        "Choose the fissure tone and the analysis settings, then click\n"
                        "'Run batch analysis'. Results are saved next to each picture\n"
                        "(same name, .bark and .csv).")

    def on_detect_button(self):
        """The big analysis button: Run (single picture) / Run batch / Stop / Continue."""
        st = self.batch_state
        if st == "ready" or st == "paused":
            if not self._batch_tone_chosen():
                return
            self.batch_stop_requested = False
            self.batch_state = "running"
            self.root.config(cursor="watch")
            self.canvas.config(cursor="watch")
            self._batch_update_button()
            try:
                self.detect_btn.grab_set()            # only this button reacts while the batch runs
            except Exception:
                pass
            self._batch_after_id = self.root.after(30, self._batch_step)
        elif st == "running":
            self.batch_stop_requested = True          # the picture being analysed is finished first
            self._batch_update_button()
        else:
            self.run_fissure_detection()

    def _batch_step(self):
        """Start the analysis of ONE picture. The classification runs in a background thread, so the
        window stays responsive and the Stop button works at any time (v50)."""
        self._batch_after_id = None
        if self.batch_state != "running":
            return
        if not self.batch_todo:
            self._batch_finish()
            return
        if self.batch_stop_requested:
            self._batch_pause()
            return

        path = self.batch_todo[0]
        processed = self.batch_done + len(self.batch_failed)
        self.set_status(f"Batch analysis: picture {processed + 1} of {self.batch_total}\n"
                        f"{os.path.basename(path)}\nWorking... Classification in progress...")
        self._batch_update_button()

        # loading is quick and done here; this also shows the picture on the screen
        img = self._batch_read_image(path)
        if img is None:
            self._batch_picture_done(False, "the picture could not be read")
            return
        try:
            self._load_rectified_image(path, self.batch_width_cm, img)
        except Exception as e:
            self._batch_picture_done(False, str(e))
            return

        self._batch_result = None
        self._batch_job = self._new_job()
        self._batch_thread = threading.Thread(target=self._batch_worker, args=(path,), daemon=True)
        self._batch_thread.start()
        self._batch_after_id = self.root.after(100, self._batch_poll)

    def _batch_worker(self, path):
        """Background thread: classify the loaded picture and save the .bark and .csv files."""
        try:
            job = self._batch_job
            job._classify()
            base = os.path.splitext(path)[0]
            job._batch_last_error = ""
            if not job.save_bark_session(base + ".bark"):
                self._batch_result = (False, ".bark file not saved: " + job._batch_last_error)
            elif not job.export_csv_results(base + ".csv"):
                self._batch_result = (False, ".csv file not saved: " + job._batch_last_error)
            else:
                self._batch_result = (True, "")
        except Exception as e:
            self._batch_result = (False, str(e))

    def _batch_poll(self):
        """Wait (without blocking the window) until the background thread has finished the picture."""
        self._batch_after_id = None
        if self.batch_state != "running":
            return
        th = getattr(self, "_batch_thread", None)
        if th is not None and th.is_alive():
            self._batch_after_id = self.root.after(100, self._batch_poll)
            return
        ok, why = self._batch_result if self._batch_result else (False, "the analysis did not finish")
        if ok:
            self._commit_job(self._batch_job)
            if self.analysis_status not in ("ok", "zero_detected"):
                self._batch_review.append(os.path.basename(self.path))
        self._batch_job = None
        self._batch_picture_done(ok, why)

    def _batch_picture_done(self, ok, why):
        path = self.batch_todo.pop(0)
        if ok:
            self.batch_done += 1
        else:
            self.batch_failed.append((os.path.basename(path), why))
        self._batch_update_button()
        self._batch_after_id = self.root.after(30, self._batch_step)

    def _batch_release_grab(self):
        try:
            self.detect_btn.grab_release()
        except Exception:
            pass

    def _batch_pause(self):
        self._batch_release_grab()
        self.batch_state = "paused"
        self.batch_stop_requested = False
        self.root.config(cursor="")
        self.canvas.config(cursor="crosshair")
        self._batch_update_button()
        processed = self.batch_done + len(self.batch_failed)
        self.set_status(f"Batch analysis stopped after {processed} of {self.batch_total} pictures.\n"
                        "Click 'Continue batch analysis' to go on with the next picture.\n"
                        "(Changed settings apply to the pictures that follow.)")

    def _batch_finish(self):
        self._batch_release_grab()
        done, failed, total = self.batch_done, list(self.batch_failed), self.batch_total
        self.batch_state = None
        self.batch_stop_requested = False
        self.root.config(cursor="")
        self.canvas.config(cursor="crosshair")
        self._batch_update_button()
        text = f"Batch analysis finished.\n\nAnalysed and saved (.bark + .csv): {done} of {total}"
        if self._batch_review:
            text += f"\nSaved with quality flags: {len(self._batch_review)}\n" + ", ".join(self._batch_review[:10])
        if failed:
            text += f"\nNot saved: {len(failed)}\n\n" + "\n".join(f"- {n}: {w}" for n, w in failed[:15])
            if len(failed) > 15:
                text += f"\n... and {len(failed) - 15} more"
        self.set_status(f"Batch analysis finished: {done} of {total} pictures saved.")
        messagebox.showinfo("Batch analysis", text)

    def reset_view(self):
        if self.img is None: return
        h, w = self.img.shape[:2]
        cw = max(self.canvas.winfo_width(), 100)
        ch = max(self.canvas.winfo_height(), 100)
        self.scale = min(cw / w, ch / h) * 0.85
        self.pan_x = (cw - w * self.scale) / 2.0
        self.pan_y = (ch - h * self.scale) / 2.0
        self.refresh()

    def clear_active_mode(self):
        self.mode = None
        self.temp_polyline = []
        self.crop_start_pt = None
        self.crop_end_pt = None
        if getattr(self, "zoom_box_active", False):
            self.toggle_zoom_mode()
        self.preview_tick_pt = None
        self.update_rectification_ui_state()
        self.set_status("Active mode canceled.")
        self.refresh()

    def resize(self, event=None):
        if self.img is not None:
            self.refresh()

    def get_event_canvas_pt(self, event):
        return self.canvas.canvasx(event.x), self.canvas.canvasy(event.y)

    def c2i(self, cx, cy):
        h, w = self.img.shape[:2]
        ix = (cx - self.pan_x) / self.scale
        iy = (cy - self.pan_y) / self.scale
        return (float(np.clip(ix, 0, w - 1)), float(np.clip(iy, 0, h - 1)))

    def i2c(self, ix, iy):
        return self.pan_x + ix * self.scale, self.pan_y + iy * self.scale

    # --------------------------------------------------------------------------
    # BLOCK 2.3: CANVAS RENDERING ENGINE
    # --------------------------------------------------------------------------
    def refresh(self):
        if self.img is None: return

        display_img = self.img.copy()

        # Multi-layer Translucency Overlay Blending
        overlay = display_img.copy()
        has_overlay = False

        if self.show_ridge_var.get() and self.ridge_mask is not None and self.ridge_mask.shape[:2] == display_img.shape[:2]:
            overlay[self.ridge_mask == 255] = [0, 255, 0]
            has_overlay = True

        if self.show_side_var.get() and self.side_mask is not None and self.side_mask.shape[:2] == display_img.shape[:2]:
            # MAGENTA COLOR FOR SIDE [255, 0, 255] in BGR
            overlay[self.side_mask == 255] = [255, 0, 255]
            has_overlay = True

        if self.show_mask_var.get() and self.fissure_mask is not None and self.fissure_mask.shape[:2] == display_img.shape[:2]:
            overlay[self.fissure_mask == 255] = [0, 0, 255]
            has_overlay = True

        if has_overlay:
            display_img = cv2.addWeighted(display_img, 0.65, overlay, 0.35, 0)

        # Midline Spines
        if self.show_spine_var.get() and self.fissure_skeleton is not None and self.fissure_skeleton.shape[:2] == display_img.shape[:2]:
            display_img[self.fissure_skeleton == 255] = [255, 0, 0]

        # Ridge Spines overlay (orange)
        if self.show_ridge_spine_var.get() and self.ridge_skeleton is not None and self.ridge_skeleton.shape[:2] == display_img.shape[:2]:
            display_img[self.ridge_skeleton == 255] = [0, 165, 255]  # BGR orange


        h, w = display_img.shape[:2]
        nw, nh = max(1, int(round(w * self.scale))), max(1, int(round(h * self.scale)))

        small = cv2.resize(display_img, (nw, nh), interpolation=cv2.INTER_AREA)
        rgb = cv2.cvtColor(small, cv2.COLOR_BGR2RGB)
        self.tkimg = ImageTk.PhotoImage(Image.fromarray(rgb))

        self.canvas.delete("all")
        self.canvas.create_image(self.pan_x, self.pan_y, anchor=tk.NW, image=self.tkimg)

        cw = max(self.canvas.winfo_width(), 100)
        ch = max(self.canvas.winfo_height(), 100)
        self.canvas.config(scrollregion=(min(0, self.pan_x), min(0, self.pan_y), max(cw, self.pan_x + nw), max(ch, self.pan_y + nh)))
        self.draw()

    def draw(self, preview_pt=None):
        self.canvas.delete("ann")

        self.draw_scale_frame()

        for L in self.lines:
            self.draw_line_data(L, color="#00e5ff", is_active=False)

        if self.current_line:
            self.draw_line_data(self.current_line, color="#ffcc00", is_active=True)

        if self.mode == "DRAW_POLYLINE" and len(self.temp_polyline) > 0:
            pts = [self.i2c(*p) for p in self.temp_polyline]
            for i in range(len(pts)-1):
                self.canvas.create_line(pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1], fill="#ff4081", width=2, tags="ann")
            if preview_pt:
                last_pt = pts[-1]
                cur_pt = self.i2c(*preview_pt)
                self.canvas.create_line(last_pt[0], last_pt[1], cur_pt[0], cur_pt[1], fill="#ff4081", dash=(4,4), tags="ann")


        if self.mode == "CROP_DRAG" and self.crop_start_pt and self.crop_end_pt:
            x1, y1 = self.i2c(*self.crop_start_pt)
            x2, y2 = self.i2c(*self.crop_end_pt)
            self.canvas.create_rectangle(x1, y1, x2, y2, outline="#ff1744", width=3, dash=(5,5), tags="ann")

        # Draw preview tick mark on ruler path if in EDIT_POINTS mode (v36)
        if self.mode == "EDIT_POINTS" and getattr(self, "preview_tick_pt", None) is not None and getattr(self, "preview_tick_normal", None) is not None:
            _tcx, _tcy = self.i2c(*self.preview_tick_pt)
            _tnx, _tny = self.preview_tick_normal
            _tlen = 10
            _tx1, _ty1 = _tcx - _tnx * _tlen, _tcy - _tny * _tlen
            _tx2, _ty2 = _tcx + _tnx * _tlen, _tcy + _tny * _tlen
            self.canvas.create_line(_tx1, _ty1, _tx2, _ty2, fill="#80deea", width=2, dash=(3, 3), tags="ann")
            self.canvas.create_oval(_tcx - 5, _tcy - 5, _tcx + 5, _tcy + 5, outline="#80deea", width=1, dash=(2, 2), tags="ann")

        # Highlight depth-measured spine sub-segments (v36: strictly <=2cm portion of clicked fragment)
        if self.show_spine_var.get() and getattr(self, "fissure_depth_records", None):
            for rec in self.fissure_depth_records:
                sub_seg = rec.get("sub_seg", [])
                if len(sub_seg) < 2:
                    continue
                _rid = rec["id"]
                _is_hov = (_rid == getattr(self, "_hover_depth_id", None))
                _thick = 6 if _is_hov else 4
                _outline_w = _thick + 3
                _col = "#40c4ff"

                _cpts = [self.i2c(_px, _py) for _px, _py in sub_seg]
                _flat = [coord for pt in _cpts for coord in pt]
                # White outline (drawn below blue)
                self.canvas.create_line(*_flat, fill="white",
                                       width=_outline_w, smooth=True,
                                       joinstyle=tk.ROUND, capstyle=tk.ROUND,
                                       tags="ann")
                # Blue spine on top
                self.canvas.create_line(*_flat, fill=_col,
                                       width=_thick, smooth=True,
                                       joinstyle=tk.ROUND, capstyle=tk.ROUND,
                                       tags="ann")
                if _is_hov:
                    _mid = sub_seg[len(sub_seg) // 2]
                    _cx, _cy = self.i2c(*_mid)
                    _dmm = rec["depth_mm"]
                    _tip = f"Depth: {_dmm:.1f} mm (len: {rec['length_cm']:.1f} cm)"
                    _tw = len(_tip) * 7
                    self.canvas.create_rectangle(
                        _cx + 8, _cy - 22, _cx + 8 + _tw, _cy - 4,
                        fill="#263238", outline="#ffd600", width=1, tags="ann")
                    self.canvas.create_text(
                        _cx + 10, _cy - 13, text=_tip, anchor="w",
                        fill="#ffd600", font=("Arial", 9, "bold"), tags="ann")

        # v46: V / X spine segments (checkbox) and hover note
        self._draw_vx_overlay()

    def _draw_vx_overlay(self):
        """v46: V / X spine segments. All of them when the checkbox is ticked; otherwise only the one under the cursor."""
        recs = getattr(self, "vx_records", None)
        if not recs:
            return
        show_all = self.show_vx_var.get()
        hov = getattr(self, "_hover_vx", None)
        order = [i for i in range(len(recs)) if i != hov] + ([hov] if (hov is not None and 0 <= hov < len(recs)) else [])
        for idx in order:
            rec = recs[idx]
            is_hov = (idx == hov)
            if not (show_all or is_hov):
                continue
            col = "#ffea00" if rec["kind"] == "V" else "#18ffff"      # V yellow, X cyan
            thick = 7 if is_hov else 4
            for arm in rec["arms"]:
                if len(arm) < 2:
                    continue
                flat = [c for p in arm for c in self.i2c(p[0], p[1])]
                self.canvas.create_line(*flat, fill="white", width=thick + 3, joinstyle=tk.ROUND,
                                        capstyle=tk.ROUND, tags="ann")
                self.canvas.create_line(*flat, fill=col, width=thick, joinstyle=tk.ROUND,
                                        capstyle=tk.ROUND, tags="ann")
            for (px, py) in rec["points"]:
                cx, cy = self.i2c(px, py)
                r = 7 if is_hov else 5
                self.canvas.create_oval(cx - r, cy - r, cx + r, cy + r, outline="white", fill=col, width=2, tags="ann")
            if show_all and not is_hov:
                cx, cy = self.i2c(*rec["points"][0])
                short = f"{'F' if rec['cls'] == 'fissure' else 'R'}-{rec['kind']}{rec['id']}"
                self.canvas.create_text(cx + 9, cy - 9, text=short, anchor="w", fill=col,
                                        font=("Arial", 8, "bold"), tags="ann")
            if is_hov:
                mx = sum(p[0] for p in rec["points"]) / len(rec["points"])
                my = sum(p[1] for p in rec["points"]) / len(rec["points"])
                cx, cy = self.i2c(mx, my)
                tip = rec["label"]
                tw = len(tip) * 7 + 6
                self.canvas.create_rectangle(cx + 10, cy - 28, cx + 10 + tw, cy - 8,
                                             fill="#263238", outline=col, width=1, tags="ann")
                self.canvas.create_text(cx + 13, cy - 18, text=tip, anchor="w", fill=col,
                                        font=("Arial", 9, "bold"), tags="ann")

    def draw_scale_frame(self):
        if self.img is None or self.current_pxcm is None: return

        h, w = self.img.shape[:2]
        pxcm = self.current_pxcm

        x0, y0 = self.i2c(0, 0)
        x1, y1 = self.i2c(w, h)

        self.canvas.create_rectangle(x0, y0, x1, y1, outline="#00e676", width=2, tags="ann")

        w_cm = w / pxcm
        h_cm = h / pxcm

        curr_cm = 0.0
        while curr_cm <= w_cm:
            cx, cy = self.i2c(curr_cm * pxcm, 0)
            if x0 <= cx <= x1:
                is_cm = (abs(curr_cm % 1.0) < 0.01) or (abs(curr_cm % 1.0 - 1.0) < 0.01)
                tick_h = 10 if is_cm else 5
                tick_color = "#00e676" if is_cm else "#80deea"
                self.canvas.create_line(cx, cy, cx, cy - tick_h, fill=tick_color, width=1, tags="ann")

                if is_cm and self.scale > 0.12:
                    cm_val = int(round(curr_cm))
                    self.canvas.create_text(cx, cy - 18, text=f"{cm_val} cm", fill="#00e676", font=("Arial", 8, "bold"), tags="ann")
            curr_cm += 0.5

        curr_cm = 0.0
        while curr_cm <= h_cm:
            cx, cy = self.i2c(0, curr_cm * pxcm)
            if y0 <= cy <= y1:
                is_cm = (abs(curr_cm % 1.0) < 0.01) or (abs(curr_cm % 1.0 - 1.0) < 0.01)
                tick_w = 10 if is_cm else 5
                tick_color = "#00e676" if is_cm else "#80deea"
                self.canvas.create_line(cx, cy, cx - tick_w, cy, fill=tick_color, width=1, tags="ann")

                if is_cm and self.scale > 0.12:
                    cm_val = int(round(curr_cm))
                    self.canvas.create_text(cx - 20, cy, text=f"{cm_val} cm", fill="#00e676", font=("Arial", 8, "bold"), tags="ann")
            curr_cm += 0.5

    def draw_line_data(self, L, color, is_active=False):
        if L.get("polyline"):
            poly_canvas = [self.i2c(*p) for p in L["polyline"]]
            for i in range(len(poly_canvas)-1):
                self.canvas.create_line(poly_canvas[i][0], poly_canvas[i][1], poly_canvas[i+1][0], poly_canvas[i+1][1], fill=color, width=1, dash=(2,2), tags="ann")

        for j, p in enumerate(L.get("points", [])):
            q = self.i2c(*p)
            pt_color = color
            r = 4
            if is_active:
                if j == self.calib_ref1_idx: pt_color, r = "#76ff03", 7
                elif j == self.calib_ref2_idx: pt_color, r = "#ff3d00", 7

            self.canvas.create_oval(q[0]-r, q[1]-r, q[0]+r, q[1]+r, fill=pt_color, outline="black", tags="ann")
            self.canvas.create_text(q[0]+9, q[1]-9, text=str(j+1), fill=pt_color, font=("Arial", 9, "bold"), tags="ann")

    # --------------------------------------------------------------------------
    # BLOCK 2.4: MOUSE & EVENT HANDLERS
    # --------------------------------------------------------------------------
    def on_zoom(self, event):
        factor = 1.15 if event.delta > 0 else 0.85
        self.on_zoom_step(event, factor)

    def on_zoom_step(self, event, factor):
        if self.img is None: return
        cx, cy = self.get_event_canvas_pt(event)
        old_scale = self.scale
        self.scale = float(np.clip(self.scale * factor, 0.02, 100.0))
        ratio = self.scale / old_scale
        self.pan_x = cx - (cx - self.pan_x) * ratio
        self.pan_y = cy - (cy - self.pan_y) * ratio
        self.refresh()

    def on_pan_start(self, event):
        self.drag_start_pan = self.get_event_canvas_pt(event)

    def on_pan_drag(self, event):
        if self.drag_start_pan:
            cx, cy = self.get_event_canvas_pt(event)
            self.pan_x += cx - self.drag_start_pan[0]
            self.pan_y += cy - self.drag_start_pan[1]
            self.drag_start_pan = (cx, cy)
            self.refresh()

    def on_left_drag(self, event):
        if getattr(self, "zoom_box_active", False) and getattr(self, "zoom_box_start", None) is not None:
            cx, cy = self.get_event_canvas_pt(event)
            self.zoom_box_end = (cx, cy)
            self.canvas.delete("zoom_box")
            x1, y1 = self.zoom_box_start
            x2, y2 = cx, cy
            self.canvas.create_rectangle(x1, y1, x2, y2, outline="#00e5ff", width=2, dash=(4, 4), tags="zoom_box")
            return
        if self.mode == "CROP_DRAG":
            cx, cy = self.get_event_canvas_pt(event)
            self.crop_end_pt = self.c2i(cx, cy)
            self.draw()

    def on_left_release(self, event):
        if getattr(self, "zoom_box_active", False) and getattr(self, "zoom_box_start", None) is not None and getattr(self, "zoom_box_end", None) is not None:
            x1, y1 = self.zoom_box_start
            x2, y2 = self.zoom_box_end
            self.canvas.delete("zoom_box")
            self.zoom_box_start = None
            self.zoom_box_end = None
            bw, bh = abs(x2 - x1), abs(y2 - y1)
            if bw > 15 and bh > 15:
                ix1, iy1 = self.c2i(min(x1, x2), min(y1, y2))
                ix2, iy2 = self.c2i(max(x1, x2), max(y1, y2))
                w_sel = max(1.0, ix2 - ix1)
                h_sel = max(1.0, iy2 - iy1)
                cw = max(self.canvas.winfo_width(), 100)
                ch = max(self.canvas.winfo_height(), 100)
                new_scale = min(cw / w_sel, ch / h_sel) * 0.95
                self.scale = max(0.01, min(new_scale, 50.0))
                ix_mid = (ix1 + ix2) / 2.0
                iy_mid = (iy1 + iy2) / 2.0
                self.pan_x = (cw / 2.0) - (ix_mid * self.scale)
                self.pan_y = (ch / 2.0) - (iy_mid * self.scale)
                self.refresh()
            return
        if self.mode == "CROP_DRAG" and self.crop_start_pt and self.crop_end_pt:
            self.execute_interactive_crop()

    def clear_canvas(self):
        self._reset_measurements()
        self.mode = None
        self.export_csv_btn.config(state=tk.DISABLED)
        self.add_depth_btn.config(state=tk.DISABLED)
        self._reset_stats_text()
        self.set_status("Canvas cleared. All overlays, seeds, and masks removed.")
        self.refresh()

    def on_left_click(self, event):
        if getattr(self, "zoom_box_active", False):
            cx, cy = self.get_event_canvas_pt(event)
            self.zoom_box_start = (cx, cy)
            self.zoom_box_end = (cx, cy)
            return

        if self.img is None or self.mode is None: return
        cx, cy = self.get_event_canvas_pt(event)
        p = self.c2i(cx, cy)

        if self.mode == "CROP_START":
            self.crop_start_pt = p
            self.mode = "CROP_DRAG"

        elif self.mode == "DRAW_POLYLINE":
            self.temp_polyline.append(p)
            self.draw()
        elif self.mode in ("EDIT_POINTS", "ADD_POINT") and self.current_line:
            # v36: Points can ONLY be added directly on the ruler path via projected preview point
            if getattr(self, "preview_tick_pt", None) is not None:
                self.current_line["points"].append(list(self.preview_tick_pt))
                self.sort_points_along_polyline()
                self.update_calstatus()
                self.update_rectification_ui_state()
                self.draw()
        elif self.mode == "DEL_POINT" and self.current_line and self.current_line.get("points"):
            pts = np.array(self.current_line["points"])
            dists = np.hypot(pts[:, 0] - p[0], pts[:, 1] - p[1])
            min_idx = np.argmin(dists)
            if dists[min_idx] * self.scale < 25:
                self.current_line["points"].pop(min_idx)
                self.update_calstatus()
                self.update_rectification_ui_state()
                self.draw()
        elif self.mode == "CALIB_P1":
            idx = self.get_nearest_point_index(p)
            if idx is not None:
                self.calib_ref1_idx = idx
                self.mode = "CALIB_P2"
                self.set_status("CALIBRATION - POINT 2:\nClick on the 2nd reference tick mark.")
                self.draw()
        elif self.mode == "CALIB_P2":
            idx = self.get_nearest_point_index(p)
            if idx is not None:
                if idx == self.calib_ref1_idx:
                    messagebox.showerror("Error", "Cannot select the same point twice!")
                    return
                self.calib_ref2_idx = idx
                self.execute_calibration()
        elif self.mode == "ADD_DEPTH":
            self.handle_add_depth_click(p)

    def on_right_click(self, event):
        if self.mode == "DRAW_POLYLINE":
            if len(self.temp_polyline) < 2:
                messagebox.showwarning("Warning", "At least 2 points are required for a ruler path!")
                return
            pts = self.detect_ticks_along_polyline(self.temp_polyline)
            self.current_line = {"polyline": self.temp_polyline.copy(), "points": pts, "cm_coords": []}
            self.temp_polyline = []
            self.mode = None
            self.update_rectification_ui_state()
            self.set_status(f"Ruler: {len(pts)} tick marks detected.\nVerify/edit points with 'Edit tick marks', then click 'Calibrate scale (2 points)'.")
            self.update_calstatus()
            self.draw()
            return

        # v36: In EDIT_POINTS mode, right-click deletes nearby tick mark point
        if self.mode in ("EDIT_POINTS", "DEL_POINT") and self.current_line and self.current_line.get("points"):
            cx, cy = self.get_event_canvas_pt(event)
            p = self.c2i(cx, cy)
            pts = np.array(self.current_line["points"])
            dists = np.hypot(pts[:, 0] - p[0], pts[:, 1] - p[1])
            min_idx = np.argmin(dists)
            if dists[min_idx] * self.scale < 25:
                self.current_line["points"].pop(min_idx)
                self.update_calstatus()
                self.update_rectification_ui_state()
                self.draw()
                return

        # Right-click on a depth-marked spine -> show cancel context menu (v36)
        if not self.show_spine_var.get() or self.img is None or not getattr(self, "fissure_depth_records", None):
            return
        cx, cy = self.get_event_canvas_pt(event)
        click_img = self.c2i(cx, cy)

        best_rec = None
        best_dist = float('inf')
        for rec in self.fissure_depth_records:
            sub_seg = rec.get("sub_seg", [])
            if len(sub_seg) >= 2:
                _, d, _ = self._project_point_on_polyline(sub_seg, click_img)
                if d < best_dist:
                    best_dist, best_rec = d, rec

        if best_rec is None or (best_dist * self.scale) > 25:
            return

        menu = tk.Menu(self.root, tearoff=0)
        rec_id = best_rec["id"]
        menu.add_command(
            label=f"Cancel depth measurement #{rec_id} ({best_rec['depth_mm']:.1f} mm)",
            command=lambda rid=rec_id: self._cancel_fissure_depth(rid)
        )
        try:
            menu.tk_popup(event.x_root, event.y_root)
        finally:
            menu.grab_release()

    def _cancel_fissure_depth(self, rec_id):
        """Remove the specified depth measurement record (v36)."""
        self.fissure_depth_records = [r for r in getattr(self, "fissure_depth_records", []) if r["id"] != rec_id]
        self.fissure_depths = {r["id"]: r["depth_cm"] for r in self.fissure_depth_records}
        self.recalculate_3d_side_geometry()
        self.compute_ecological_indices()
        self.set_status(f"Depth measurement #{rec_id} removed.\nRemaining depth measurements: {len(self.fissure_depth_records)}")
        self._hover_depth_id = None
        self._hover_vx = None
        self.draw()

    def on_mouse_move(self, event):
        if self.mode == "DRAW_POLYLINE" and len(self.temp_polyline) > 0:
            cx, cy = self.get_event_canvas_pt(event)
            self.draw(preview_pt=self.c2i(cx, cy))

        # v36: In EDIT_POINTS mode, compute orthogonal projection on ruler path for preview
        if self.mode in ("EDIT_POINTS", "ADD_POINT") and self.current_line and self.current_line.get("polyline"):
            cx, cy = self.get_event_canvas_pt(event)
            mouse_img = self.c2i(cx, cy)
            proj, dist, normal = self._project_point_on_polyline(self.current_line["polyline"], mouse_img)
            old_pt = self.preview_tick_pt
            if (dist * self.scale) < 35:
                self.preview_tick_pt = proj
                self.preview_tick_normal = normal
            else:
                self.preview_tick_pt = None
                self.preview_tick_normal = None
            if old_pt != self.preview_tick_pt:
                self.draw()

        # v46: hover over a V / X -> highlight it and show its number and type
        _vx = getattr(self, "vx_records", None)
        if _vx and self.img is not None and self.mode not in ("DRAW_POLYLINE", "CROP_DRAG", "EDIT_POINTS", "ADD_POINT"):
            _vcx, _vcy = self.get_event_canvas_pt(event)
            _vix, _viy = self.c2i(_vcx, _vcy)
            _vbest, _vdist = None, float('inf')
            for _vi, _vr in enumerate(_vx):
                for _vp in _vr["points"]:
                    _vd = np.hypot(_vp[0] - _vix, _vp[1] - _viy)
                    if _vd < _vdist:
                        _vdist, _vbest = _vd, _vi
            _vnew = _vbest if (_vdist * self.scale) < 20 else None
            if _vnew != getattr(self, "_hover_vx", None):
                self._hover_vx = _vnew
                self.draw()

        # Hover detection for depth-measured spine sub-segments (v36)
        if self.show_spine_var.get() and self.img is not None and getattr(self, "fissure_depth_records", None):
            _ecx, _ecy = self.get_event_canvas_pt(event)
            _cx_img, _cy_img = self.c2i(_ecx, _ecy)
            _best_id = None
            _best_dist = float('inf')
            for rec in self.fissure_depth_records:
                if len(rec.get("sub_seg", [])) >= 2:
                    _, d, _ = self._project_point_on_polyline(rec["sub_seg"], (_cx_img, _cy_img))
                    if d < _best_dist:
                        _best_dist, _best_id = d, rec["id"]
            _new_hover = _best_id if ((_best_dist * self.scale) < 20) else None
            if _new_hover != getattr(self, "_hover_depth_id", None):
                self._hover_depth_id = _new_hover
                self.draw()

    # --------------------------------------------------------------------------
    # BLOCK 2.5: RECTIFICATION, CROP & RULER CALIBRATION LOGIC
    # --------------------------------------------------------------------------
    def start_polyline(self):
        self.mode = "DRAW_POLYLINE"
        self.temp_polyline = []
        self.current_line = None
        ruler_target = "TOP" if len(self.lines) == 0 else "BOTTOM"
        self.set_status(f"DRAWING {ruler_target} RULER (Ruler #{len(self.lines) + 1}):\n- Left click: Add points along ruler path.\n- Right click: Finalize path.")
        self.update_rectification_ui_state()

    def detect_ticks_along_polyline(self, polyline):
        sampled_pts = []
        for i in range(len(polyline) - 1):
            p1, p2 = np.array(polyline[i]), np.array(polyline[i+1])
            dist = np.linalg.norm(p2 - p1)
            num_samples = max(2, int(np.ceil(dist)))
            t = np.linspace(0, 1, num_samples, endpoint=(i == len(polyline)-2))
            pts = p1 + t[:, None] * (p2 - p1)
            sampled_pts.extend(pts.tolist())

        sampled_pts = np.array(sampled_pts, dtype=np.float32)
        gray = cv2.cvtColor(self.img, cv2.COLOR_BGR2GRAY)
        profile = cv2.remap(gray, sampled_pts[:, 0].reshape(-1, 1), sampled_pts[:, 1].reshape(-1, 1), cv2.INTER_LINEAR).flatten().astype(np.float32)

        inv_profile = 255.0 - profile
        kernel = np.array([0.25, 0.5, 0.25], dtype=np.float32)
        smoothed = np.convolve(inv_profile, kernel, mode='same')

        p_min, p_max = float(np.min(smoothed)), float(np.max(smoothed))
        p_range = max(1.0, p_max - p_min)
        sens_val = float(self.sens_slider.get())
        threshold = p_min + (p_range * ((100.0 - sens_val) / 100.0) * 0.85)
        min_dist_px = max(2, int(len(sampled_pts) / 450))

        peaks = []
        for i in range(1, len(smoothed) - 1):
            if smoothed[i] > smoothed[i-1] and smoothed[i] >= smoothed[i+1] and smoothed[i] > threshold:
                if not peaks or (i - peaks[-1]) >= min_dist_px:
                    peaks.append(i)
                elif smoothed[i] > smoothed[peaks[-1]]:
                    peaks[-1] = i
        return [sampled_pts[idx].tolist() for idx in peaks]

    def mode_add_point(self):
        self.mode = "ADD_POINT"
        self.set_status("ADD POINT:\nClick along the ruler path to insert a missing tick mark.")

    def mode_del_point(self):
        self.mode = "DEL_POINT"
        self.set_status("DELETE POINT:\nClick near a tick mark point to remove it.")

    def sort_points_along_polyline(self):
        if not self.current_line or not self.current_line.get("polyline"): return
        poly = np.array(self.current_line["polyline"])
        def project_param(pt):
            pt = np.array(pt)
            best_t, min_d, cum_len = 0, float('inf'), 0
            for i in range(len(poly)-1):
                seg = poly[i+1] - poly[i]
                L = np.linalg.norm(seg)
                if L == 0: continue
                u = max(0, min(1, np.dot(pt - poly[i], seg) / (L*L)))
                proj = poly[i] + u * seg
                d = np.linalg.norm(pt - proj)
                if d < min_d: min_d, best_t = d, cum_len + u * L
                cum_len += L
            return best_t
        self.current_line["points"].sort(key=project_param)

    def start_calibration(self):
        if not self.current_line or len(self.current_line.get("points", [])) < 2:
            messagebox.showwarning("Error", "At least 2 detected points are required for calibration!")
            return
        self.mode = "CALIB_P1"
        self.calib_ref1_idx = None
        self.calib_ref2_idx = None
        self.set_status("CALIBRATION - POINT 1:\nClick on the 1st reference tick mark.")

    def get_nearest_point_index(self, click_pt):
        if not self.current_line or not self.current_line.get("points"): return None
        pts = np.array(self.current_line["points"])
        dists = np.hypot(pts[:, 0] - click_pt[0], pts[:, 1] - click_pt[1])
        min_idx = int(np.argmin(dists))
        return min_idx if dists[min_idx] * self.scale < 30 else None

    def execute_calibration(self):
        idx1, idx2 = self.calib_ref1_idx, self.calib_ref2_idx
        num_intervals = abs(idx2 - idx1)

        dist_cm = simpledialog.askfloat("Scale Calibration", f"Enter physical distance between selected points (cm):\n({num_intervals} interval(s) selected)", initialvalue=float(num_intervals), minvalue=0.1)
        if dist_cm is None:
            self.mode = None
            self.draw()
            return

        step_cm = dist_cm / num_intervals
        pts = np.array(self.current_line["points"], np.float32)
        cm_coords = np.arange(len(pts), dtype=np.float32) * step_cm
        self.current_line["cm_coords"] = cm_coords.tolist()

        self.lines.append(self.current_line)
        self.current_line = None
        self.mode = None
        self.preview_tick_pt = None

        self.update_calstatus()
        self.update_rectification_ui_state()

        if len(self.lines) >= 2:
            self.set_status("Both rulers calibrated!\n\nClick '2. Execute rectification'.")
        else:
            self.set_status("Top ruler calibrated!\n\nClick '1. Draw ruler path (BOTTOM)' to draw the opposite ruler.")
        self.draw()

    def clear_current(self):
        self.current_line = None
        self.mode = None
        self.temp_polyline = []
        self.preview_tick_pt = None
        self.update_calstatus()
        self.update_rectification_ui_state()
        self.set_status("Active ruler cleared.")
        self.draw()

    def update_calstatus(self):
        if self.current_pxcm:
            s = f"Scale: {self.current_pxcm:.2f} px/cm (Calibrated)"
        else:
            s = f"Calibration: {len(self.lines)} / 2 Rulers Set"
        self.calstatus.config(text=s)

        if self.current_line and self.current_line.get("points"):
            pts_str = ", ".join([f"P{i+1}:({int(p[0])},{int(p[1])})" for i, p in enumerate(self.current_line["points"][:6])])
            if len(self.current_line["points"]) > 6:
                pts_str += f" ... (+{len(self.current_line['points'])-6} more)"
            self.pt_list_label.config(text=f"Active Points ({len(self.current_line['points'])}):\n{pts_str}")
        else:
            self.pt_list_label.config(text="Active Points: None")

    def rectify(self):
        if len(self.lines) < 2: return

        lineA, lineB = self.lines[0], self.lines[1]
        ptsA, cmA = np.array(lineA["points"], np.float32), np.array(lineA["cm_coords"], np.float32)
        ptsB, cmB = np.array(lineB["points"], np.float32), np.array(lineB["cm_coords"], np.float32)

        if len(ptsA) < 2 or len(ptsB) < 2:
            messagebox.showerror("Error", "Both rulers need at least 2 calibrated points.")
            return

        max_cm = min(cmA[-1], cmB[-1])
        min_cm = max(cmA[0], cmB[0])
        total_cm_w = max_cm - min_cm
        if total_cm_w <= 0:
            messagebox.showerror("Error", "Invalid overlapping ruler range.")
            return

        dist_pxA = np.sum(np.hypot(np.diff(ptsA[:,0]), np.diff(ptsA[:,1])))
        dist_pxB = np.sum(np.hypot(np.diff(ptsB[:,0]), np.diff(ptsB[:,1])))
        px_per_cm_A = dist_pxA / (cmA[-1] - cmA[0])
        px_per_cm_B = dist_pxB / (cmB[-1] - cmB[0])
        target_pxcm = float((px_per_cm_A + px_per_cm_B) / 2.0)

        out_w = int(round(total_cm_w * target_pxcm))
        mean_h_px = np.mean([np.linalg.norm(ptsB[0] - ptsA[0]), np.linalg.norm(ptsB[-1] - ptsA[-1])])
        out_h = int(round(mean_h_px))

        target_cm_x = np.linspace(min_cm, max_cm, out_w)

        map_x_A = np.interp(target_cm_x, cmA, ptsA[:, 0])
        map_y_A = np.interp(target_cm_x, cmA, ptsA[:, 1])

        map_x_B = np.interp(target_cm_x, cmB, ptsB[:, 0])
        map_y_B = np.interp(target_cm_x, cmB, ptsB[:, 1])

        v_steps = np.linspace(0, 1, out_h)
        map_x = np.zeros((out_h, out_w), dtype=np.float32)
        map_y = np.zeros((out_h, out_w), dtype=np.float32)

        for i in range(out_h):
            v = v_steps[i]
            map_x[i, :] = (1.0 - v) * map_x_A + v * map_x_B
            map_y[i, :] = (1.0 - v) * map_y_A + v * map_y_B

        rectified_img = cv2.remap(self.img, map_x, map_y, cv2.INTER_CUBIC)

        self.raw_img = rectified_img.copy()
        self.img = rectified_img.copy()
        self.current_pxcm = target_pxcm
        self.lines = []
        self.current_line = None

        self.rect_btn.config(state=tk.DISABLED)
        if self.fissure_tone_var.get() in ("Dark", "Reddish-brown", "Mixed (Dark & Reddish-brown)", "Light"):
            self.detect_btn.config(state=tk.NORMAL)
        else:
            self.detect_btn.config(state=tk.DISABLED)

        self.reset_view()
        self.update_calstatus()
        self.set_status(f"Rectification successful!\nRectified size: {out_w}×{out_h} px.\nScale: {self.current_pxcm:.2f} px/cm.")
        self.refresh()

    def enable_interactive_crop(self):
        if self.img is None: return
        self.mode = "CROP_START"
        self.crop_start_pt = None
        self.crop_end_pt = None
        self.set_status("INTERACTIVE CROP:\nClick and drag on the image to draw a crop rectangle.")

    def execute_interactive_crop(self):
        if not self.crop_start_pt or not self.crop_end_pt: return

        x1, y1 = int(self.crop_start_pt[0]), int(self.crop_start_pt[1])
        x2, y2 = int(self.crop_end_pt[0]), int(self.crop_end_pt[1])

        x_min, x_max = max(0, min(x1, x2)), min(self.img.shape[1], max(x1, x2))
        y_min, y_max = max(0, min(y1, y2)), min(self.img.shape[0], max(y1, y2))

        if x_max - x_min < 10 or y_max - y_min < 10:
            self.mode = None
            self.refresh()
            return

        self.undo_img = self.img.copy()
        self.undo_raw_img = self.raw_img.copy()
        self.undo_crop_btn.config(state=tk.NORMAL)

        self.img = self.img[y_min:y_max, x_min:x_max]
        self.raw_img = self.raw_img[y_min:y_max, x_min:x_max]

        self.clear_canvas()
        self.reset_view()
        self.set_status(f"Image cropped interactively.\nNew dimensions: {self.img.shape[1]}×{self.img.shape[0]} px.")

    def crop_margins(self):
        if self.img is None: return
        if self.current_pxcm is None:
            messagebox.showerror("Error", "Calibrate scale first to crop using physical measurements (mm)!")
            return

        try:
            top_val_mm = float(self.top_crop_entry.get())
            bot_val_mm = float(self.bot_crop_entry.get())
        except ValueError:
            messagebox.showerror("Error", "Invalid margin entry. Please enter valid numbers (in mm).")
            return

        top_val_cm = top_val_mm / 10.0
        bot_val_cm = bot_val_mm / 10.0

        top_px = int(round(top_val_cm * self.current_pxcm))
        bot_px = int(round(bot_val_cm * self.current_pxcm))

        h, w = self.img.shape[:2]
        if top_px + bot_px >= h - 10:
            messagebox.showerror("Error", "Margins exceed available image height!")
            return

        self.undo_img = self.img.copy()
        self.undo_raw_img = self.raw_img.copy()
        self.undo_crop_btn.config(state=tk.NORMAL)

        self.img = self.img[top_px : h - bot_px, :]
        self.raw_img = self.raw_img[top_px : h - bot_px, :]

        self.clear_canvas()
        self.reset_view()
        self.set_status(f"Crop margins applied.\nNew dimensions: {w}×{self.img.shape[0]} px.")

    def undo_crop(self):
        if self.undo_img is not None:
            self.img = self.undo_img.copy()
            self.raw_img = self.undo_raw_img.copy()
            self.undo_img = None
            self.undo_raw_img = None
            self.undo_crop_btn.config(state=tk.DISABLED)

            self.clear_canvas()
            self.reset_view()
            self.set_status(f"Crop undone.\nRestored dimensions: {self.img.shape[1]}×{self.img.shape[0]} px.")

# ==============================================================================
# SECTION 3: ADVANCED MORPHOMETRICS & QUANTITATIVE ENGINE
# ==============================================================================

    def enable_add_depth_mode(self):
        if not self.fissure_metrics:
            messagebox.showwarning("Fissure depth", "A detected fissure spine is needed for a depth measurement.")
            return
        self.mode = "ADD_DEPTH"
        self.set_status("ADD FISSURE DEPTH\nClick on a blue fissure spine to enter its measured depth in mm.")

    def handle_add_depth_click(self, click_pt):
        """Add one field reading. Its support is clipped to the selected branch."""
        if not self.fissure_metrics:
            return

        best_dist, best = float("inf"), None
        for fid, segs in self.fissure_spine_pts.items():
            for idx, seg in enumerate(segs):
                if len(seg) >= 2:
                    _, dist, _ = self._project_point_on_polyline(seg, click_pt)
                    if dist < best_dist:
                        best_dist, best = dist, (fid, idx)
        if best is None or best_dist * self.scale > 35:
            return

        depth_mm = simpledialog.askfloat(
            "Fissure depth", "Measured depth at this point (mm)", minvalue=0.1, maxvalue=500.0)
        if depth_mm is None:
            return
        if not np.isfinite(depth_mm):
            messagebox.showwarning("Fissure depth", "Please enter a finite depth in mm.")
            return

        fid, idx = best
        rec = {"fid": fid, "seg_idx": idx, "depth_cm": float(depth_mm) / 10.0,
               "click_pt": tuple(map(float, click_pt))}
        self.fissure_depth_records.append(rec)
        self.recalculate_3d_side_geometry()
        self.compute_ecological_indices()
        if "local_width_cm" not in rec:
            messagebox.showwarning("Fissure depth", "No usable width at that position. Choose a point inside the fissure.")
            return
        self.set_status(
            f"Fissure #{fid}, measurement #{rec['id']}  |  Depth {depth_mm:.2f} mm, "
            f"local width {10 * rec['local_width_cm']:.2f} mm\n"
            f"Depth measurements {len(self.fissure_depth_records)}  |  "
            f"Unique length covered {self.measured_length_cm:.2f} cm")
        self.draw()

    @staticmethod
    def _depth_window(seg, click, pxcm):
        """Project onto a polyline. Return physical arc coordinates and a local normal."""
        pts = np.asarray(seg, dtype=float)
        point = np.asarray(click, dtype=float)
        if point.shape != (2,) or not np.isfinite(point).all():
            raise ValueError("Missing or invalid click location")
        delta = np.diff(pts, axis=0)
        lengths = np.hypot(delta[:, 0], delta[:, 1])
        valid = lengths > 1e-10
        if not np.any(valid):
            raise ValueError("Spine has no length")
        start = pts[:-1][valid]
        lengths = lengths[valid]
        unit = delta[valid] / lengths[:, None]
        along = np.clip(np.sum((point - start) * unit, axis=1), 0.0, lengths)
        projected = start + along[:, None] * unit
        k = int(np.argmin(np.sum((projected - point)**2, axis=1)))
        normal = np.array([-unit[k, 1], unit[k, 0]])

        s = np.r_[0.0, np.cumsum(lengths)] / pxcm
        centre = s[k] + along[k] / pxcm
        a, b = max(0.0, centre - 1.0), min(float(s[-1]), centre + 1.0)
        # Keep the actual measurement location as a vertex for hover and removal.
        window = np.unique(np.r_[a, s[(s > a) & (s < b)], np.clip(centre, a, b), b])
        coords = np.vstack((start, pts[-1]))
        sub = np.column_stack([np.interp(window, s, c) for c in coords.T])
        return projected[k], normal, a, b, sub

    def _depth_side_width_cm(self, point, direction):
        """Projected run of side pixels between this fissure and a ridge, or None."""
        h, w = self.side_mask.shape
        # Trace in half-pixel steps, stopping at the first other class or frame.
        t = np.arange(0.0, np.hypot(w, h) + 1.0, 0.5)
        x = np.floor(point[0] + t * direction[0] + 0.5).astype(int)
        y = np.floor(point[1] + t * direction[1] + 0.5).astype(int)
        inside = (x >= 0) & (x < w) & (y >= 0) & (y < h)
        x, y = x[inside], y[inside]
        outside = np.flatnonzero(self.fissure_mask[y, x] == 0)
        if not outside.size or outside[0] == 0:
            return None
        i = outside[0]
        end = np.flatnonzero(self.side_mask[y[i:], x[i:]] == 0)
        if not end.size or end[0] == 0:
            return None
        j = i + end[0]
        if self.ridge_mask[y[j], x[j]] == 0:
            return None
        return float((t[j] - t[i]) / self.current_pxcm)

    def _locate_depth(self, rec, side_fallback):
        """Rebuild the measurement from the current masks, including v50 records."""
        fid, idx = int(rec["fid"]), int(rec["seg_idx"])
        if idx < 0:
            raise ValueError("Invalid spine index")
        seg = self.fissure_spine_pts[fid][idx]
        depth = float(rec["depth_cm"]) if "depth_cm" in rec else float(rec["depth_mm"]) / 10.0
        if not np.isfinite(depth) or depth <= 0:
            raise ValueError("Invalid measured depth")
        point, normal, a, b, sub = self._depth_window(seg, rec["click_pt"], self.current_pxcm)
        if rec.get("sub_seg") is not None:
            # A v50 rerun could have kept readings attached to newly numbered spines.
            old = np.asarray(rec["sub_seg"], dtype=float)
            if (old.ndim != 2 or old.shape[1] != 2 or len(old) < 2 or not np.isfinite(old).all()
                    or np.max(np.linalg.norm(old[[0, -1]] - sub[[0, -1]], axis=1)) > 1.0):
                raise ValueError("Saved interval does not match the spine")
        if self.width_map is None:
            raise ValueError("Missing fissure width map")
        width = float(self._spine_widths_cm(*point))
        if not np.isfinite(width) or width <= 0:
            raise ValueError("No positive local width at projection")
        side_widths = []
        if side_fallback is not None:
            for direction in (normal, -normal):
                side = self._depth_side_width_cm(point, direction)
                if side is None:
                    side = side_fallback
                    self.side_width_fallback_count += 1
                side_widths.append(side)
        rec.update(fid=fid, seg_idx=idx, depth_cm=depth, depth_mm=10.0 * depth,
                   projected_pt=point.tolist(), sub_seg=sub.tolist(),
                   s_start_cm=a, s_end_cm=b, length_cm=b - a,
                   local_width_cm=width, depth_width_ratio=depth / width,
                   side_widths_cm=side_widths)

    @staticmethod
    def _depth_intervals(records):
        """Yield each covered interval once per branch, averaging active observations."""
        events = {}
        for rec in records:
            branch = events.setdefault((rec["fid"], rec["seg_idx"]), [])
            branch.append((rec["s_start_cm"], 1, rec["id"], rec))
            branch.append((rec["s_end_cm"], -1, rec["id"], rec))
        for branch in events.values():
            active = {}
            previous = 0.0
            for s, event, rec_id, rec in sorted(branch):
                if active and s > previous:
                    # Each row carries depth, aperture, and optionally two side runs.
                    values = np.mean(list(active.values()), axis=0)
                    yield s - previous, values[0], values[1], values[2:]
                if event == 1:
                    active[rec_id] = [rec["depth_cm"], rec["local_width_cm"], *rec["side_widths_cm"]]
                else:
                    active.pop(rec_id, None)
                previous = s

    def recalculate_3d_side_geometry(self):
        """Summarize depth-supported geometry, leaving unmeasured surface planar.

        Volume uses a triangular void over the fissure aperture. Surface expansion
        applies only to the independently mapped flanking sides. Both are models.
        """
        self.estimated_3d_side_area_cm2 = None
        self.depth_to_width_ratio = self.depth_width_iqr = None
        self.fissure_volume_cm3 = self.fissure_volume_density = None
        self.side_width_fallback_count = 0
        self.measured_length_cm = 0.0
        self.measured_length_pct = 0.0 if self.fissure_metrics else None
        self.fissure_depths = {}
        records = getattr(self, "fissure_depth_records", [])
        if not records:
            return

        def record_id(rec):
            try:
                return max(0, int(rec.get("id", 0)))
            except (TypeError, ValueError, OverflowError, AttributeError):
                return 0

        self._next_depth_id = max(getattr(self, "_next_depth_id", 1), max(map(record_id, records)) + 1)
        if not hasattr(self, "excluded_depth_records"):
            self.excluded_depth_records = []
        pxcm = self.current_pxcm
        total_length = 0.0
        if pxcm and pxcm > 0:
            for segs in self.fissure_spine_pts.values():
                for seg in segs:
                    if len(seg) >= 2:
                        dxy = np.diff(np.asarray(seg, dtype=float), axis=0)
                        total_length += float(np.hypot(dxy[:, 0], dxy[:, 1]).sum() / pxcm)
        side_px = np.count_nonzero(self.side_mask) if self.side_mask is not None else 0
        side_area = side_px / pxcm**2 if side_px and total_length > 0 else None
        fallback = side_area / (2 * total_length) if side_area is not None else None
        accepted = []
        for rec in records:
            try:
                if not isinstance(rec, dict) or total_length <= 0:
                    raise ValueError("No matching calibrated spine")
                self._locate_depth(rec, fallback)
            except (IndexError, KeyError, TypeError, ValueError, OverflowError) as err:
                self.excluded_depth_records.append({"raw": rec, "reason": str(err)})
                continue
            rid = record_id(rec)
            if not rid or rid in self.fissure_depths:
                rid = self._next_depth_id
                self._next_depth_id += 1
            rec["id"] = rid
            self.fissure_depths[rid] = rec["depth_cm"]
            accepted.append(rec)

        self.fissure_depth_records = accepted
        if not accepted:
            return
        ratios = [rec["depth_width_ratio"] for rec in accepted]
        self.depth_to_width_ratio = float(np.median(ratios))
        if len(ratios) > 1:
            q25, q75 = np.percentile(ratios, [25, 75])
            self.depth_width_iqr = float(q75 - q25)

        volume = excess = covered = 0.0
        for length, depth, width, sides in self._depth_intervals(accepted):
            covered += length
            volume += 0.5 * width * depth * length
            excess += length * np.sum(np.hypot(sides, depth) - sides)
        self.measured_length_cm = min(covered, total_length)
        self.measured_length_pct = min(100.0, 100.0 * covered / total_length)
        image_area = self.img.shape[0] * self.img.shape[1] / pxcm**2
        self.fissure_volume_cm3 = float(volume)
        self.fissure_volume_density = float(volume / image_area)
        if side_area is not None:
            self.estimated_3d_side_area_cm2 = float(side_area + excess)


    # v51. The image's y axis must follow the stem. The class thresholds are
    # provisional shape rules and should be checked against labelled quadrats.
    SPINE_SAMPLE_STEP_CM = 0.025
    SPINE_DIRECTION_WINDOW_CM = 0.10
    PATTERN_R2_MIN = 0.55
    PATTERN_R4_MIN = 0.45
    PATTERN_VERTICAL_TOL_DEG = 30.0
    PATTERN_GRID_TOL_DEG = 22.5

    def _spine_widths_cm(self, x, y):
        """Bilinear samples of twice the final fissure boundary distance in cm."""
        widths = self.width_map
        if widths is None:
            return np.full(np.broadcast(x, y).shape, np.nan)
        h, w = widths.shape
        x = np.clip(np.asarray(x, dtype=float), 0, w - 1)
        y = np.clip(np.asarray(y, dtype=float), 0, h - 1)
        x0, y0 = x.astype(np.intp), y.astype(np.intp)
        x1, y1 = np.minimum(x0 + 1, w - 1), np.minimum(y0 + 1, h - 1)
        fx, fy = x - x0, y - y0
        top = (1 - fx) * widths[y0, x0] + fx * widths[y0, x1]
        bottom = (1 - fx) * widths[y1, x0] + fx * widths[y1, x1]
        return (1 - fy) * top + fy * bottom

    def _spine_samples(self, segment):
        """Return rows of (represented cm, width cm, local angle radians)."""
        if len(segment) < 2:
            return np.empty((0, 3))
        pts = np.asarray(segment, dtype=float)
        steps = np.hypot(*np.diff(pts, axis=0).T)
        pts = pts[np.r_[True, steps > 0]]
        if len(pts) < 2:
            return np.empty((0, 3))
        arc = np.r_[0.0, np.cumsum(steps[steps > 0])] / self.current_pxcm
        # Equal bins and midpoint sampling avoid a preference for either end
        # of a line or for bends with many Douglas-Peucker vertices.
        n = max(1, int(np.ceil(arc[-1] / self.SPINE_SAMPLE_STEP_CM)))
        step = arc[-1] / n
        mid = (np.arange(n) + 0.5) * step
        half = self.SPINE_DIRECTION_WINDOW_CM / 2.0
        x, y = pts.T
        widths = self._spine_widths_cm(np.interp(mid, arc, x), np.interp(mid, arc, y))
        # np.interp clips the chord to this branch's endpoints.
        dx = np.interp(mid + half, arc, x) - np.interp(mid - half, arc, x)
        dy = np.interp(mid + half, arc, y) - np.interp(mid - half, arc, y)
        angles = np.arctan2(dy, dx)
        angles[np.hypot(dx, dy) < 1e-10] = np.nan
        return np.column_stack((np.full(n, step), widths, angles))

    @staticmethod
    def _width_summary(samples, percentiles=False):
        """Length-weighted width moments and optional interpolated quantiles."""
        out = dict(mean_width_cm=None, width_sd_cm=None, max_width_cm=None)
        if percentiles:
            out.update(median_width_cm=None, width_iqr_cm=None, width_p90_cm=None)
        weight, width = samples[:, :2].T
        valid = np.isfinite(width) & (width > 0)
        if not np.any(valid):
            return out
        width, weight = width[valid], weight[valid]
        mean = float(np.average(width, weights=weight))
        variance = np.average((width - mean) ** 2, weights=weight)
        out.update(mean_width_cm=mean, width_sd_cm=float(np.sqrt(variance)),
                   max_width_cm=float(np.max(width)))
        if percentiles:
            order = np.argsort(width)
            weight = weight[order]
            centers = (np.cumsum(weight) - 0.5 * weight) / weight.sum()
            q25, q50, q75, q90 = np.interp([0.25, 0.5, 0.75, 0.9], centers, width[order])
            out.update(median_width_cm=float(q50), width_iqr_cm=float(q75 - q25),
                       width_p90_cm=float(q90))
        return out

    def _orientation_summary(self, samples):
        """Describe unoriented local axes. Only the pattern label is categorical."""
        out = dict(axial_mean_deg=None, axial_sd_deg=None, r2=None, r4=None,
                   vertical_ratio_pct=None, fissure_pattern=None)
        valid = np.isfinite(samples[:, 2])
        if not np.any(valid):
            return out
        weight, _, theta = samples[valid].T
        z2 = np.average(np.exp(2j * theta), weights=weight)
        z4 = np.average(np.exp(4j * theta), weights=weight)
        r2, r4 = min(1.0, float(abs(z2))), min(1.0, float(abs(z4)))
        # At zero resultant length there is no preferred axis or finite SD.
        if r2 > 1e-12:
            axis = float(np.degrees(np.angle(z2)) / 2) % 180.0
            out["axial_mean_deg"] = 0.0 if axis >= 180.0 else axis
            # A perfectly straight spine can sum to just under 1 in floating point.
            out["axial_sd_deg"] = (0.0 if 1.0 - r2 < 1e-14 else
                                   float(np.degrees(np.sqrt(-2.0 * np.log(r2))) / 2))
        else:
            r2 = 0.0
        if r4 < 1e-12:
            r4 = 0.0
        # R4 alone is high for a single straight line. Require low R2 and a
        # grid close to the stem and cross-stem axes for a tessellated pattern.
        grid_tilt = abs(float(np.degrees(np.angle(z4)))) / 4
        if r2 >= self.PATTERN_R2_MIN and abs(out["axial_mean_deg"] - 90) <= self.PATTERN_VERTICAL_TOL_DEG:
            pattern = "Longitudinal"
        elif r2 < self.PATTERN_R2_MIN and r4 >= self.PATTERN_R4_MIN and grid_tilt <= self.PATTERN_GRID_TOL_DEG:
            pattern = "Tessellated"
        else:
            pattern = "Irregular"
        vertical = np.abs(np.degrees(theta) % 180.0 - 90.0) <= 45.0 + 1e-10
        out.update(r2=r2, r4=r4, fissure_pattern=pattern,
                   vertical_ratio_pct=float(100.0 * np.average(vertical, weights=weight)))
        return out

    @staticmethod
    def _internal_edge_px(mask):
        """Length of the internal 0.5 contour, including holes, excluding the frame.

        Each neighbour transition starts with one pixel of length. Marching
        squares replaces a corner by a diagonal between cell-edge midpoints.
        Alternating 2x2 cells have two such corners. At the frame, the final
        half-pixel of each arriving contour extends straight to the boundary.
        """
        f = mask > 0
        across = f[:, :-1] != f[:, 1:]
        down = f[:-1, :] != f[1:, :]
        steps = np.count_nonzero(across) + np.count_nonzero(down)
        corners = np.count_nonzero(across[:-1] != across[1:])
        corners += 2 * np.count_nonzero(across[:-1] & across[1:] & down[:, :-1])
        return float(steps - (1.0 - np.sqrt(0.5)) * corners)

    @staticmethod
    def _enclosed_ridge_count(mask):
        """Count 8-connected ridge components with no pixel on the frame."""
        n, labels = cv2.connectedComponents((mask > 0).astype(np.uint8), connectivity=8)
        edge_ids = np.unique(np.r_[labels[0], labels[-1], labels[:, 0], labels[:, -1]])
        return int(n - 1 - np.count_nonzero(edge_ids))

    def _measure_fissure_network(self):
        """Call once per final segmentation, after computing the width map."""
        samples = []
        for m in self.fissure_metrics:
            lines = self.fissure_spine_pts.get(m["id"], [])
            if not lines:
                continue
            patch = np.concatenate([self._spine_samples(line) for line in lines])
            m["length_cm"] = float(patch[:, 0].sum())
            m.update(self._width_summary(patch))
            samples.append(patch)
        pooled = np.concatenate(samples) if samples else np.empty((0, 3))
        area = self.fissure_mask.size / self.current_pxcm ** 2
        edge = self._internal_edge_px(self.fissure_mask) / self.current_pxcm
        enclosed = self._enclosed_ridge_count(self.ridge_mask) if self.ridge_mask is not None else None
        out = dict(total_length_cm=float(pooled[:, 0].sum()),
                   fissure_edge_length_cm=edge, fissure_edge_density_cm_per_cm2=edge / area,
                   enclosed_ridge_count=enclosed,
                   enclosed_ridge_density_per_m2=enclosed * 10000.0 / area if enclosed is not None else None)
        out.update(self._width_summary(pooled, percentiles=True))
        out.update(self._orientation_summary(pooled))
        return out


    def _smooth_and_deisland_mask(self, mask, min_area, smooth_radius, bounding_mask=None):
        """
        Removes islands smaller than min_area, fills holes smaller than min_area,
        and smooths the boundaries using Gaussian Blur.
        """
        if np.count_nonzero(mask) == 0:
            return mask

        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
        clean_mask = np.zeros_like(mask)
        _keep = stats[:, cv2.CC_STAT_AREA] >= min_area          # v43: lookup table instead of one pass per component
        _keep[0] = False
        clean_mask[_keep[labels]] = 255

        inv_mask = cv2.bitwise_not(clean_mask)
        if bounding_mask is not None:
            inv_mask = cv2.bitwise_and(inv_mask, bounding_mask)

        num_labels_inv, labels_inv, stats_inv, _ = cv2.connectedComponentsWithStats(inv_mask, connectivity=8)
        _fill = stats_inv[:, cv2.CC_STAT_AREA] < min_area
        _fill[0] = False
        clean_mask[_fill[labels_inv]] = 255

        if smooth_radius > 0:
            k = int(smooth_radius)
            if k % 2 == 0: k += 1
            blurred = cv2.GaussianBlur(clean_mask, (k, k), 0)
            _, clean_mask = cv2.threshold(blurred, 127, 255, cv2.THRESH_BINARY)

        return clean_mask

    @staticmethod
    def _bfs_path_in_mask(start_px, end_px, mask):
        """
        Find the shortest path (in pixel steps) between start_px and end_px
        that stays entirely within mask (mask > 0).
        Returns a list of (x, y) integer tuples forming the path, or [] if unreachable.
        Uses BFS with 8-connectivity.
        """
        h, w = mask.shape[:2]
        sx, sy = int(round(start_px[0])), int(round(start_px[1]))
        ex, ey = int(round(end_px[0])), int(round(end_px[1]))

        sx = max(0, min(w - 1, sx))
        sy = max(0, min(h - 1, sy))
        ex = max(0, min(w - 1, ex))
        ey = max(0, min(h - 1, ey))

        if mask[sy, sx] == 0 or mask[ey, ex] == 0:
            return []
        if sx == ex and sy == ey:
            return [(sx, sy)]

        from collections import deque
        visited = np.zeros((h, w), dtype=bool)
        parent = {}
        queue = deque()
        queue.append((sx, sy))
        visited[sy, sx] = True

        dirs = [(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]

        found = False
        while queue:
            cx, cy = queue.popleft()
            if cx == ex and cy == ey:
                found = True
                break
            for dx, dy in dirs:
                nx, ny = cx + dx, cy + dy
                if 0 <= nx < w and 0 <= ny < h and not visited[ny, nx] and mask[ny, nx] > 0:
                    visited[ny, nx] = True
                    parent[(nx, ny)] = (cx, cy)
                    queue.append((nx, ny))

        if not found:
            return []

        path = []
        cur = (ex, ey)
        while cur != (sx, sy):
            path.append(cur)
            cur = parent[cur]
        path.append((sx, sy))
        path.reverse()
        return path

    @staticmethod
    def _is_line_in_mask(p1, p2, mask):
        """
        Returns True if the straight line segment between p1 and p2 (both [x, y])
        lies entirely within mask (where mask > 0).
        """
        dist = np.hypot(p2[0] - p1[0], p2[1] - p1[1])
        n_samples = max(2, int(np.ceil(dist)) + 1)
        xs = np.linspace(p1[0], p2[0], n_samples).round().astype(int)
        ys = np.linspace(p1[1], p2[1], n_samples).round().astype(int)
        h, w = mask.shape[:2]
        if np.any(xs < 0) or np.any(xs >= w) or np.any(ys < 0) or np.any(ys >= h):
            return False
        return bool(np.all(mask[ys, xs] > 0))

    def _extract_patch_spine(self, comp_crop, min_len_px, frame_info=None):
        """
        v41: ONE continuous spine per fissure / ridge patch, plus side branches only at true splits.

          1. distance transform  -> how deep inside the patch each pixel is
             (the picture frame is NOT treated as a patch edge, so the spine stays
              centred all the way to the frame)
          2. the two tips of the patch (longest path inside the patch)
          3. a path between the tips that prefers the centre of the patch
          4. side branches (SPINE_MAX_BRANCHES), each ending where it touches the spine,
             so loops are impossible
          5. any spine end that touches the picture frame is moved to the CENTRE of the
             patch's contact with that frame edge (instead of running into a frame corner)
          6. smoothing + Douglas-Peucker simplification

        frame_info = (x0, y0, image_width, image_height): position of this crop inside the
        full image. If None, the patch is assumed not to touch the picture frame.
        Returns (list of polylines, orientation angle in degrees, aspect ratio).
        """
        mask = (comp_crop > 0).astype(np.uint8)
        ys, xs = np.where(mask > 0)
        if len(xs) < max(12, min_len_px):
            return [], 0.0, 1.0

        # PCA is kept only for the orientation angle and aspect ratio
        pts = np.column_stack((xs, ys)).astype(np.float32)
        _, eigenvectors, eigenvalues = cv2.PCACompute2(pts, mean=None)
        v1 = eigenvectors[0]
        angle_deg = (np.degrees(np.arctan2(v1[1], v1[0])) + 180.0) % 180.0
        val1 = max(1e-5, float(eigenvalues[0][0]))
        val2 = max(1e-5, float(eigenvalues[1][0]))
        aspect_ratio = float(np.sqrt(val1 / val2))

        h, w = mask.shape
        tol = int(SPINE_FRAME_TOL_PX)

        # Which sides of this crop lie on the picture frame?
        if frame_info is not None:
            fx0, fy0, fW, fH = frame_info
            flags = (fx0 <= tol, fy0 <= tol, fx0 + w >= fW - tol, fy0 + h >= fH - tol)
        else:
            flags = (False, False, False, False)
        runs_all = _spine_frame_runs(mask, flags, tol)
        # A patch that lies ALONG a frame edge treats that edge like any other patch edge:
        # no snapping to the middle of the contact, no extension beyond the frame.
        _sides = ('L', 'T', 'R', 'B')
        open_flags = tuple(bool(flags[i]) and not any(r['hug'] and r['side'] == _sides[i] for r in runs_all)
                           for i in range(4))
        runs = [r for r in runs_all if not r['hug']]

        dt = _spine_dt(mask, open_flags)

        centre_cost = 1.0 / (dt + 0.5) ** SPINE_CENTER_POWER
        centre_cost = 0.02 + centre_cost / centre_cost.max()

        # 1) the two tips of the patch (two sweeps of shortest-path search)
        seed = (int(xs[len(xs) // 2]), int(ys[len(xs) // 2]))
        d0 = _spine_sweep(mask, [seed])
        tip_a, _ = _spine_farthest(d0, w)
        d_a = _spine_sweep(mask, [tip_a])
        tip_b, geo_len = _spine_farthest(d_a, w)
        if geo_len < min_len_px:
            return [], angle_deg, aspect_ratio

        # 2) frame snapping of the two tips: end in the centre of the contact with the frame
        end_a, end_b = tip_a, tip_b
        used_runs = []
        run_a = _spine_snap_to_frame(tip_a, runs, w, h, tol)
        run_b = _spine_snap_to_frame(tip_b, runs, w, h, tol)
        if not (run_a is not None and run_b is not None and run_a is run_b):
            if run_a is not None:
                end_a = run_a['center']
                used_runs.append(run_a)
            if run_b is not None:
                end_b = run_b['center']
                used_runs.append(run_b)
            # safety: never let snapping collapse the spine (e.g. a patch that hugs the frame)
            raw_sep = float(np.hypot(tip_a[0] - tip_b[0], tip_a[1] - tip_b[1]))
            new_sep = float(np.hypot(end_a[0] - end_b[0], end_a[1] - end_b[1]))
            if new_sep < max(min_len_px, 0.5 * raw_sep):
                end_a, end_b = tip_a, tip_b
                used_runs = []

        # 3) centred path between the two ends
        _, par = _spine_dijkstra(mask, centre_cost, [end_a], target=end_b)
        main_path = _spine_trace(par, w, end_b)
        spine_mask = np.zeros((h, w), dtype=np.uint8)
        for (x, y) in main_path:
            spine_mask[y, x] = 1
        raw_paths = [main_path]
        extra_sources = []
        for r in used_runs:
            extra_sources.extend(r['pixels'])

        # 3b) v48: exits through the picture frame. The patch continues outside the picture, so every
        #     substantial contact with the frame that the spine does not reach yet gets a spine ending in
        #     the centre of that contact. If a free spine end lies near the exit, that end is EXTENDED
        #     (no extra branch); otherwise the arm starts where the spine is nearest (a true branch).
        if SPINE_MAX_BRANCHES > 0 and SPINE_FRAME_EXIT_MIN_CM > 0 and runs:
            _pxcm = float(getattr(self, 'current_pxcm', 0) or 0)
            exit_min = max(6.0, SPINE_FRAME_EXIT_MIN_CM * _pxcm) if _pxcm > 0 else max(6.0, 0.5 * min_len_px)
            todo = [r for r in runs if (r['b'] - r['a'] + 1) >= exit_min]
            todo.sort(key=lambda r: -(r['b'] - r['a']))
            n_arms = 0
            for r in todo:
                if n_arms >= int(SPINE_MAX_FRAME_ARMS):
                    break
                if any(spine_mask[py, px] for (px, py) in r['pixels']):
                    continue                                   # the spine already leaves through this exit
                end_f = (int(r['center'][0]), int(r['center'][1]))
                full_src = list(zip(*np.where(spine_mask > 0)[::-1]))
                _, par_f = _spine_dijkstra(mask, centre_cost, full_src, target=end_f)
                p_new = _spine_trace(par_f, w, end_f)               # spine -> exit
                if len(p_new) < 2:
                    continue
                # is the start a free end of an existing line (not an end that already sits on the frame)?
                ext_idx, ext_first = None, False
                best_d = 1e18
                for _i, _rp in enumerate(raw_paths):
                    for _first, _pt in ((True, _rp[0]), (False, _rp[-1])):
                        if _spine_snap_to_frame((int(_pt[0]), int(_pt[1])), runs_all, w, h, tol) is not None:
                            continue
                        _d = float(np.hypot(_pt[0] - p_new[0][0], _pt[1] - p_new[0][1]))
                        if _d < best_d:
                            best_d, ext_idx, ext_first = _d, _i, _first
                if ext_idx is not None and best_d <= 4.0:
                    _rp = raw_paths[ext_idx]
                    _e = _rp[0] if ext_first else _rp[-1]
                    if best_d > 0.0:
                        _, par_e = _spine_dijkstra(mask, centre_cost, [(int(_e[0]), int(_e[1]))], target=end_f)
                        p_new = _spine_trace(par_e, w, end_f)
                    if len(p_new) >= 2:
                        if ext_first:
                            raw_paths[ext_idx] = list(p_new[::-1][:-1]) + list(_rp)
                        else:
                            raw_paths[ext_idx] = list(_rp) + list(p_new[1:])
                    else:
                        continue
                else:
                    raw_paths.append(p_new[::-1])                   # exit -> spine (a true branch)
                for (px, py) in p_new:
                    spine_mask[py, px] = 1
                extra_sources.extend(r['pixels'])
                used_runs.append(r)
                n_arms += 1

        # 4) side branches: only where the patch really splits into arms.
        #    A candidate arm is accepted when it is clearly longer than it is wide.
        #    Rejected candidates are "covered" so they cannot block other candidates.
        #    The decision is made on a reduced-size copy of large patches (speed);
        #    accepted branches are then routed at full resolution.
        if SPINE_MAX_BRANCHES > 0:
            min_branch = max(min_len_px * 0.5, 8.0)
            fs = max(1, int(np.ceil(np.sqrt(len(xs) / float(SPINE_BRANCH_SEARCH_PIXELS)))))
            if fs == 1:
                wc, hc = w, h
                mask_c, dt_c, cost_c, runs_c, tol_c = mask, dt, centre_cost, runs, tol
            else:
                wc, hc = max(2, int(round(w / fs))), max(2, int(round(h / fs)))
                mask_c = (cv2.resize(mask * 255, (wc, hc), interpolation=cv2.INTER_AREA) >= 96).astype(np.uint8)
                tol_c = max(1, int(round(tol / fs)))
                runs_c = [r for r in _spine_frame_runs(mask_c, flags, tol_c) if not r['hug']]
                dt_c = _spine_dt(mask_c, open_flags)
                cost_c = 0.02 + (1.0 / (dt_c + 0.5) ** SPINE_CENTER_POWER) / max(1e-9, (1.0 / (dt_c + 0.5) ** SPINE_CENTER_POWER).max())
            sx, sy = w / float(wc), h / float(hc)
            scale = 0.5 * (sx + sy)

            def _to_c(p):
                return (min(wc - 1, int(p[0] / sx)), min(hc - 1, int(p[1] / sy)))

            ys_c, xs_c = np.where(mask_c > 0)
            spine_c = np.zeros((hc, wc), dtype=np.uint8)
            for _pth in raw_paths:
                for (x, y) in _pth:
                    cx, cy = _to_c((x, y))
                    spine_c[cy, cx] = 1
            extra_c = list({_to_c(p) for p in extra_sources})

            n_branches = 0
            for _attempt in range(int(SPINE_MAX_BRANCHES) * 2):
                if n_branches >= int(SPINE_MAX_BRANCHES):
                    break
                src_c = list(zip(*np.where(spine_c > 0)[::-1]))
                # contact stretches already used by the spine count as "already covered"
                d_s = _spine_sweep(mask_c, src_c + extra_c)
                tip_c, dmax_c = _spine_farthest(d_s, wc)
                if dmax_c * scale < min_branch:
                    break
                run_t = _spine_snap_to_frame(tip_c, runs_c, wc, hc, tol_c)
                end_c = run_t['center'] if run_t is not None else tip_c
                _, par_b = _spine_dijkstra(mask_c, cost_c, src_c, target=end_c)
                bpath_c = _spine_trace(par_b, wc, end_c)[::-1]      # tip -> spine

                is_branch = False
                if len(bpath_c) >= 2:
                    prof = np.array([dt_c[py, px] for (px, py) in bpath_c]) * scale   # half-width along the arm
                    stp = np.diff(np.array(bpath_c, dtype=np.float64), axis=0)
                    arm_len = float(np.sum(np.hypot(stp[:, 0], stp[:, 1]))) * scale
                    arm_width = 2.0 * float(np.median(prof))
                    protrusion = arm_len - float(prof[-1])     # length beyond the circle at the junction
                    is_branch = protrusion >= max(min_branch, SPINE_BRANCH_ELONGATION * arm_width)

                if not is_branch:
                    # cover the rejected corner / bump so the next candidate is a different one
                    rad = max(dmax_c * 0.6, 2.0)
                    near = (xs_c - tip_c[0]) ** 2 + (ys_c - tip_c[1]) ** 2 <= rad ** 2
                    extra_c.extend(zip(xs_c[near].tolist(), ys_c[near].tolist()))
                    extra_c.append((int(tip_c[0]), int(tip_c[1])))
                    continue

                # accepted: get the full-resolution path
                if fs == 1:
                    bpath = bpath_c
                else:
                    tip_f = (min(w - 1, int((tip_c[0] + 0.5) * sx)), min(h - 1, int((tip_c[1] + 0.5) * sy)))
                    run_f = None
                    if run_t is not None:
                        run_f = _spine_snap_to_frame(tip_f, runs, w, h, tol + int(np.ceil(scale)))
                    if run_f is not None:
                        end_f = run_f['center']
                    else:
                        r = int(np.ceil(scale)) + 1
                        y0_, y1_ = max(0, tip_f[1] - r), min(h, tip_f[1] + r + 1)
                        x0_, x1_ = max(0, tip_f[0] - r), min(w, tip_f[0] + r + 1)
                        cand = np.argwhere(mask[y0_:y1_, x0_:x1_] > 0)
                        if len(cand) == 0:
                            end_f = None
                        else:
                            k = int(np.argmin((cand[:, 0] + y0_ - tip_f[1]) ** 2 + (cand[:, 1] + x0_ - tip_f[0]) ** 2))
                            end_f = (int(cand[k, 1] + x0_), int(cand[k, 0] + y0_))
                    bpath = []
                    if end_f is not None:
                        full_src = list(zip(*np.where(spine_mask > 0)[::-1]))
                        _, par_f = _spine_dijkstra(mask, centre_cost, full_src, target=end_f)
                        bpath = _spine_trace(par_f, w, end_f)[::-1]
                if len(bpath) >= 2:
                    raw_paths.append(bpath)
                    for (px, py) in bpath:
                        spine_mask[py, px] = 1
                for (px, py) in bpath_c:
                    spine_c[py, px] = 1
                if run_t is not None:
                    extra_c.extend(run_t['pixels'])
                n_branches += 1

        # 5) smooth (never leaving the patch) and simplify
        spine_segments_orig = []
        for path in raw_paths:
            if len(path) < 2:
                continue
            p = np.array(path, dtype=np.float32)
            if len(p) >= 5:
                for _ in range(3):
                    q = p.copy()
                    for k in range(1, len(p) - 1):
                        lo, hi = max(0, k - 3), min(len(p), k + 4)
                        cand = p[lo:hi].mean(axis=0)
                        if self._is_line_in_mask(q[k - 1], cand, comp_crop) and \
                           self._is_line_in_mask(cand, p[k + 1], comp_crop):
                            q[k] = cand
                    p = q
                p[0] = np.array(path[0], dtype=np.float32)
                p[-1] = np.array(path[-1], dtype=np.float32)

            diffs_dp = np.diff(p, axis=0)
            seg_len_dp = float(np.sum(np.hypot(diffs_dp[:, 0], diffs_dp[:, 1])))
            epsilon = float(np.clip(seg_len_dp * 0.015, 1.0, 3.0))
            approx = cv2.approxPolyDP(p.reshape((-1, 1, 2)).astype(np.float32), epsilon, closed=False)
            approx = approx.reshape(-1, 2).astype(np.float32)
            seg = approx if len(approx) >= 2 else p

            d_seg = np.diff(seg, axis=0)
            if float(np.sum(np.hypot(d_seg[:, 0], d_seg[:, 1]))) > max(3.0, min_len_px / 5.0):
                spine_segments_orig.append(seg)

        return spine_segments_orig, angle_deg, aspect_ratio

    def _make_fissure_record(self, comp_crop, x, y, area_px, centroid, min_len_px):
        """Spine + measurements of ONE fissure patch. Returns None if the patch has no usable spine."""
        spine_segments, orientation_deg, aspect_ratio = self._extract_patch_spine(
            comp_crop, min_len_px, frame_info=(x, y, self.img.shape[1], self.img.shape[0]))
        if not spine_segments:
            return None
        spine_len_cm = 0.0
        seg_len_px = 0.0
        segs_global = []
        _spine_segs = []
        for seg in spine_segments:
            seg_global = seg + np.array([x, y], dtype=np.float32)
            segs_global.append(seg_global)
            _spine_segs.append([(float(pt[0]), float(pt[1])) for pt in seg_global])

            diffs = np.diff(seg_global, axis=0)
            seg_lens = np.hypot(diffs[:, 0], diffs[:, 1])
            spine_len_cm += float(np.sum(seg_lens) / self.current_pxcm)
            seg_len_px += float(np.sum(seg_lens))

        area_cm2 = float(area_px / (self.current_pxcm ** 2))
        cx, cy = centroid
        metrics = {
            "id": 0,
            "cx_px": float(cx), "cy_px": float(cy),
            "source_area_cm2": area_cm2,
            "length_cm": spine_len_cm,
            "orientation_deg": float(orientation_deg),
            "aspect_ratio": float(aspect_ratio)
        }
        return metrics, segs_global, _spine_segs, seg_len_px

    def _refresh_fissure_spines_after_islands(self, mask_before, labels0, fissure_src,
                                              min_area_px, min_len_px, line_thick_px):
        """
        v42: the side-island rule can turn a side island INSIDE a fissure into fissure.
        The spines were drawn before that, so such a spine would bend around the island.
        Here every fissure patch that gained an island gets its spine (and its measurements)
        calculated again on the final fissure area. All other fissures stay exactly as they were.
        """
        fm_u8 = (self.fissure_mask > 0).astype(np.uint8) * 255
        added = (fm_u8 > 0) & (mask_before == 0)
        if not np.any(added):
            return
        n, lab, stats, centroids = cv2.connectedComponentsWithStats(fm_u8, connectivity=8)
        affected = sorted(set(int(v) for v in np.unique(lab[added])) - {0})
        if not affected:
            return
        affected_arr = np.array(affected)

        keep = []                                   # (metrics, spine points) of untouched fissures
        for m in self.fissure_metrics:
            src_label, x, y, w, h = fissure_src[m["id"]]
            patch = labels0[y:y+h, x:x+w] == src_label
            if np.any(np.isin(lab[y:y+h, x:x+w][patch], affected_arr)):
                continue                            # this old patch is now part of a changed patch
            keep.append((m, self.fissure_spine_pts[m["id"]]))

        for k in affected:
            area_px = stats[k, cv2.CC_STAT_AREA]
            if area_px < min_area_px:
                continue
            x, y = int(stats[k, cv2.CC_STAT_LEFT]), int(stats[k, cv2.CC_STAT_TOP])
            w, h = int(stats[k, cv2.CC_STAT_WIDTH]), int(stats[k, cv2.CC_STAT_HEIGHT])
            comp_crop = (lab[y:y+h, x:x+w] == k).astype(np.uint8) * 255
            rec = self._make_fissure_record(comp_crop, x, y, area_px, centroids[k], min_len_px)
            if rec is None:
                continue
            keep.append((rec[0], rec[2]))

        self.fissure_metrics = []
        self.fissure_spine_pts = {}
        vis = np.zeros(self.img.shape[:2], dtype=np.uint8)
        for new_id, (m, segs) in enumerate(keep, start=1):
            m["id"] = new_id
            self.fissure_metrics.append(m)
            self.fissure_spine_pts[new_id] = segs
            for seg in segs:
                cv2.polylines(vis, np.int32([np.array(seg, dtype=np.float32)]), isClosed=False,
                              color=255, thickness=line_thick_px)
        self.fissure_skeleton = vis

    @staticmethod
    def _top_area_mask(p, target, valid=None):
        """Pixels with the highest values of p, as many as `target` pixels (inside `valid`)."""
        vals = p.ravel() if valid is None else p[valid]
        n = vals.size
        if target <= 0 or n == 0:
            return np.zeros(p.shape, dtype=bool)
        if target >= n:
            return np.ones(p.shape, dtype=bool) if valid is None else valid.copy()
        thr = np.partition(vals, n - target)[n - target]
        m = p > thr
        if valid is not None:
            m &= valid
        # Identical scores along straight edges must not add an entire row.
        needed = target - int(np.count_nonzero(m))
        ties = p == thr
        if valid is not None:
            ties &= valid
        m.ravel()[np.flatnonzero(ties)[:needed]] = True
        return m

    @staticmethod
    def _border_score(mask, sigma):
        """Blend the broad outline with local detail so thin cross-links survive."""
        h, w = mask.shape
        src = mask.astype(np.float32)
        f = max(1, int(sigma // 3))
        broad = src
        if f > 1:
            broad = cv2.resize(src, (max(2, round(w/f)), max(2, round(h/f))),
                               interpolation=cv2.INTER_AREA)
        broad = cv2.GaussianBlur(broad, (0, 0), sigma / f)
        if f > 1:
            broad = cv2.resize(broad, (w, h), interpolation=cv2.INTER_LINEAR)
        local = cv2.GaussianBlur(src, (0, 0), max(0.5, sigma / 4))
        return cv2.addWeighted(broad, 0.5, local, 0.5, 0.0)

    def _fissure_footprint(self, line_thick_px):
        """
        v47: the fissure area exactly as the border smoothing at the very end will draw it
        (smoothed border, same area, fissure always covers its own spine).
        Returns a True/False picture, or None when border smoothing is off.
        The ridge spines are calculated on the ridge area WITHOUT this footprint, so a ridge
        spine can never run through a place that the smoothing turns into fissure
        (for example a thin gap between two pieces of a fissure that gets closed).
        """
        sigma = float(BORDER_SMOOTHING_CM) * float(self.current_pxcm or 0.0)
        if sigma < 0.5 or self.fissure_mask is None:
            return None
        h, w = self.fissure_mask.shape[:2]
        fis0 = self.fissure_mask > 0
        r = max(1, int(round(line_thick_px / 2.0)) + 1)
        elem = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
        sp_f = np.zeros((h, w), dtype=np.uint8)
        for segs in self.fissure_spine_pts.values():
            for seg in segs:
                cv2.polylines(sp_f, np.int32([np.array(seg, dtype=np.float32)]), isClosed=False, color=1, thickness=1)
        core_f = cv2.dilate(sp_f, elem) > 0
        p = self._border_score(fis0, sigma)
        n_f = int(np.count_nonzero(fis0))
        # Reserve the protected spine band first, then fill the remaining area.
        budget = n_f - int(np.count_nonzero(core_f))
        return core_f | self._top_area_mask(p, budget, valid=~core_f)

    def _smooth_class_borders(self, line_thick_px):
        """
        v45: smooth the borders of the classes with priority fissure > ridge > side.
          - fissure: target the original area, reserving a protected band around
            every fissure spine (so no arm / connection of the spine can be lost)
          - ridge:   the same, inside what the fissure did not take
          - side:    whatever is left (classes still fit together exactly: no gaps, no overlaps)
        Spines are not changed.
        """
        sigma = float(BORDER_SMOOTHING_CM) * float(self.current_pxcm)
        if sigma < 0.5:
            return
        use_side = self.run_settings["analyze_sides"]
        h, w = self.fissure_mask.shape[:2]
        rid0 = self.ridge_mask > 0

        # protected band around the spines (only inside the class's own old area)
        r = max(1, int(round(line_thick_px / 2.0)) + 1)
        elem = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
        sp_f = np.zeros((h, w), dtype=np.uint8)
        for segs in self.fissure_spine_pts.values():
            for seg in segs:
                cv2.polylines(sp_f, np.int32([np.array(seg, dtype=np.float32)]), isClosed=False, color=1, thickness=1)
        sp_r = np.zeros((h, w), dtype=np.uint8)
        for seg in self.ridge_spine_pts_list:
            cv2.polylines(sp_r, np.int32([np.asarray(seg, dtype=np.float32)]), isClosed=False, color=1, thickness=1)
        core_f = cv2.dilate(sp_f, elem) > 0             # a fissure always covers its own spine (top priority)
        core_r = (cv2.dilate(sp_r, elem) > 0) & rid0 & ~core_f

        # 1) fissure: smooth border, same area, spine band protected
        fis = self._fissure_footprint(line_thick_px)      # v47: same footprint the ridge spines were kept out of

        # 2) ridge
        if use_side:
            n_r = int(np.count_nonzero(rid0))
            free = ~fis
            core_r &= free
            budget = n_r - int(np.count_nonzero(core_r))
            rid = core_r | self._top_area_mask(self._border_score(rid0, sigma), budget, valid=free & ~core_r)
        else:
            rid = ~fis                                 # no side analysis: ridge = everything that is not fissure

        self.fissure_mask = (fis * 255).astype(np.uint8)
        self.ridge_mask = (rid * 255).astype(np.uint8)
        if use_side:
            # 3) side = what is left
            self.side_mask = ((~(fis | rid)) * 255).astype(np.uint8)
            # keep the rule "side lies between fissure and ridge" (as in the classification step)
            _dil = cv2.dilate(self.fissure_mask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)), iterations=1)
            _contact = (_dil > 0) & rid & ~core_r
            if np.any(_contact):
                self.ridge_mask[_contact] = 0
                self.side_mask[_contact] = 255

    def _patch_vx_items(self, segs):
        """
        (V, X, records) of ONE fissure or ridge patch, from its spine lines. See SPINE_X_TOLERANCE_CM.
        records = one dict per V / X with its position(s) and the spine pieces to highlight on the canvas.
        """
        if segs is None or len(segs) < 2:
            return 0, 0, []
        pxcm = self.current_pxcm if self.current_pxcm else 1.0
        attach_tol = max(5.0, 0.08 * pxcm)
        merge_px = max(attach_tol, SPINE_JUNCTION_MERGE_CM * pxcm)
        lines = [np.asarray(s, dtype=np.float64) for s in segs if len(s) >= 2]
        nodes = _spine_junctions(lines, attach_tol, merge_px)
        n_v, n_x, items = _v_x_items(nodes, SPINE_X_TOLERANCE_CM * pxcm, SPINE_V_EXCLUDES_X)
        radius = SPINE_VX_SHOW_RADIUS_CM * pxcm
        recs = []
        for kind, pts, ids in items:
            recs.append({
                "kind": kind,
                "points": [[float(px), float(py)] for px, py in pts],
                "arms": _spine_arms_near(lines, ids, pts, radius),
            })
        return n_v, n_x, recs

    def _patch_v_x(self, segs):
        """(V, X) of ONE fissure or ridge patch."""
        n_v, n_x, _ = self._patch_vx_items(segs)
        return n_v, n_x

    def run_fissure_detection(self):
        """
        QUANTITATIVE ANALYSIS PIPELINE:
        1. Binarizes image for fissure segmentation using Seed-Based threshold.
        2. Extracts midlines (spines) and morphometrics.
        3. Segment remaining areas into Ridge (Green) and optionally Side (Magenta).
        4. Calculates overall 2D/3D metrics.
        """
        if self.img is None or self.current_pxcm is None:
            messagebox.showerror("Error", "Calibrated image is required for quantitative analysis!")
            return

        if (self.fissure_depth_records or self.excluded_depth_records) and not messagebox.askyesno(
                "Replace depth measurements?",
                "Running detection again replaces the spines and clears their depth readings. "
                "Cancel to save a .bark session first. Continue?"):
            return
        # Indicate working status & show hourglass cursor (v36)
        self.set_status("Working... Classification in progress...")
        self.root.config(cursor="watch")
        self.canvas.config(cursor="watch")
        self.root.update_idletasks()

        try:
            self._execute_fissure_detection()
        except Exception as exc:
            messagebox.showerror("Analysis error", str(exc))
            self.set_status("Analysis did not finish. Previous measurements retained.")
        finally:
            self.root.config(cursor="")
            self.canvas.config(cursor="crosshair")

    # v51. One snapshot holds the calibration-independent settings used for an analysis.
    QC_MESSAGES = {
        "not_run": "No analysis run yet.",
        "ok": "Analysis complete.",
        "zero_detected": "No qualifying fissures. Check the overlay before treating this as smooth bark.",
        "low_contrast": "Too little colour variation. Check lighting, exposure and crop.",
        "mask_saturated": "The fissure mask fills the image. Check the tone and crop.",
        "incomplete": "Missing or inconsistent masks or spines. Run the analysis again."
    }

    def _reset_measurements(self):
        self.analysis_status = "not_run"
        self.run_settings = {}
        self.source_version = APP_VERSION
        self.network_stats = {}
        self.fissure_mask = self.ridge_mask = self.side_mask = None
        self.fissure_skeleton = self.ridge_skeleton = self.width_map = None
        self.fissure_metrics, self.fissure_spine_pts = [], {}
        self.fissure_depths, self.fissure_depth_records = {}, []
        self._next_depth_id = 1
        self.excluded_depth_records = []
        self.ridge_spine_pts_list, self.vx_records = [], []
        self._hover_depth_id = self._hover_vx = self._hover_fissure_id = None
        self.x_index = self.x_index_fissure = self.x_index_ridge = 0
        self.v_index = self.v_index_fissure = self.v_index_ridge = 0
        self.estimated_3d_side_area_cm2 = self.rugosity_index = self.ratio_3d_vs_2d = None
        self.depth_to_width_ratio = self.depth_width_iqr = None
        self.measured_length_cm = 0.0
        self.measured_length_pct = None
        self.fissure_volume_cm3 = self.fissure_volume_density = None
        self.side_width_fallback_count = 0
        self.reddish_brown_detected = False
        self.fissure_pattern = None

    def _settings_from_panel(self):
        return dict(fissure_tone=self.fissure_tone_var.get(),
                    analyze_sides=bool(self.analyze_sides_var.get()),
                    slider_kernel=float(self.kernel_slider.get()),
                    slider_area=float(self.area_slider.get()),
                    slider_width=float(self.width_slider.get()))

    def _overlay_settings(self):
        return {name: bool(getattr(self, name + "_var").get()) for name in
                ("show_spine", "show_ridge", "show_mask", "show_side", "show_ridge_spine", "show_vx")}

    @staticmethod
    def _too_little_contrast(image):
        # Exclude virtually uniform frames before clustering. 8-bit BGR input.
        return (min(image.shape[:2]) < 3 or
                max(int(c.max()) - int(c.min()) for c in cv2.split(image)) < 6)

    @staticmethod
    def _link_colour_mask(seed, pxcm):
        """Close gaps along four axes. Allow cross-linked and bent components."""
        k = max(3, int(round(0.15 * pxcm)) | 1)
        diag = max(3, int(round(0.15 * pxcm / np.sqrt(2.0))) | 1)
        line = np.ones((1, k), np.uint8)
        d = np.eye(diag, dtype=np.uint8)
        joined = seed.copy()
        for kernel in (line, line.T.copy(), d, np.fliplr(d).copy()):
            closed = cv2.morphologyEx(seed, cv2.MORPH_CLOSE, kernel,
                                      borderType=cv2.BORDER_REPLICATE)
            cv2.bitwise_or(joined, closed, dst=joined)
        # Compare the long dimension in each component's own coordinate system.
        # Minimum patch area and spine length are applied to all tones downstream.
        count, labels, stats, _ = cv2.connectedComponentsWithStats(joined, connectivity=8)
        keep = np.zeros(count, dtype=bool)
        limit = max(5.0, 0.30 * pxcm)
        for i in np.flatnonzero(stats[1:, cv2.CC_STAT_AREA] >= max(10, int(limit / 2))) + 1:
            x, y, w, h = stats[i, :4]
            if max(w, h) >= limit * np.sqrt(2):
                keep[i] = True
            elif np.hypot(w, h) >= limit:
                pts = cv2.findNonZero((labels[y:y+h, x:x+w] == i).astype(np.uint8))
                keep[i] = max(cv2.minAreaRect(pts)[1]) + 1.0 >= limit
        return keep[labels].astype(np.uint8) * 255

    def _empty_analysis(self, status):
        settings = self.run_settings
        self._reset_measurements()
        self.run_settings, self.analysis_status = settings, status
        if status == "zero_detected":
            # A zero has a well-defined projected area, no conditional moments.
            h, w = self.img.shape[:2]
            self.fissure_mask = np.zeros((h, w), np.uint8)
            self.side_mask = np.zeros_like(self.fissure_mask)
            self.ridge_mask = np.full_like(self.fissure_mask, 255)
            self._finalize_measurements()

    def _finalize_measurements(self):
        """Run once after border smoothing and again after reading stored geometry."""
        masks = (self.fissure_mask, self.ridge_mask, self.side_mask)
        if any(m is None or m.shape != self.img.shape[:2] for m in masks):
            raise ValueError("Classification masks must match the quadrat.")
        f, r, s = (m > 0 for m in masks)
        if np.any(f.astype(np.uint8) + r + s != 1):
            raise ValueError("Each image pixel must belong to exactly one class.")
        if f.all():
            self._empty_analysis("mask_saturated")
            return
        scale = float(self.current_pxcm)
        self.width_map = cv2.distanceTransform(self.fissure_mask, cv2.DIST_L2, 5) * (2.0 / scale)
        self.network_stats = self._measure_fissure_network()
        self.network_stats.update(fissure_area_cm2=float(f.sum()) / scale**2,
                                  ridge_area_cm2=float(r.sum()) / scale**2,
                                  side_area_cm2=float(s.sum()) / scale**2)
        ridge_length = 0.0
        for line in self.ridge_spine_pts_list:
            delta = np.diff(np.asarray(line, dtype=float), axis=0)
            ridge_length += float(np.hypot(delta[:, 0], delta[:, 1]).sum()) / scale
        self.network_stats["ridge_length_cm"] = ridge_length
        self.fissure_pattern = self.network_stats.get("fissure_pattern")
        self.recalculate_3d_side_geometry()
        self.compute_ecological_indices()

    def compute_ecological_indices(self):
        """Finish the current measurement set without rounding any derived value."""
        area = self.img.shape[0] * self.img.shape[1] / self.current_pxcm**2
        side = self.network_stats.get("side_area_cm2", 0.0)
        self.ratio_3d_vs_2d = self.rugosity_index = None
        if self.estimated_3d_side_area_cm2 is not None and side > 0 and self.fissure_depth_records:
            self.ratio_3d_vs_2d = self.estimated_3d_side_area_cm2 / side
            self.rugosity_index = 1.0 + (self.estimated_3d_side_area_cm2 - side) / area
        if hasattr(self, "stats_text"):
            self.update_stats_display()

    def _show_result(self):
        self.export_csv_btn.config(state=tk.NORMAL if self.analysis_status != "not_run" else tk.DISABLED)
        enabled = self.analysis_status == "ok" and bool(self.fissure_metrics)
        self.add_depth_btn.config(state=tk.NORMAL if enabled else tk.DISABLED)
        self.save_bark_btn.config(state=tk.NORMAL)
        self.update_stats_display()
        self.set_status(self.QC_MESSAGES[self.analysis_status])
        self.refresh()

    def _new_job(self):
        # No Tk objects or live controls are read by the analysis thread. Commit
        # only a complete result, so a failed rerun cannot lose earlier field data.
        job = type(self).__new__(type(self))
        job._reset_measurements()
        job.img, job.current_pxcm, job.path = self.img, self.current_pxcm, self.path
        job.extra_metadata = dict(self.extra_metadata)
        job.run_settings = self._settings_from_panel()
        job.overlay_snapshot = self._overlay_settings()
        return job

    def _commit_job(self, job):
        self.__dict__.update({k: v for k, v in vars(job).items()
                              if k not in ("img", "current_pxcm", "path", "extra_metadata", "overlay_snapshot")})
        self.mode = None
        self._show_result()

    def _execute_fissure_detection(self):
        """Single-image entry point, also usable for scripted analyses."""
        job = self._new_job()
        job._classify()
        self._commit_job(job)

    def _classify(self):
        if not self.current_pxcm or not np.isfinite(self.current_pxcm) or self.current_pxcm <= 0:
            raise ValueError("A positive, finite calibration is required.")
        if self._too_little_contrast(self.img):
            self._empty_analysis("low_contrast")
            return

        # v43: only the masks that the selected fissure tone really needs are calculated.
        #   Dark          -> K-means dark mask
        #   Reddish-brown -> colour-ratio mask
        #   Light         -> light/beige mask
        #   Mixed         -> dark + reddish-brown
        working_img = self.img.copy()
        _tone = self.run_settings["fissure_tone"]
        _need_dark = _tone not in ("Reddish-brown", "Light")
        _need_rb = _tone not in ("Dark", "Light")
        _need_light = (_tone == "Light")

        # CIELAB image: used by the fissure masks AND by the ridge/side step
        lab = cv2.cvtColor(working_img, cv2.COLOR_BGR2LAB)

        cleaned_mask = None
        mask_rb_final = None
        mask_light_final = None

        if _need_rb:
            # Reddish-brown / directional-texture fissure detection (v24)
            # Uses colour-ratio invariance instead of fixed HSV thresholds,
            # so detection is stable across dark shadows and bright highlights.
            # --- Step 1: Channel-ratio mask (illumination-invariant) ---
            _B_rb, _G_rb, _R_rb = cv2.split(working_img.astype(np.float32))
            _ratio_mask = (
                (_R_rb > _G_rb * 1.10) &
                (_G_rb > _B_rb) &
                (_R_rb > 50)
            ).astype(np.uint8) * 255

            # --- Step 2: CIELAB a* channel filter (light-level independent) ---
            _a_rb = lab[:, :, 1].astype(np.float32)  # a* channel (0-255, centre=128)
            _lab_mask = (_a_rb > 132).astype(np.uint8) * 255

            # --- Step 3: Fuse both conditions (logical AND) ---
            _rb_seed = cv2.bitwise_and(_ratio_mask, _lab_mask)

            mask_rb_final = self._link_colour_mask(_rb_seed, self.current_pxcm)

        lateral_gain = None
        if _need_dark:
            # --- K-MEANS COLOR SEGMENTATION FOR FISSURES ---
            # Bilateral filter to reduce noise while keeping edges sharp
            lab_filtered = cv2.bilateralFilter(lab, 9, 75, 75)

            Z = lab_filtered.reshape((-1, 3))
            Z = np.float32(Z)

            K = 4
            criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 10, 1.0)
            _, label, center = cv2.kmeans(Z, K, None, criteria, 10, cv2.KMEANS_PP_CENTERS)

            label_img = label.reshape(self.img.shape[:2])

            # Automatically select the darkest cluster (lowest L channel = fissures)
            fissure_clusters = [np.argmin(center[:, 0])]

            raw_mask = np.zeros(label_img.shape, dtype=np.uint8)
            for fc in fissure_clusters:
                raw_mask[label_img == fc] = 255

            # Recheck dark candidates against the lightness boundary between
            # the two darkest clusters only where broad lateral shade occurs.
            # Keep the original colour data for the reddish-brown detector.
            lateral_gain, interior_l = _lateral_light_gain(lab[:, :, 0], self.current_pxcm)
            if lateral_gain is not None:
                # Two clusters can both describe grooves. Never reject a
                # candidate that is still very dark after compensation.
                cutoff = max(np.sort(center[:, 0])[:2].mean(), 0.55 * interior_l)
                raw_mask[(lateral_gain > 1) & (lab_filtered[:, :, 0] * lateral_gain > cutoff)] = 0

            kernel_cm = float(self.run_settings["slider_kernel"])
            kernel_px = max(3, int(round(kernel_cm * self.current_pxcm)))
            if kernel_px % 2 == 0: kernel_px += 1

            struct_elem = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (kernel_px, kernel_px))
            cleaned_mask = cv2.morphologyEx(raw_mask, cv2.MORPH_CLOSE, struct_elem)
            cleaned_mask = cv2.morphologyEx(cleaned_mask, cv2.MORPH_OPEN, struct_elem)

        if _need_light:
            # --- V29: "Light" fissure detection (beige/cream/greyish-pink/sand tones) ---
            _L_v29 = lab[:, :, 0].astype(np.float32)   # 0-255 scale
            _A_v29 = lab[:, :, 1].astype(np.float32)   # 0-255, neutral=128
            _B_v29 = lab[:, :, 2].astype(np.float32)   # 0-255, neutral=128
            _light_fiss_mask = (
                (_L_v29 > 110) &
                (_B_v29 > 130) &
                (_A_v29 >= 128) &
                (_A_v29 <= 148)
            ).astype(np.uint8) * 255

            # Ratio-based guard: R >= G and G > B (warm shift, exclude green/blue epiphytes)
            _B_ch, _G_ch, _R_ch = cv2.split(working_img.astype(np.float32))
            _ratio_guard_light = ((_R_ch >= _G_ch) & (_G_ch > _B_ch)).astype(np.uint8) * 255
            _light_fiss_mask = cv2.bitwise_and(_light_fiss_mask, _ratio_guard_light)

            mask_light_final = self._link_colour_mask(_light_fiss_mask, self.current_pxcm)

        # Fuse masks based on tone selection
        if _tone == "Dark":
            pass  # cleaned_mask already contains the dark fissures only
        elif _tone == "Reddish-brown":
            cleaned_mask = mask_rb_final.copy()
        elif _tone == "Light":
            cleaned_mask = mask_light_final.copy()
        else:
            # "Mixed (Dark & Reddish-brown)" or default: combine dark + reddish-brown
            cleaned_mask = cv2.bitwise_or(cleaned_mask, mask_rb_final)

        if cv2.countNonZero(cleaned_mask) == cleaned_mask.size:
            self._empty_analysis("mask_saturated")
            return

        min_area_cm2 = float(self.run_settings["slider_area"])
        min_area_px = min_area_cm2 * (self.current_pxcm ** 2)

        num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(cleaned_mask, connectivity=8)
        filtered_mask = np.zeros_like(cleaned_mask)
        min_spine_cm = float(self.run_settings["slider_width"])
        min_len_px = max(6, int(round(min_spine_cm * self.current_pxcm)))

        all_spines_global = []
        self.fissure_metrics = []
        self.fissure_spine_pts = {}
        total_length_px = 0.0

        fissure_id = 1
        fissure_src = {}   # v42: fissure id -> (label, x, y, w, h) of its first-pass patch
        for i in range(1, num_labels):
            area_px = stats[i, cv2.CC_STAT_AREA]
            if area_px < min_area_px:
                continue

            x, y, w, h, _ = stats[i]
            comp_crop = (labels[y:y+h, x:x+w] == i).astype(np.uint8) * 255

            # V30: Extract spines strictly within component mask (no contour hole filling)
            rec = self._make_fissure_record(comp_crop, x, y, area_px, centroids[i], min_len_px)
            if rec is None:
                continue

            filtered_mask[y:y+h, x:x+w][comp_crop > 0] = 255      # v43: only the patch's own box
            metrics, segs_global, _spine_segs, seg_len_px = rec
            metrics["id"] = fissure_id
            all_spines_global.extend(segs_global)
            total_length_px += seg_len_px
            self.fissure_metrics.append(metrics)
            # V30: Spine segments are computed strictly inside their own component area
            self.fissure_spine_pts[fissure_id] = _spine_segs
            fissure_src[fissure_id] = (i, int(x), int(y), int(w), int(h))

            fissure_id += 1

        if not self.fissure_metrics:
            self._empty_analysis("zero_detected")
            return
        # --- FISSURE TONE DETERMINATION based on user selection ---
        _tone = self.run_settings["fissure_tone"]
        if _tone == "Reddish-brown":
            self.reddish_brown_detected = True
        elif _tone == "Light":
            self.reddish_brown_detected = False  # Light is a separate category
        elif _tone == "Dark":
            self.reddish_brown_detected = False
        else:
            # "Mixed (Dark & Reddish-brown)" or fallback: auto-detect from pixel colours
            _fissure_pixel_count = int(np.count_nonzero(filtered_mask))
            if _fissure_pixel_count > 0:
                _fiss_bgr = working_img[filtered_mask > 0].astype(np.float32)
                _mean_b = float(np.mean(_fiss_bgr[:, 0]))
                _mean_g = float(np.mean(_fiss_bgr[:, 1]))
                _mean_r = float(np.mean(_fiss_bgr[:, 2]))
                self.reddish_brown_detected = (
                    _mean_r > _mean_g * 1.05 and
                    _mean_g > _mean_b and
                    _mean_r > 55
                )
            else:
                self.reddish_brown_detected = False

        line_thick_px = max(2, int(round(self.current_pxcm * 0.07)))
        vis_skeleton = np.zeros(filtered_mask.shape, dtype=np.uint8)

        for spine in all_spines_global:
            pts_cv = np.int32([spine])
            cv2.polylines(vis_skeleton, pts_cv, isClosed=False, color=255, thickness=line_thick_px)

        # V- and X-index are calculated at the end (v42), when the final fissure and ridge spines exist.
        self.ridge_spine_pts_list = []
        self.vx_records = []

        smooth_radius = max(3, int(round(self.current_pxcm * 0.15)))
        min_island_px = min_area_px

        self.fissure_mask = self._smooth_and_deisland_mask(filtered_mask, min_island_px, smooth_radius)
        if cv2.countNonZero(self.fissure_mask) == self.fissure_mask.size:
            self._empty_analysis("mask_saturated")
            return
        _fissure_mask_before_islands = self.fissure_mask.copy()   # v42
        self.fissure_skeleton = vis_skeleton

        # --- RIDGE & SIDE CLASSIFICATION LOGIC ---
        inter_fissure_mask = cv2.bitwise_not(self.fissure_mask)

        if not self.run_settings["analyze_sides"]:
            self.ridge_mask = inter_fissure_mask.copy()
            self.side_mask = np.zeros_like(self.fissure_mask)
        else:
            # ── ENSEMBLE MULTI-TRANSFORM RIDGE/SIDE CLASSIFICATION (v17) ──────
            l_chan, _, _ = cv2.split(lab)
            if lateral_gain is not None:
                # Give shaded ridges a slightly stronger lift than the
                # conservative correction used to retain dark grooves.
                ridge_gain = 1 + 1.2 * (lateral_gain - 1)
                l_chan = np.minimum(l_chan * ridge_gain, 255).astype(np.uint8)
            h_img, w_img = self.img.shape[:2]

            def _norm01(arr, mask):
                vals = arr[mask > 0]
                if len(vals) == 0: return np.zeros_like(arr, dtype=np.float32)
                vmin, vmax = float(np.min(vals)), float(np.max(vals))
                if vmax > vmin:
                    return np.clip((arr.astype(np.float32) - vmin) / (vmax - vmin), 0.0, 1.0)
                return np.zeros_like(arr, dtype=np.float32)

            # Score 1: L-channel lightness (bright = ridge)
            score1 = _norm01(l_chan.astype(np.float32), inter_fissure_mask)

            # Score 2: CLAHE-enhanced L (helps low-contrast bark)
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            l_clahe = clahe.apply(l_chan)
            score2 = _norm01(l_clahe.astype(np.float32), inter_fissure_mask)

            # Score 3: Bilateral-filtered grayscale (noise-reduced lightness)
            gray_img = cv2.cvtColor(working_img, cv2.COLOR_BGR2GRAY)
            gray_bil = cv2.bilateralFilter(gray_img, 9, 75, 75)
            if lateral_gain is not None:
                gray_bil = np.minimum(gray_bil * ridge_gain, 255).astype(np.uint8)
            score3 = _norm01(gray_bil.astype(np.float32), inter_fissure_mask)

            # Score 4: EDT from fissure boundary (far from fissure = ridge)
            dist_inter = cv2.distanceTransform(inter_fissure_mask, cv2.DIST_L2, 5)
            score4 = _norm01(dist_inter, inter_fissure_mask)

            # Score 5: Downscale 25% then upscale (removes fine texture, keeps broad structure)
            sf = 0.25
            small_l = cv2.resize(l_chan,
                                  (max(4, int(w_img * sf)), max(4, int(h_img * sf))),
                                  interpolation=cv2.INTER_AREA)
            large_l = cv2.resize(small_l, (w_img, h_img), interpolation=cv2.INTER_LINEAR)
            score5 = _norm01(large_l.astype(np.float32), inter_fissure_mask)

            # Score 6: Local smoothness (low local std = smooth surface = ridge, inverted)
            win = max(5, int(self.current_pxcm * 0.12))
            if win % 2 == 0: win += 1
            l_f32 = l_chan.astype(np.float32) / 255.0
            mean_l  = cv2.blur(l_f32, (win, win))
            mean_sq = cv2.blur(l_f32 * l_f32, (win, win))
            local_var = np.clip(mean_sq - mean_l * mean_l, 0.0, None)
            local_std = np.sqrt(local_var)
            score6 = 1.0 - _norm01(local_std, inter_fissure_mask)

            # Ensemble: EDT gets 1.5x weight (strongest spatial signal)
            ensemble = (score1 + score2 + score3 + score4 * 1.5 + score5 + score6) / 7.5

            valid_ens = ensemble[inter_fissure_mask > 0]
            if len(valid_ens) >= 2:
                crit = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 10, 1.0)
                _, _, centers_ens = cv2.kmeans(
                    np.float32(valid_ens.reshape(-1, 1)), 2, None,
                    crit, 10, cv2.KMEANS_PP_CENTERS)
                threshold_val = float(np.mean(centers_ens))
                ridge_cond = (ensemble >= threshold_val) & (inter_fissure_mask > 0)
            else:
                ridge_cond = inter_fissure_mask > 0

            # --- V26: Side tone constraint ---
            _ridge_pixels_l = l_chan[ridge_cond & (inter_fissure_mask > 0)]
            _side_pixels_l  = l_chan[(~ridge_cond) & (inter_fissure_mask > 0)]
            if len(_ridge_pixels_l) > 0 and len(_side_pixels_l) > 0:
                _ridge_l_mean = float(np.mean(_ridge_pixels_l))
                _side_l_mean  = float(np.mean(_side_pixels_l))
                if _ridge_l_mean < _side_l_mean:
                    ridge_cond = (~ridge_cond) & (inter_fissure_mask > 0)

            ridge_mask_raw = (ridge_cond * 255).astype(np.uint8)

            min_ridge_area = min_area_px * 2.0
            smooth_ridge = self._smooth_and_deisland_mask(
                ridge_mask_raw, min_ridge_area, smooth_radius,
                bounding_mask=inter_fissure_mask)

            # --- V26: Coarse-scale morphological regularisation ---
            _coarse_r = max(3, int(round(self.current_pxcm * 0.30)))
            if _coarse_r % 2 == 0: _coarse_r += 1
            _coarse_elem = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (_coarse_r, _coarse_r))

            _ridge_closed = cv2.morphologyEx(smooth_ridge, cv2.MORPH_CLOSE, _coarse_elem)
            _ridge_opened = cv2.morphologyEx(_ridge_closed, cv2.MORPH_OPEN, _coarse_elem)
            _ridge_coarse = cv2.bitwise_and(_ridge_opened, inter_fissure_mask)

            _min_ridge_blob = max(int(min_area_px * 3), 50)
            _rn, _rl, _rs, _ = cv2.connectedComponentsWithStats(_ridge_coarse, connectivity=8)
            _ridge_clean = np.zeros_like(_ridge_coarse)
            _rkeep = _rs[:, cv2.CC_STAT_AREA] >= _min_ridge_blob
            _rkeep[0] = False
            _ridge_clean[_rkeep[_rl]] = 255

            self.ridge_mask = _ridge_clean
            self.side_mask = cv2.subtract(inter_fissure_mask, self.ridge_mask)

            # Remove small side islands (speckles)
            _min_side_blob = max(int(min_area_px * 2), 30)
            _sn, _sl, _ss, _ = cv2.connectedComponentsWithStats(self.side_mask, connectivity=8)
            _side_clean = np.zeros_like(self.side_mask)
            _skeep = _ss[:, cv2.CC_STAT_AREA] >= _min_side_blob
            _skeep[0] = False
            _side_clean[_skeep[_sl]] = 255
            self.side_mask = _side_clean

            # --- V29: ENFORCE FULL COVERAGE ---
            # No pixel in inter_fissure_mask may remain unclassified.
            # Any pixel that is neither ridge nor side gets assigned to the nearest class.
            _uncovered = cv2.bitwise_and(
                inter_fissure_mask,
                cv2.bitwise_not(cv2.bitwise_or(self.ridge_mask, self.side_mask))
            )
            if np.count_nonzero(_uncovered) > 0:
                # For each uncovered pixel, assign to whichever of ridge/side is nearer
                _dist_to_ridge = cv2.distanceTransform(
                    cv2.bitwise_not(self.ridge_mask), cv2.DIST_L2, 5)
                _dist_to_side = cv2.distanceTransform(
                    cv2.bitwise_not(self.side_mask), cv2.DIST_L2, 5)
                _assign_to_ridge = (_dist_to_ridge <= _dist_to_side) & (_uncovered > 0)
                _assign_to_side  = (_dist_to_ridge >  _dist_to_side) & (_uncovered > 0)
                self.ridge_mask[_assign_to_ridge] = 255
                self.side_mask[_assign_to_side]   = 255

            # --- V29: ENFORCE SIDE BETWEEN FISSURE AND RIDGE ---
            # Fissure and ridge must not be direct neighbours when side analysis is on.
            # Any ridge pixel directly adjacent to fissure is re-assigned to side.
            _dilated_fissure = cv2.dilate(
                self.fissure_mask,
                cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)),
                iterations=1
            )
            _fissure_ridge_contact = cv2.bitwise_and(_dilated_fissure, self.ridge_mask)
            if np.count_nonzero(_fissure_ridge_contact) > 0:
                self.ridge_mask = cv2.bitwise_and(
                    self.ridge_mask, cv2.bitwise_not(_fissure_ridge_contact))
                self.side_mask = cv2.bitwise_or(self.side_mask, _fissure_ridge_contact)

            # Preserve shaded sides cut by the left or right frame.
            _reclassify_side_islands(self.ridge_mask, self.fissure_mask, self.side_mask,
                                     lateral_gain=lateral_gain)

            if cv2.countNonZero(self.fissure_mask) == self.fissure_mask.size:
                self._empty_analysis("mask_saturated")
                return

            # v42: fissure patches that gained a side island get their spine calculated again
            self._refresh_fissure_spines_after_islands(_fissure_mask_before_islands, labels, fissure_src,
                                                       min_area_px, min_len_px, line_thick_px)

        # --- Ridge midline extraction & X-index (v22) ---
        _ridge_skel_img = np.zeros(self.img.shape[:2], dtype=np.uint8)
        _ridge_spines_all = []
        _ridge_v_total = 0
        _ridge_x_total = 0
        _ridge_vx_items = []
        # v47: a ridge spine must never run through fissure. The border smoothing at the end can
        # close thin gaps in a fissure, so the ridge spines are calculated on the ridge area
        # WITHOUT the final fissure footprint; a ridge spine then goes around such a fissure.
        _ridge_for_spines = self.ridge_mask
        if BORDER_SMOOTHING_CM > 0 and self.ridge_mask is not None:
            _fis_fp = self._fissure_footprint(line_thick_px)
            if _fis_fp is not None:
                _ridge_for_spines = self.ridge_mask.copy()
                _ridge_for_spines[_fis_fp] = 0
        if _ridge_for_spines is not None and np.count_nonzero(_ridge_for_spines) > 0:
            _r_num, _r_labels, _r_stats, _ = cv2.connectedComponentsWithStats(
                _ridge_for_spines, connectivity=8)
            for _ri in range(1, _r_num):
                _rx = _r_stats[_ri, cv2.CC_STAT_LEFT]
                _ry = _r_stats[_ri, cv2.CC_STAT_TOP]
                _rw = _r_stats[_ri, cv2.CC_STAT_WIDTH]
                _rh = _r_stats[_ri, cv2.CC_STAT_HEIGHT]
                _ra = _r_stats[_ri, cv2.CC_STAT_AREA]
                if _ra < min_area_px:
                    continue
                _rc = (_r_labels[_ry:_ry+_rh, _rx:_rx+_rw] == _ri).astype(np.uint8) * 255
                # V30: Extract ridge spines strictly within their component mask
                _rc_segs, _, _ = self._extract_patch_spine(_rc, min_len_px, frame_info=(_rx, _ry, self.img.shape[1], self.img.shape[0]))
                _vv, _xx, _recs = self._patch_vx_items(_rc_segs)      # v42: V / X of this ridge patch
                _ridge_v_total += _vv
                _ridge_x_total += _xx
                for _r in _recs:                                       # v46: to picture coordinates
                    _r["points"] = [[_p[0] + float(_rx), _p[1] + float(_ry)] for _p in _r["points"]]
                    _r["arms"] = [[(_p[0] + float(_rx), _p[1] + float(_ry)) for _p in _arm] for _arm in _r["arms"]]
                _ridge_vx_items.extend(_recs)
                for _seg in _rc_segs:
                    _seg_g = _seg + np.array([_rx, _ry], dtype=np.float32)
                    _ridge_spines_all.append(_seg_g)
                    _pts_cv = np.int32([_seg_g])
                    cv2.polylines(_ridge_skel_img, _pts_cv, isClosed=False, color=255, thickness=line_thick_px)
                    self.ridge_spine_pts_list.append(_seg_g)

        self.ridge_skeleton = _ridge_skel_img

        # v42: V-index and X-index for FISSURE spines and for RIDGE spines
        _fiss_v_total = 0
        _fiss_x_total = 0
        _fiss_vx_items = []
        for _segs in self.fissure_spine_pts.values():
            _vv, _xx, _recs = self._patch_vx_items(_segs)
            _fiss_v_total += _vv
            _fiss_x_total += _xx
            _fiss_vx_items.extend(_recs)
        # v46: numbered list of every V and X (shown on the canvas); numbers match the statistics
        self.vx_records = []
        for _cls_name, _items in (("fissure", _fiss_vx_items), ("ridge", _ridge_vx_items)):
            _cnt = {"V": 0, "X": 0}
            for _r in _items:
                _cnt[_r["kind"]] += 1
                _r["id"] = _cnt[_r["kind"]]
                _r["cls"] = _cls_name
                _r["label"] = f"{_cls_name.capitalize()} {_r['kind']} #{_r['id']}"
                self.vx_records.append(_r)
        self._hover_vx = None
        self.v_index_fissure, self.x_index_fissure = _fiss_v_total, _fiss_x_total
        self.v_index_ridge, self.x_index_ridge = _ridge_v_total, _ridge_x_total
        self.v_index = _fiss_v_total + _ridge_v_total      # totals (fissure + ridge)
        self.x_index = _fiss_x_total + _ridge_x_total

        # v45: smooth the class borders (spines and V/X-index above stay exactly as they are)
        if BORDER_SMOOTHING_CM > 0:
            self._smooth_class_borders(line_thick_px)

        self.analysis_status = "ok"
        self._finalize_measurements()

    # --------------------------------------------------------------------------
    # BLOCK 2.6: EXPORT & SAVE FUNCTIONS
    # --------------------------------------------------------------------------
    def _get_default_filename(self, stage_suffix, ext):
        """Return a default filename based on self.path with a suffix and extension."""
        if self.path:
            base_name = os.path.splitext(os.path.basename(self.path))[0]
        else:
            base_name = "bark_analysis"
        return f"{base_name}_{stage_suffix}.{ext}"

    def export_csv_results(self, out_path=None):
        """v49: with out_path the CSV is written there without any dialog (batch analysis)."""
        if out_path is None and self.batch_state == "running":
            messagebox.showinfo("Batch analysis", "A batch analysis is running.\n\nClick 'Stop batch analysis' first.")
            return False
        if self.analysis_status == "not_run":
            if out_path is None:
                messagebox.showwarning("Warning", "No analysis data available to export.")
            else:
                self._batch_last_error = "no completed analysis"
            return False

        if out_path is None:
            default_name = self._get_default_filename("results", "csv")
            p = filedialog.asksaveasfilename(
                title="Export single-row CSV",
                initialfile=default_name,
                defaultextension=".csv",
                filetypes=[("CSV file", "*.csv"), ("All Files", "*.*")]
            )
            if not p: return False
        else:
            p = out_path

        try:
            row = self._result_row()
            # Preserve precision throughout the analysis. Only the CSV is formatted.
            def formatted(value):
                if isinstance(value, (float, np.floating)):
                    return format(value, ".12g") if np.isfinite(value) else ""
                return value
            tmp = str(p) + ".part"
            try:
                with open(tmp, "w", newline="", encoding="utf-8") as f:
                    writer = csv.writer(f)
                    writer.writerow(row.keys())
                    writer.writerow([formatted(v) for v in row.values()])
                os.replace(tmp, p)
            finally:
                if os.path.exists(tmp):
                    os.remove(tmp)

            if out_path is None:
                messagebox.showinfo("Export Successful", f"CSV exported successfully:\n{os.path.basename(p)}")
                self.set_status(f"CSV exported: {os.path.basename(p)}")
            return True
        except Exception as e:
            if out_path is None:
                messagebox.showerror("Export Error", f"Failed to export CSV:\n{str(e)}")
            else:
                self._batch_last_error = str(e)
            return False

    def merge_csv_files(self):
        files = filedialog.askopenfilenames(
            title="Select CSV files to merge",
            filetypes=[("CSV file", "*.csv"), ("All Files", "*.*")]
        )
        if not files: return

        out_p = filedialog.asksaveasfilename(
            title="Save Merged CSV",
            defaultextension=".csv",
            filetypes=[("CSV file", "*.csv"), ("All Files", "*.*")]
        )
        if not out_p: return

        try:
            # A v50 file does not have the same schema. Never shift values silently.
            columns, combined = None, []
            for path in files:
                with open(path, newline="", encoding="utf-8-sig") as src:
                    reader = csv.DictReader(src)
                    header = reader.fieldnames or []
                    if not header or len(header) != len(set(header)):
                        raise ValueError(f"Missing or duplicate column names in {os.path.basename(path)}")
                    if columns is None:
                        columns = header
                    if set(header) != set(columns):
                        raise ValueError("CSV columns differ. Merge files from the same analyzer version.")
                    for row in reader:
                        if None in row or None in row.values():
                            raise ValueError(f"Invalid CSV row in {os.path.basename(path)}")
                        combined.append(row)
            with open(out_p, "w", newline="", encoding="utf-8") as out_f:
                writer = csv.DictWriter(out_f, fieldnames=columns)
                writer.writeheader()
                writer.writerows(combined)
            messagebox.showinfo("Merge Successful", f"{len(files)} CSV file(s) merged successfully!\nSaved to: {os.path.basename(out_p)}")
            self.set_status(f"{len(files)} CSV files merged successfully.")
        except Exception as e:
            messagebox.showerror("Merge Error", f"Failed to merge CSV files:\n{str(e)}")

    @staticmethod
    def _json_default(o):
        """v50: numpy numbers / arrays are written as normal numbers / lists."""
        if isinstance(o, np.generic):
            return o.item()
        if isinstance(o, np.ndarray):
            return o.tolist()
        raise TypeError(f"Object of type {type(o).__name__} is not JSON serializable")

    def save_bark_session(self, out_path=None):
        """Save full analysis session to a .bark file (ZIP-based archive).
        v49: with out_path the file is written there without any dialog (batch analysis)."""
        if out_path is None and self.batch_state == "running":
            messagebox.showinfo("Batch analysis", "A batch analysis is running.\n\nClick 'Stop batch analysis' first.")
            return False
        if self.img is None:
            if out_path is None:
                messagebox.showwarning("Warning", "No image loaded to save.")
            else:
                self._batch_last_error = "no image loaded"
            return False

        if out_path is None:
            default_name = self._get_default_filename("session", "bark")
            p = filedialog.asksaveasfilename(
                title="Save .bark session",
                initialfile=default_name,
                defaultextension=".bark",
                filetypes=[("Bark Session", "*.bark"), ("All Files", "*.*")]
            )
            if not p: return False
        else:
            p = out_path

        tmp_p = p + ".part"       # v50: written under a temporary name, so a failed save never leaves a broken .bark
        try:
            with zipfile.ZipFile(tmp_p, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
                # Main image
                _, img_buf = cv2.imencode('.png', self.img)
                zf.writestr("image.png", img_buf.tobytes())

                # Masks (only if present)
                for fname, mdata in [
                    ("fissure_mask.png", self.fissure_mask),
                    ("ridge_mask.png",   self.ridge_mask),
                    ("side_mask.png",    self.side_mask),
                    ("skeleton.png",     self.fissure_skeleton),
                ]:
                    if mdata is not None:
                        _, mbuf = cv2.imencode('.png', mdata)
                        zf.writestr(fname, mbuf.tobytes())

                cfg = self.run_settings or self._settings_from_panel()
                overlays = getattr(self, "overlay_snapshot", None) or self._overlay_settings()
                session = {
                    "version": APP_VERSION, "source_version": self.source_version,
                    "analysis_status": self.analysis_status,
                    "current_pxcm": self.current_pxcm, "original_path": self.path or "",
                    **cfg, **overlays,
                    "fissure_metrics": self.fissure_metrics,
                    "fissure_depths": {str(k): v for k, v in self.fissure_depths.items()},
                    "fissure_depth_records": self.fissure_depth_records,
                    "excluded_depth_records": self.excluded_depth_records,
                    "next_depth_id": self._next_depth_id,
                    "x_index": self.x_index, "v_index": self.v_index,
                    "v_index_fissure": self.v_index_fissure, "x_index_fissure": self.x_index_fissure,
                    "v_index_ridge": self.v_index_ridge, "x_index_ridge": self.x_index_ridge,
                    "estimated_3d_side_area_cm2": self.estimated_3d_side_area_cm2,
                    "extra_metadata": self.extra_metadata,
                    "fissure_spine_pts": {str(k): v for k, v in self.fissure_spine_pts.items()},
                    "reddish_brown_detected": self.reddish_brown_detected,
                    "rugosity_index": self.rugosity_index, "depth_to_width_ratio": self.depth_to_width_ratio,
                    "fissure_orientation_vector": self.fissure_orientation_vector,
                    "ridge_spine_pts": self.ridge_spine_pts_list, "vx_records": self.vx_records,
                    "fissure_pattern": self.fissure_pattern,
                    "method": dict(spine_sample_step_cm=self.SPINE_SAMPLE_STEP_CM,
                                   direction_window_cm=self.SPINE_DIRECTION_WINDOW_CM,
                                   pattern_r2_min=self.PATTERN_R2_MIN, pattern_r4_min=self.PATTERN_R4_MIN,
                                   vertical_tolerance_deg=self.PATTERN_VERTICAL_TOL_DEG,
                                   grid_tolerance_deg=self.PATTERN_GRID_TOL_DEG,
                                   x_tolerance_cm=SPINE_X_TOLERANCE_CM, v_excludes_x=SPINE_V_EXCLUDES_X,
                                   border_smoothing_cm=BORDER_SMOOTHING_CM),
                    "summary": self._result_row() if self.analysis_status != "not_run" else {},
                }

                zf.writestr("session.json",
                            json.dumps(session, indent=2, ensure_ascii=False, default=self._json_default))

            os.replace(tmp_p, p)
            if out_path is None:
                messagebox.showinfo("Save Successful",
                                    f".bark session saved:\n{os.path.basename(p)}")
                self.set_status(f".bark session saved: {os.path.basename(p)}")
            return True
        except Exception as e:
            try:
                if os.path.exists(tmp_p):
                    os.remove(tmp_p)
            except Exception:
                pass
            if out_path is None:
                messagebox.showerror("Save Error",
                                     f"Failed to save .bark session:\n{str(e)}")
            else:
                self._batch_last_error = str(e)
            return False

    def load_bark_session(self):
        """Load a .bark session file and restore the full analysis state."""
        if not self._batch_leave_ok(): return
        p = filedialog.askopenfilename(
            title="Open .bark Session",
            filetypes=[("Bark Session", "*.bark"), ("All Files", "*.*")]
        )
        if not p: return

        try:
            with zipfile.ZipFile(p, 'r') as zf:
                namelist = zf.namelist()

                # Main image
                img_bytes = np.frombuffer(zf.read("image.png"), dtype=np.uint8)
                img = cv2.imdecode(img_bytes, cv2.IMREAD_COLOR)
                if img is None:
                    messagebox.showerror("Error",
                                         "Could not decode image from .bark file.")
                    return

                def _load_mask(fname):
                    if fname in namelist:
                        buf = np.frombuffer(zf.read(fname), dtype=np.uint8)
                        return cv2.imdecode(buf, cv2.IMREAD_GRAYSCALE)
                    return None

                fissure_mask = _load_mask("fissure_mask.png")
                ridge_mask   = _load_mask("ridge_mask.png")
                side_mask    = _load_mask("side_mask.png")
                skeleton     = _load_mask("skeleton.png")

                session = json.loads(zf.read("session.json").decode("utf-8"))

            # ── Restore analysis state ──────────────────────────────────────
            self._reset_measurements()
            self.path         = session.get("original_path") or p
            self.img          = img
            self.raw_img      = img.copy()
            self.undo_img     = None
            self.undo_raw_img = None

            self.current_pxcm = session.get("current_pxcm")
            if self.current_pxcm is not None and (not np.isfinite(self.current_pxcm) or self.current_pxcm <= 0):
                self.current_pxcm = None
            self.fissure_metrics         = session.get("fissure_metrics", [])
            self.fissure_depths          = {int(k): v for k, v in session.get("fissure_depths", {}).items()}
            self.fissure_depth_records   = session.get("fissure_depth_records", [])
            self.x_index                 = session.get("x_index", 0)
            # CHANGE 8: restore v_index
            self.v_index                 = session.get("v_index", 0)
            self.v_index_fissure         = session.get("v_index_fissure", 0)
            self.x_index_fissure         = session.get("x_index_fissure", 0)
            self.v_index_ridge           = session.get("v_index_ridge", 0)
            self.x_index_ridge           = session.get("x_index_ridge", 0)
            self.fissure_tone_var.set(session.get("fissure_tone", ""))
            self.extra_metadata = dict.fromkeys(("ID", "Species", "Circumference_cm", "DBH_cm",
                                                  "Bark_thickness_mm", "Orientation", "Comment"), "")
            self.extra_metadata.update(session.get("extra_metadata") or {})
            tag = session.get("version", "unknown")
            self.source_version = session.get("source_version", f"legacy (file tag {tag})")
            self._next_depth_id = int(session.get("next_depth_id", 1))
            self.excluded_depth_records = list(session.get("excluded_depth_records", []))
            if not self.fissure_depth_records and self.fissure_depths:
                self.fissure_depth_records = [dict(id=k, depth_cm=v) for k,v in self.fissure_depths.items()]
            _raw_spts = session.get("fissure_spine_pts", {})
            self.fissure_spine_pts = {
                int(k): [[(float(pt[0]), float(pt[1])) for pt in seg] for seg in v]
                for k, v in _raw_spts.items()
            }
            self.vx_records = session.get("vx_records", [])      # v46
            self._hover_vx = None
            _raw_rpts = session.get("ridge_spine_pts", [])
            self.ridge_spine_pts_list = [np.array(seg, dtype=np.float32) for seg in _raw_rpts]
            if self.ridge_spine_pts_list:
                line_thick_px = max(2, int(round(self.current_pxcm * 0.07))) if self.current_pxcm else 2
                self.ridge_skeleton = np.zeros(self.img.shape[:2], dtype=np.uint8)
                for _seg in self.ridge_spine_pts_list:
                    _pts_cv = np.int32([_seg])
                    cv2.polylines(self.ridge_skeleton, _pts_cv, isClosed=False, color=255, thickness=line_thick_px)
            else:
                self.ridge_skeleton = None
            self.reddish_brown_detected = session.get("reddish_brown_detected", False)
            self.fissure_mask    = fissure_mask
            self.ridge_mask      = ridge_mask
            self.side_mask       = side_mask
            self.fissure_skeleton = skeleton
            self.width_map       = None

            self.analyze_sides_var.set(session.get("analyze_sides", False))
            if "slider_kernel" in session: self.kernel_slider.set(session["slider_kernel"])
            if "slider_area"   in session: self.area_slider.set(session["slider_area"])
            if "slider_width"  in session: self.width_slider.set(session["slider_width"])
            self.show_mask_var.set(session.get("show_mask",  True))
            self.show_ridge_var.set(session.get("show_ridge", True))
            self.show_side_var.set(session.get("show_side",  True))
            self.show_spine_var.set(session.get("show_spine", True))

            self.lines        = []
            self.current_line = None
            self.mode         = None

            self.show_ridge_spine_var.set(session.get("show_ridge_spine", True))
            self.show_vx_var.set(session.get("show_vx", False))
            self.run_settings = self._settings_from_panel()
            status = session.get("analysis_status")
            if status is None:
                # Earlier versions did not distinguish an analysed zero from a QC failure.
                if self.fissure_mask is None:
                    status = "not_run"
                elif self._too_little_contrast(self.img):
                    status = "low_contrast"
                elif np.all(self.fissure_mask):
                    status = "mask_saturated"
                elif np.any(self.fissure_mask):
                    status = "ok"
                else:
                    status = "zero_detected" if not self.fissure_metrics else "incomplete"
            if self.current_pxcm is None:
                status = "not_run"
                self._reset_measurements()
            if status not in self.QC_MESSAGES:
                status = "incomplete"
            if status in ("ok", "zero_detected"):
                if not self.current_pxcm or self.current_pxcm <= 0 or self.fissure_mask is None:
                    status = "incomplete"
                elif status == "ok" and (not self.fissure_metrics or not self.fissure_spine_pts):
                    status = "incomplete"
            self.analysis_status = status
            if status == "ok":
                if self.side_mask is None:
                    self.side_mask = np.zeros_like(self.fissure_mask)
                if self.ridge_mask is None:
                    self.ridge_mask = cv2.bitwise_not(cv2.bitwise_or(self.fissure_mask, self.side_mask))
                self._finalize_measurements()
            elif status != "not_run":
                # Never reuse stale widths/IDs or non-finite summary values.
                source = self.source_version
                rejected = self.excluded_depth_records + [
                    {"raw": rec, "reason": "No measured network"} for rec in self.fissure_depth_records]
                self._empty_analysis(status)
                self.excluded_depth_records = rejected
                self.source_version = source
            else:
                self.run_settings = {}

            self.clear_canvas_btn.config(state=tk.NORMAL)
            if self.current_pxcm and self.fissure_tone_var.get() in self.BATCH_TONES:
                self.detect_btn.config(state=tk.NORMAL)
            else:
                self.detect_btn.config(state=tk.DISABLED)
            self.crop_interactive_btn.config(state=tk.NORMAL)
            self.crop_margins_btn.config(state=tk.NORMAL)
            self.undo_crop_btn.config(state=tk.DISABLED)
            self.save_bark_btn.config(state=tk.NORMAL)
            self.export_canvas_btn.config(state=tk.NORMAL)
            self.update_rectification_ui_state()

            self.reset_view()
            self.update_calstatus()
            self._show_result()
            self.set_status(f"Session loaded: {os.path.basename(p)}\n" + self.QC_MESSAGES[self.analysis_status]
                            + (f"\nExcluded depth records: {len(self.excluded_depth_records)}"
                               if self.excluded_depth_records else ""))

        except Exception as e:
            messagebox.showerror("Load Error",
                                 f"Failed to load .bark session:\n{str(e)}")


if __name__ == "__main__":
    root = tk.Tk()
    app = BarkMicroquadratAnalyzer(root)
    root.mainloop()
