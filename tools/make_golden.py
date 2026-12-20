"""
tools/make_golden.py — Generate golden reference JSONs from Python v50 without GUI.

Extracts the reference spine constants and functions from
`microquadrat_analyzer_-_ridge_detection_v50.py` using `ast` so no tkinter window
is created, sets `SPINE_MAX_BRANCHES = 0` for W3 comparison (no exits/branches),
and writes expected outputs to `tests/golden/*.json`.
"""

import ast
import heapq
import json
import os
import sys

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V50_PATH = os.path.join(ROOT, "microquadrat_analyzer_-_ridge_detection_v50.py")
OUT_DIR = os.path.join(ROOT, "tests", "golden")


def load_v50_reference():
    with open(V50_PATH, "r", encoding="utf-8") as f:
        src = f.read()

    tree = ast.parse(src, filename=V50_PATH)

    wanted_assigns = {
        "SPINE_MAX_BRANCHES",
        "SPINE_BRANCH_ELONGATION",
        "SPINE_BRANCH_SEARCH_PIXELS",
        "SPINE_CENTER_POWER",
        "SPINE_FRAME_TOL_PX",
        "SPINE_FRAME_HUG_RATIO",
        "SPINE_FRAME_EXIT_MIN_CM",
        "SPINE_MAX_FRAME_ARMS",
        "SPINE_X_TOLERANCE_CM",
        "SPINE_V_EXCLUDES_X",
        "SPINE_JUNCTION_MERGE_CM",
        "SPINE_VX_SHOW_RADIUS_CM",
        "BORDER_SMOOTHING_CM",
        "_N8",
        "_INF",
    }
    wanted_funcs = {
        "_spine_dijkstra",
        "_spine_sweep",
        "_spine_trace",
        "_spine_farthest",
        "_spine_frame_runs",
        "_spine_dt",
        "_spine_snap_to_frame",
    }

    mod_body = []
    class_methods = {}

    for node in tree.body:
        if isinstance(node, ast.Assign):
            for tgt in node.targets:
                if isinstance(tgt, ast.Name) and tgt.id in wanted_assigns:
                    mod_body.append(node)
                    break
        elif isinstance(node, ast.FunctionDef) and node.name in wanted_funcs:
            mod_body.append(node)
        elif isinstance(node, ast.ClassDef):
            for item in node.body:
                if isinstance(item, ast.FunctionDef) and item.name in {
                    "_is_line_in_mask",
                    "_extract_patch_spine",
                }:
                    class_methods[item.name] = item

    ns = {"np": np, "cv2": cv2, "heapq": heapq}
    exec(compile(ast.Module(body=mod_body, type_ignores=[]), V50_PATH, "exec"), ns)

    # Compile _is_line_in_mask and _extract_patch_spine on a dummy class
    cls_ns = dict(ns)
    exec(
        compile(
            ast.Module(
                body=[class_methods["_is_line_in_mask"], class_methods["_extract_patch_spine"]],
                type_ignores=[],
            ),
            V50_PATH,
            "exec",
        ),
        cls_ns,
    )

    class DummyApp:
        current_pxcm = 30.0
        _is_line_in_mask = staticmethod(cls_ns["_is_line_in_mask"])
        _extract_patch_spine = cls_ns["_extract_patch_spine"]

    # For W3 comparison: SPINE_MAX_BRANCHES = 0 skips block 3b (exits) and block 4 (branches)
    ns["SPINE_MAX_BRANCHES"] = 0
    cls_ns["SPINE_MAX_BRANCHES"] = 0
    return ns, DummyApp()


