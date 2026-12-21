"""
tools/make_golden_stage2.py — Generate Stage 2 (W4, W5, W6, W7a) golden JSONs from Python v50.

Extracts the reference functions from `microquadrat_analyzer_-_ridge_detection_v50.py`
using `ast` (no GUI) and records the exact setting values used per case.
"""

import ast
import heapq
import json
import os

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V50_PATH = os.path.join(ROOT, "microquadrat_analyzer_-_ridge_detection_v50.py")
OUT_DIR = os.path.join(ROOT, "tests", "golden_stage2")


def load_v50_stage2_reference():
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
        "_reclassify_side_islands",
        "_nearest_on_polyline",
        "_spine_junctions",
        "_v_x_items",
        "_count_v_x",
        "_spine_arms_near",
    }
    wanted_methods = {
        "_is_line_in_mask",
        "_extract_patch_spine",
        "_top_area_mask",
        "_fissure_footprint",
        "_smooth_class_borders",
        "_patch_vx_items",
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
                if isinstance(item, ast.FunctionDef) and item.name in wanted_methods:
                    class_methods[item.name] = item

    ns = {"np": np, "cv2": cv2, "heapq": heapq}
    exec(compile(ast.Module(body=mod_body, type_ignores=[]), V50_PATH, "exec"), ns)

    cls_body = [class_methods[m] for m in wanted_methods if m in class_methods]
    exec(compile(ast.Module(body=cls_body, type_ignores=[]), V50_PATH, "exec"), ns)

    class DummyApp:
        current_pxcm = 30.0
        _is_line_in_mask = staticmethod(ns["_is_line_in_mask"])
        _extract_patch_spine = ns["_extract_patch_spine"]
        _top_area_mask = staticmethod(ns["_top_area_mask"])
        _fissure_footprint = ns["_fissure_footprint"]
        _smooth_class_borders = ns["_smooth_class_borders"]
        _patch_vx_items = ns["_patch_vx_items"]

    return ns, DummyApp


DEFAULT_SETTINGS = {
    "SPINE_MAX_BRANCHES": 3,
    "SPINE_BRANCH_ELONGATION": 2.0,
    "SPINE_BRANCH_SEARCH_PIXELS": 10000,
    "SPINE_CENTER_POWER": 2.0,
    "SPINE_FRAME_TOL_PX": 4,
    "SPINE_FRAME_HUG_RATIO": 2.5,
    "SPINE_FRAME_EXIT_MIN_CM": 0.3,
    "SPINE_MAX_FRAME_ARMS": 12,
    "SPINE_X_TOLERANCE_CM": 0.5,
    "SPINE_V_EXCLUDES_X": True,
    "SPINE_JUNCTION_MERGE_CM": 0.1,
    "SPINE_VX_SHOW_RADIUS_CM": 0.5,
    "BORDER_SMOOTHING_CM": 0.15,
}


def apply_settings(ns, overrides):
    merged = dict(DEFAULT_SETTINGS)
    merged.update(overrides)
    for k, v in merged.items():
        ns[k] = v
    return merged


def build_w4_cases():
    cases = []

    # 1. M-shaped patch with 3 arms leaving through the top frame (y0 = 0)
    m = np.zeros((60, 90), dtype=np.uint8)
    m[38:50, 10:80] = 255  # bottom bar
    m[0:40, 10:22] = 255   # left arm (width 12 >= 9)
    m[0:40, 39:51] = 255   # middle arm (width 12 >= 9)
    m[0:40, 68:80] = 255   # right arm (width 12 >= 9)
    cases.append(("w4_m_top_3arms", m, 6, (10, 0, 200, 200), 30.0, {}))
    cases.append(("w4_m_top_3arms_exit0", m, 6, (10, 0, 200, 200), 30.0, {"SPINE_FRAME_EXIT_MIN_CM": 0.0}))

    # 2. Patch with one wide short exit
    m = np.zeros((60, 90), dtype=np.uint8)
    m[28:42, 10:80] = 255
    m[0:28, 35:55] = 255   # width 20 >= 9
    cases.append(("w4_wide_short_exit", m, 6, (10, 0, 200, 200), 30.0, {}))

    # 3. Patch with an exit smaller than the minimum (width 5 < 9 -> no exit)
    m = np.zeros((60, 90), dtype=np.uint8)
    m[30:42, 10:80] = 255
    m[0:30, 42:47] = 255   # width 5 < 9
    cases.append(("w4_small_exit_below_min", m, 6, (10, 0, 200, 200), 30.0, {}))

    # 4. Exit where a free spine end is within 4 px (extension)
    m = np.zeros((40, 90), dtype=np.uint8)
    m[8:16, 10:80] = 255   # tip_b near (79, 12), free end (y=8..15 > tol=4)
    m[0:8, 66:77] = 255    # top exit width 11 >= 9, near free end (79, 12)
    cases.append(("w4_extend_free_end", m, 6, (10, 0, 200, 200), 30.0, {}))

    # 5. Exit where free end is NOT within 4 px (new branch)
    m = np.zeros((50, 90), dtype=np.uint8)
    m[26:36, 10:80] = 255
    m[0:26, 40:52] = 255   # exit in middle, far from both tips
    cases.append(("w4_new_branch_exit", m, 6, (10, 0, 200, 200), 30.0, {}))

    # 6. More than SPINE_MAX_FRAME_ARMS exits using small override (e.g. 2)
    m = np.zeros((60, 130), dtype=np.uint8)
    m[38:50, 8:122] = 255
    for x0 in (8, 34, 60, 86, 110):
        m[0:40, x0:x0 + 11] = 255
    cases.append(("w4_max_arms_override", m, 6, (10, 0, 200, 200), 30.0, {"SPINE_MAX_FRAME_ARMS": 2}))

    # 7. Exits on two different sides (left x0=0, top y0=0)
    m = np.zeros((70, 80), dtype=np.uint8)
    m[30:42, 0:68] = 255   # leaves left frame
    m[0:32, 34:46] = 255   # leaves top frame
    m[10:60, 56:68] = 255  # vertical bar on right
    cases.append(("w4_two_sides", m, 6, (0, 0, 200, 200), 30.0, {}))
    cases.append(("w4_two_sides_exit0", m, 6, (0, 0, 200, 200), 30.0, {"SPINE_FRAME_EXIT_MIN_CM": 0.0}))

    return cases


def build_w5_cases():
    cases = []

    # Y shape
    m_y = np.zeros((100, 100), dtype=np.uint8)
    cv2.line(m_y, (50, 90), (50, 50), 255, thickness=8)
    cv2.line(m_y, (50, 50), (20, 15), 255, thickness=8)
    cv2.line(m_y, (50, 50), (80, 15), 255, thickness=8)

    # V shape
    m_v = np.zeros((90, 90), dtype=np.uint8)
    cv2.line(m_v, (15, 15), (45, 75), 255, thickness=8)
    cv2.line(m_v, (75, 15), (45, 75), 255, thickness=8)

    # Inverted V (^) shape
    m_inv_v = np.zeros((90, 90), dtype=np.uint8)
    cv2.line(m_inv_v, (15, 75), (45, 15), 255, thickness=8)
    cv2.line(m_inv_v, (75, 75), (45, 15), 255, thickness=8)

    # X shape
    m_x = np.zeros((100, 100), dtype=np.uint8)
    cv2.line(m_x, (15, 15), (85, 85), 255, thickness=8)
    cv2.line(m_x, (85, 15), (15, 85), 255, thickness=8)

    # + shape
    m_plus = np.zeros((100, 100), dtype=np.uint8)
    cv2.line(m_plus, (50, 12), (50, 88), 255, thickness=8)
    cv2.line(m_plus, (12, 50), (88, 50), 255, thickness=8)

    for label, img in [
        ("y_shape", m_y),
        ("v_shape", m_v),
        ("inv_v_shape", m_inv_v),
        ("x_shape", m_x),
        ("plus_shape", m_plus),
    ]:
        cases.append((f"w5_{label}_exit0", img, 6, (20, 20, 300, 300), 30.0, {"SPINE_FRAME_EXIT_MIN_CM": 0.0}))
        cases.append((f"w5_{label}_default", img, 6, (20, 20, 300, 300), 30.0, {}))

    # Bar with a small bump (no branch expected)
    m_bump = np.zeros((60, 100), dtype=np.uint8)
    m_bump[26:34, 10:90] = 255
    m_bump[21:26, 46:54] = 255
    cases.append(("w5_bar_small_bump", m_bump, 6, (20, 20, 300, 300), 30.0, {}))

    # Wide blob (no branch expected)
    m_blob = np.zeros((80, 100), dtype=np.uint8)
    cv2.ellipse(m_blob, (50, 40), (35, 22), 10, 0, 360, 255, -1)
    cases.append(("w5_wide_blob", m_blob, 6, (20, 20, 300, 300), 30.0, {}))

    # Shape with 5 arms (limit of 3 branches -> max 4 segments)
    m_5arm = np.zeros((140, 140), dtype=np.uint8)
    cx, cy = 70, 70
    for deg in (0, 72, 144, 216, 288):
        rad = np.deg2rad(deg)
        ex = int(round(cx + 58 * np.cos(rad)))
        ey = int(round(cy + 58 * np.sin(rad)))
        cv2.line(m_5arm, (cx, cy), (ex, ey), 255, thickness=8)
    cases.append(("w5_five_arms", m_5arm, 6, (20, 20, 300, 300), 30.0, {}))

    # Large branching patch (> 10000 fg pixels so fs > 1)
    m_large = np.zeros((320, 360), dtype=np.uint8)
    cv2.line(m_large, (40, 160), (320, 160), 255, thickness=24)
    cv2.line(m_large, (160, 160), (160, 30), 255, thickness=22)
    cv2.line(m_large, (220, 160), (290, 280), 255, thickness=22)
    cases.append(("w5_large_fs_gt1", m_large, 10, (20, 20, 500, 500), 30.0, {"SPINE_FRAME_EXIT_MIN_CM": 0.0}))

    # Same large patch with a frame exit (touching top frame y0=0)
    m_large_exit = m_large.copy()
    cv2.line(m_large_exit, (160, 30), (160, 0), 255, thickness=22)
    cv2.line(m_large_exit, (90, 160), (90, 0), 255, thickness=18)
    cases.append(("w5_large_fs_gt1_exit", m_large_exit, 10, (20, 0, 500, 500), 30.0, {}))

    return cases


def build_w6_cases(w5_results):
    cases = []

    # 1. Spine lines produced by Python for W5 shapes
    for name, segs, pxcm in w5_results:
        cases.append((f"w6_from_{name}", segs, pxcm, {}))

    # 2. Hand-made line sets (pxcm = 30.0 -> x_tol_px = 15.0, attach_tol = 5.0, merge_px = 5.0)
    # Y (1 V)
    y_segs = [[[10.0, 50.0], [90.0, 50.0]], [[50.0, 10.0], [50.0, 50.0]]]
    cases.append(("w6_hand_y", y_segs, 30.0, {}))

    # + crossing (2 V = 1 X)
    plus_segs = [
        [[10.0, 50.0], [90.0, 50.0]],
        [[50.0, 10.0], [50.0, 50.0]],
        [[50.0, 90.0], [50.0, 50.0]],
    ]
    cases.append(("w6_hand_plus_excl_true", plus_segs, 30.0, {"SPINE_V_EXCLUDES_X": True}))
    cases.append(("w6_hand_plus_excl_false", plus_segs, 30.0, {"SPINE_V_EXCLUDES_X": False}))

    # Two V's 0.3 cm apart (9 px at pxcm=30 -> <= 15 px -> 1 X)
    two_v_03 = [
        [[10.0, 50.0], [90.0, 50.0]],
        [[40.0, 10.0], [40.0, 50.0]],
        [[49.0, 90.0], [49.0, 50.0]],
    ]
    cases.append(("w6_hand_two_v_03cm", two_v_03, 30.0, {}))

    # Two V's 0.7 cm apart (21 px at pxcm=30 -> > 15 px -> 2 V)
    two_v_07 = [
        [[10.0, 50.0], [90.0, 50.0]],
        [[30.0, 10.0], [30.0, 50.0]],
        [[51.0, 90.0], [51.0, 50.0]],
    ]
    cases.append(("w6_hand_two_v_07cm", two_v_07, 30.0, {}))

    # Three V's close together (1 X + 1 V)
    three_v = [
        [[10.0, 50.0], [90.0, 50.0]],
        [[40.0, 10.0], [40.0, 50.0]],
        [[44.0, 90.0], [44.0, 50.0]],
        [[52.0, 10.0], [52.0, 50.0]],
    ]
    cases.append(("w6_hand_three_v_excl_true", three_v, 30.0, {"SPINE_V_EXCLUDES_X": True}))
    cases.append(("w6_hand_three_v_excl_false", three_v, 30.0, {"SPINE_V_EXCLUDES_X": False}))

    # H shape (2 T-junctions on vertical bars, separated by 40 px > 15 px -> 2 V)
    h_segs = [
        [[20.0, 10.0], [20.0, 90.0]],
        [[60.0, 10.0], [60.0, 90.0]],
        [[20.0, 50.0], [60.0, 50.0]],
    ]
    cases.append(("w6_hand_h_shape", h_segs, 30.0, {}))

    # T junctions (close vs far)
    t_segs = [
        [[10.0, 50.0], [90.0, 50.0]],
        [[30.0, 10.0], [30.0, 50.0]],
        [[70.0, 90.0], [70.0, 50.0]],
    ]
    cases.append(("w6_hand_t_junctions", t_segs, 30.0, {}))

    # Lines that only touch at ends (no V because d_end <= attach_tol)
    end_touch = [
        [[10.0, 50.0], [50.0, 50.0]],
        [[50.0, 50.0], [90.0, 20.0]],
    ]
    cases.append(("w6_hand_end_touch_only", end_touch, 30.0, {}))

    return cases


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    ns, DummyApp = load_v50_stage2_reference()

    w5_for_w6 = []
    all_cases = build_w4_cases() + build_w5_cases()
    for name, comp_crop, min_len_px, frame_info, pxcm, overrides in all_cases:
        settings = apply_settings(ns, overrides)
        app = DummyApp()
        app.current_pxcm = pxcm
        segs, angle_deg, aspect_ratio = app._extract_patch_spine(
            comp_crop, min_len_px, frame_info=frame_info
        )
        segs_list = [[[float(p[0]), float(p[1])] for p in s] for s in segs]
        if (name.startswith("w5_") and name.endswith("_default")) or name in (
            "w5_five_arms",
            "w5_large_fs_gt1",
            "w5_large_fs_gt1_exit",
        ):
            w5_for_w6.append((name, segs_list, pxcm))
        h, w = comp_crop.shape
        payload = {
            "stage": "w4" if name.startswith("w4_") else "w5",
            "name": name,
            "w": int(w),
            "h": int(h),
            "min_len_px": int(min_len_px),
            "frame_info": list(frame_info),
            "pxcm": float(pxcm),
            "settings": settings,
            "mask": comp_crop.ravel().tolist(),
            "segments": segs_list,
            "angle_deg": float(angle_deg),
            "aspect_ratio": float(aspect_ratio),
        }
        out_path = os.path.join(OUT_DIR, f"{name}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f)
        print(f"Wrote {name}.json ({w}x{h}, segs={len(segs)})")

    for name, segs_list, pxcm, overrides in build_w6_cases(w5_for_w6):
        settings = apply_settings(ns, overrides)
        app = DummyApp()
        app.current_pxcm = pxcm
        n_v, n_x, recs = app._patch_vx_items(segs_list)
        payload = {
            "stage": "w6",
            "name": name,
            "pxcm": float(pxcm),
            "settings": settings,
            "segments": segs_list,
            "n_v": int(n_v),
            "n_x": int(n_x),
            "records": recs,
        }
        out_path = os.path.join(OUT_DIR, f"{name}.json")
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(payload, f)
        print(f"Wrote {name}.json (V={n_v}, X={n_x}, recs={len(recs)})")

    # W7a: Pure area functions on 120x120 synthetic masks
    _reclassify_side_islands = ns["_reclassify_side_islands"]
    _top_area_mask = ns["_top_area_mask"]

    # 1. reclassifySideIslands
    w, h = 120, 120
    rid = np.zeros((h, w), dtype=np.uint8)
    fis = np.zeros((h, w), dtype=np.uint8)
    sid = np.zeros((h, w), dtype=np.uint8)
    rid[10:55, 10:110] = 255
    fis[65:110, 10:110] = 255
    sid[55:65, 10:110] = 255        # true side between ridge and fissure
    rid[25:38, 25:38] = 0
    sid[25:38, 25:38] = 255         # island inside ridge -> ridge
    fis[80:93, 25:38] = 0
    sid[80:93, 25:38] = 255         # island inside fissure -> fissure
    sid[2:8, 2:8] = 255             # isolated island -> stays side
    rid_out, fis_out, sid_out = rid.copy(), fis.copy(), sid.copy()
    _reclassify_side_islands(rid_out, fis_out, sid_out, min_contact_px=4)
    with open(os.path.join(OUT_DIR, "w7a_reclassify_islands.json"), "w", encoding="utf-8") as f:
        json.dump({
            "stage": "w7a",
            "op": "reclassify_side_islands",
            "name": "w7a_reclassify_islands",
            "w": w, "h": h, "min_contact_px": 4,
            "ridge_in": rid.ravel().tolist(),
            "fissure_in": fis.ravel().tolist(),
            "side_in": sid.ravel().tolist(),
            "ridge_out": rid_out.ravel().tolist(),
            "fissure_out": fis_out.ravel().tolist(),
            "side_out": sid_out.ravel().tolist(),
        }, f)
    print("Wrote w7a_reclassify_islands.json")

    # 2. topAreaMask
    rng = np.random.default_rng(42)
    p_field = np.round(rng.random((h, w)).astype(np.float32) * 100.0, 2)
    valid = np.zeros((h, w), dtype=bool)
    valid[10:110, 15:105] = True
    top_all = _top_area_mask(p_field, 3000)
    top_val = _top_area_mask(p_field, 2500, valid=valid)
    with open(os.path.join(OUT_DIR, "w7a_top_area_mask.json"), "w", encoding="utf-8") as f:
        json.dump({
            "stage": "w7a",
            "op": "top_area_mask",
            "name": "w7a_top_area_mask",
            "w": w, "h": h,
            "p": p_field.ravel().tolist(),
            "valid": valid.astype(np.uint8).ravel().tolist(),
            "target_all": 3000,
            "target_valid": 2500,
            "out_all": top_all.astype(np.uint8).ravel().tolist(),
            "out_valid": top_val.astype(np.uint8).ravel().tolist(),
        }, f)
    print("Wrote w7a_top_area_mask.json")

    # 3 & 4. fissureFootprint and smoothClassBorders
    class _Var:
        def __init__(self, v):
            self._v = v
        def get(self):
            return self._v

    fis_b = np.zeros((h, w), dtype=np.uint8)
    cv2.line(fis_b, (20, 60), (100, 60), 255, thickness=12)
    cv2.line(fis_b, (60, 20), (60, 60), 255, thickness=10)
    rid_b = np.zeros((h, w), dtype=np.uint8)
    rid_b[10:48, 10:48] = 255
    rid_b[10:48, 72:110] = 255
    rid_b[72:110, 10:110] = 255
    sid_b = np.where((fis_b == 0) & (rid_b == 0), np.uint8(255), np.uint8(0))
    fis_spines = {1: [[[20.0, 60.0], [100.0, 60.0]], [[60.0, 20.0], [60.0, 60.0]]]}
    rid_spines = [[[15.0, 90.0], [105.0, 90.0]], [[20.0, 28.0], [40.0, 28.0]]]

    apply_settings(ns, {})
    for suffix, use_side in [("sides_true", True), ("sides_false", False)]:
        app = DummyApp()
        app.current_pxcm = 30.0
        app.fissure_mask = fis_b.copy()
        app.ridge_mask = rid_b.copy() if use_side else np.where(fis_b == 0, np.uint8(255), np.uint8(0))
        app.side_mask = sid_b.copy() if use_side else np.zeros((h, w), dtype=np.uint8)
        app.fissure_spine_pts = fis_spines
        app.ridge_spine_pts_list = rid_spines
        app.analyze_sides_var = _Var(use_side)

        fp = app._fissure_footprint(3)
        app._smooth_class_borders(3)
        with open(os.path.join(OUT_DIR, f"w7a_smooth_{suffix}.json"), "w", encoding="utf-8") as f:
            json.dump({
                "stage": "w7a",
                "op": "smooth_class_borders",
                "name": f"w7a_smooth_{suffix}",
                "w": w, "h": h,
                "pxcm": 30.0,
                "line_thick_px": 3,
                "border_smoothing_cm": 0.15,
                "analyze_sides": use_side,
                "fissure_in": fis_b.ravel().tolist(),
                "ridge_in": (rid_b if use_side else np.where(fis_b == 0, np.uint8(255), np.uint8(0))).ravel().tolist(),
                "side_in": (sid_b if use_side else np.zeros((h, w), dtype=np.uint8)).ravel().tolist(),
                "fissure_spines": fis_spines[1],
                "ridge_spines": rid_spines,
                "footprint_out": fp.astype(np.uint8).ravel().tolist(),
                "fissure_out": app.fissure_mask.ravel().tolist(),
                "ridge_out": app.ridge_mask.ravel().tolist(),
                "side_out": app.side_mask.ravel().tolist(),
            }, f)
        print(f"Wrote w7a_smooth_{suffix}.json")


if __name__ == "__main__":
    main()