def build_test_cases():
    cases = []

    # 1. Straight bar
    m = np.zeros((40, 80), dtype=np.uint8)
    m[15:25, 10:70] = 255
    cases.append(("straight_bar", m, 6, (20, 20, 200, 200)))

    # 2. Curved bar
    m = np.zeros((60, 80), dtype=np.uint8)
    for x in range(8, 72):
        cy = int(round(30 + 14 * np.sin((x - 8) / 64.0 * np.pi)))
        cv2.circle(m, (x, cy), 4, 255, -1)
    cases.append(("curved_bar", m, 6, (20, 20, 200, 200)))

    # 3. Wide blob
    m = np.zeros((60, 80), dtype=np.uint8)
    cv2.ellipse(m, (40, 30), (26, 16), 15, 0, 360, 255, -1)
    cases.append(("wide_blob", m, 6, (20, 20, 200, 200)))

    # 4. Thick V shape
    m = np.zeros((70, 70), dtype=np.uint8)
    cv2.line(m, (12, 12), (35, 58), 255, thickness=9)
    cv2.line(m, (58, 12), (35, 58), 255, thickness=9)
    cases.append(("thick_v_shape", m, 6, (20, 20, 200, 200)))

    # 5. Ring-like shape
    m = np.zeros((70, 70), dtype=np.uint8)
    cv2.circle(m, (35, 35), 24, 255, thickness=7)
    cases.append(("ring_like", m, 6, (20, 20, 200, 200)))

    # 6. Thin patch with a 1px gap (disconnected component test / thin neck)
    m = np.zeros((50, 80), dtype=np.uint8)
    m[20:26, 8:38] = 255
    m[20:26, 40:72] = 255
    m[22:24, 38:40] = 255  # 2px thin bridge so it's 1 component with thin neck
    cases.append(("thin_with_gap", m, 6, (20, 20, 200, 200)))

    # 7. Bar touching the left frame (x0 = 0)
    m = np.zeros((40, 70), dtype=np.uint8)
    m[14:26, 0:55] = 255
    cases.append(("touch_left_frame", m, 6, (0, 30, 200, 200)))

    # 8. Bar leaving through the top frame (y0 = 0)
    m = np.zeros((60, 40), dtype=np.uint8)
    m[0:48, 14:26] = 255
    cases.append(("leave_top_frame", m, 6, (30, 0, 200, 200)))

    # 9. Bar lying along the bottom frame (hug case: contact=70, depth=6 -> ratio ~11.6 >= 2.5)
    m = np.zeros((30, 80), dtype=np.uint8)
    m[24:30, 5:75] = 255
    cases.append(("hug_bottom_frame", m, 6, (20, 170, 200, 200)))

    # 10. Patch in a corner touching two sides (left + top, x0=0, y0=0)
    m = np.zeros((50, 50), dtype=np.uint8)
    cv2.line(m, (0, 20), (35, 35), 255, thickness=9)
    cv2.line(m, (20, 0), (35, 35), 255, thickness=9)
    m[0:10, 0:10] = 255
    cases.append(("corner_two_sides", m, 6, (0, 0, 200, 200)))

    # 11. Patch touching three sides (left, top, right: x0=0, w=200=fW, y0=0)
    m = np.zeros((50, 200), dtype=np.uint8)
    m[0:12, 0:200] = 255
    m[12:42, 90:110] = 255
    cases.append(("touch_three_sides", m, 6, (0, 0, 200, 200)))

    # 12. Random noisy blob (fixed random seed)
    rng = np.random.default_rng(12345)
    m = np.zeros((60, 80), dtype=np.uint8)
    cv2.ellipse(m, (40, 30), (24, 14), -20, 0, 360, 255, -1)
    noise = rng.random((60, 80))
    # Keep 1 connected component by eroding/dilating or adding border noise
    m[(noise > 0.85) & (cv2.dilate(m, np.ones((3, 3), np.uint8)) > 0)] = 255
    m[(noise < 0.08) & (cv2.erode(m, np.ones((5, 5), np.uint8)) == 0)] = 0
    # Keep largest component
    n_lbl, lbl, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    best_i = 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))
    m = np.where(lbl == best_i, np.uint8(255), np.uint8(0))
    cases.append(("random_noisy_blob", m, 6, (20, 20, 200, 200)))

    return cases


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    ns, app = load_v50_reference()

    _spine_dijkstra = ns["_spine_dijkstra"]
    _spine_sweep = ns["_spine_sweep"]
    _spine_trace = ns["_spine_trace"]
    _spine_farthest = ns["_spine_farthest"]
    _spine_frame_runs = ns["_spine_frame_runs"]
    _spine_dt = ns["_spine_dt"]
    _spine_snap_to_frame = ns["_spine_snap_to_frame"]
    tol = int(ns["SPINE_FRAME_TOL_PX"])
    center_power = float(ns["SPINE_CENTER_POWER"])

    cases = build_test_cases()
    for name, comp_crop, min_len_px, frame_info in cases:
        h, w = comp_crop.shape
        mask = (comp_crop > 0).astype(np.uint8)
        ys, xs = np.where(mask > 0)

        fx0, fy0, fW, fH = frame_info
        flags = [fx0 <= tol, fy0 <= tol, fx0 + w >= fW - tol, fy0 + h >= fH - tol]
        runs_all = _spine_frame_runs(mask, flags, tol)
        sides = ("L", "T", "R", "B")
        open_flags = [
            bool(flags[i]) and not any(r["hug"] and r["side"] == sides[i] for r in runs_all)
            for i in range(4)
        ]
        runs = [r for r in runs_all if not r["hug"]]

        dt = _spine_dt(mask, open_flags)
        centre_cost = 1.0 / (dt + 0.5) ** center_power
        centre_cost = 0.02 + centre_cost / centre_cost.max()

        seed = (int(xs[len(xs) // 2]), int(ys[len(ys) // 2]))
        d0 = _spine_sweep(mask, [seed])
        tip_a, _ = _spine_farthest(d0, w)
        d_a = _spine_sweep(mask, [tip_a])
        tip_b, geo_len = _spine_farthest(d_a, w)

        end_a, end_b = tip_a, tip_b
        run_a = _spine_snap_to_frame(tip_a, runs, w, h, tol)
        run_b = _spine_snap_to_frame(tip_b, runs, w, h, tol)
        if not (run_a is not None and run_b is not None and run_a is run_b):
            if run_a is not None:
                end_a = run_a["center"]
            if run_b is not None:
                end_b = run_b["center"]
            raw_sep = float(np.hypot(tip_a[0] - tip_b[0], tip_a[1] - tip_b[1]))
            new_sep = float(np.hypot(end_a[0] - end_b[0], end_a[1] - end_b[1]))
            if new_sep < max(min_len_px, 0.5 * raw_sep):
                end_a, end_b = tip_a, tip_b

        d_dijk, par = _spine_dijkstra(mask, centre_cost, [end_a], target=end_b)
        dijk_path = _spine_trace(par, w, end_b)

        segs, angle_deg, aspect_ratio = app._extract_patch_spine(comp_crop, min_len_px, frame_info=frame_info)

        def _clean_dist(arr):
            return [None if not np.isfinite(v) else float(v) for v in arr]

        payload = {
            "name": name,
            "w": int(w),
            "h": int(h),
            "min_len_px": int(min_len_px),
            "frame_info": list(frame_info),
            "mask": comp_crop.ravel().tolist(),
            "w1": {
                "seed": list(seed),
                "sweep0": _clean_dist(d0),
                "tip_a": [int(v) for v in tip_a],
                "sweep_a": _clean_dist(d_a),
                "tip_b": [int(v) for v in tip_b],
                "geo_len": float(geo_len),
                "dt": dt.ravel().tolist(),
                "end_a": [int(v) for v in end_a],
                "end_b": [int(v) for v in end_b],
                "dijkstra_dist_at_end_b": float(d_dijk[end_b[1] * w + end_b[0]]),
                "dijkstra_path": [[int(pt[0]), int(pt[1])] for pt in dijk_path],
            },
            "w2": {
                "flags": flags,
                "open_flags": open_flags,
                "runs_all": [
                    {
                        "side": r["side"],
                        "a": int(r["a"]),
                        "b": int(r["b"]),
                        "center": [int(c) for c in r["center"]],
                        "pixels": [[int(p[0]), int(p[1])] for p in r["pixels"]],
                        "hug": bool(r["hug"]),
                    }
                    for r in runs_all
                ],
                "snap_a": None if run_a is None else {"side": run_a["side"], "a": int(run_a["a"]), "b": int(run_a["b"]), "center": [int(c) for c in run_a["center"]]},
                "snap_b": None if run_b is None else {"side": run_b["side"], "a": int(run_b["a"]), "b": int(run_b["b"]), "center": [int(c) for c in run_b["center"]]},
            },
            "w3": {
                "segments": [[[float(p[0]), float(p[1])] for p in s] for s in segs],
                "angle_deg": float(angle_deg),
                "aspect_ratio": float(aspect_ratio),
            },
        }

        out_path = os.path.join(OUT_DIR, f"{name}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f)
        print(f"Wrote {name}.json ({w}x{h}, fg={len(xs)}, segs={len(segs)}, runs={len(runs_all)})")


if __name__ == "__main__":
    main()
