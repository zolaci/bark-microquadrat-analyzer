"""
tools/make_golden_pipeline.py — Headless Python v50 harness for W7 pipeline golden tests.

Imports `microquadrat_analyzer_-_ridge_detection_v50.py` without a GUI by stubbing
tkinter / PIL if needed, instantiates BarkMicroquadratAnalyzer via `object.__new__`,
runs the real `_execute_fissure_detection`, and records:
  - fissure metrics, fissure spine points, ridge spine points
  - vx_records (with ids and labels), all 6 v/x indices
  - final fissure / ridge / side masks
  - pre-island ridge / fissure / side masks (by wrapping _reclassify_side_islands)
  - a Python-written .bark session and CSV for W8 testing
"""

import importlib.util
import json
import os
import sys
import types

import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V50_PATH = os.path.join(ROOT, "microquadrat_analyzer_-_ridge_detection_v50.py")
OUT_DIR = os.path.join(ROOT, "tests", "golden_pipeline")


def _install_gui_stubs():
    if "tkinter" not in sys.modules:
        tk = types.ModuleType("tkinter")
        tk.NORMAL = "normal"
        tk.DISABLED = "disabled"
        tk.END = "end"
        tk.ROUND = "round"
        tk.Frame = type("Frame", (), {})
        tk.Canvas = type("Canvas", (), {})
        sys.modules["tkinter"] = tk
        for sub in ("filedialog", "messagebox", "simpledialog", "ttk"):
            m = types.ModuleType(f"tkinter.{sub}")
            sys.modules[f"tkinter.{sub}"] = m
            setattr(tk, sub, m)
    if "PIL" not in sys.modules:
        pil = types.ModuleType("PIL")
        for sub in ("Image", "ImageTk"):
            m = types.ModuleType(f"PIL.{sub}")
            sys.modules[f"PIL.{sub}"] = m
            setattr(pil, sub, m)
        sys.modules["PIL"] = pil


def load_v50_module():
    _install_gui_stubs()
    spec = importlib.util.spec_from_file_location("v50_mod", V50_PATH)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class _Val:
    def __init__(self, v):
        self._v = v

    def get(self):
        return self._v

    def set(self, v):
        self._v = v


class _WidgetStub:
    def config(self, **kwargs):
        pass

    def configure(self, **kwargs):
        pass


def make_synthetic_bark_image(w=300, h=200, seed=2026):
    """
    Synthetic 300x200 BGR bark image (pxcm = 30) with:
      - bark-colored background + noise + brighter ridges
      - vertical reddish-brown fissures (H/W >= 2, H >= 9 px)
      - a fissure with a diagonal side arm (V/Y)
      - two fissures joined by a short bridge (X/H)
      - a fissure leaving through the top frame (y=0)
      - a fissure touching the left frame (x=0)
      - a thin gap between two fissure pieces (closed by border smoothing)
    """
    rng = np.random.default_rng(seed)
    # Bark background (BGR) — neutral brown so background does NOT trigger Reddish-brown mask
    img = np.zeros((h, w, 3), dtype=np.uint8)
    img[:, :, 0] = 90
    img[:, :, 1] = 100
    img[:, :, 2] = 102

    # Brighter ridge regions between fissures
    cv2.rectangle(img, (15, 20), (55, 180), (130, 140, 142), -1)
    cv2.rectangle(img, (110, 20), (150, 180), (130, 140, 142), -1)
    cv2.rectangle(img, (235, 20), (285, 180), (130, 140, 142), -1)

    # Reddish-brown fissure color (BGR): R > G * 1.10, G > B, R > 50, a* > 132
    rb_bgr = (35, 65, 135)

    # 1. Vertical fissure with diagonal side arm (Y/V)
    cv2.line(img, (80, 25), (80, 165), rb_bgr, thickness=10)
    cv2.line(img, (80, 90), (102, 50), rb_bgr, thickness=8)

    # 2. Two vertical fissures joined by a short bridge (H/X)
    cv2.line(img, (170, 25), (170, 165), rb_bgr, thickness=9)
    cv2.line(img, (205, 25), (205, 165), rb_bgr, thickness=9)
    cv2.line(img, (170, 95), (205, 95), rb_bgr, thickness=8)

    # 3. Fissure leaving through top frame (y=0)
    cv2.line(img, (130, 0), (130, 55), rb_bgr, thickness=10)

    # 4. Fissure touching left frame (x=0)
    cv2.line(img, (0, 60), (0, 130), rb_bgr, thickness=10)
    cv2.line(img, (0, 95), (18, 95), rb_bgr, thickness=8)

    # 5. Thin gap between two vertical fissure pieces
    cv2.line(img, (255, 25), (255, 85), rb_bgr, thickness=9)
    cv2.line(img, (255, 91), (255, 165), rb_bgr, thickness=9)

    # Subtle noise
    noise = rng.integers(-6, 7, size=(h, w, 3), dtype=np.int16)
    img = np.clip(img.astype(np.int16) + noise, 0, 255).astype(np.uint8)
    return img


def make_app(mod, img, pxcm=30.0, tone="Reddish-brown", analyze_sides=False):
    app = object.__new__(mod.BarkMicroquadratAnalyzer)
    app.img = img.copy()
    app.raw_img = img.copy()
    app.path = "synthetic_bark.png"
    app.current_pxcm = float(pxcm)
    app.fissure_tone_var = _Val(tone)
    app.analyze_sides_var = _Val(bool(analyze_sides))
    app.kernel_slider = _Val(0.05)
    app.area_slider = _Val(0.15)
    app.width_slider = _Val(0.05)
    app.show_mask_var = _Val(True)
    app.show_ridge_var = _Val(True)
    app.show_side_var = _Val(True)
    app.show_spine_var = _Val(True)
    app.show_ridge_spine_var = _Val(True)
    app.show_vx_var = _Val(False)
    app.export_csv_btn = _WidgetStub()
    app.add_depth_btn = _WidgetStub()
    app.save_bark_btn = _WidgetStub()
    app.batch_state = "idle"
    app.fissure_depths = {}
    app.fissure_depth_records = []
    app.estimated_3d_side_area_cm2 = None
    app.extra_metadata = {
        "ID": "SYN01",
        "Species": "Quercus",
        "Circumference_cm": "120",
        "DBH_cm": "38.2",
        "Bark_thickness_mm": "15",
        "Orientation": "North",
        "Comment": "synthetic",
    }
    app.set_status = lambda msg: None
    app.refresh = lambda: None
    app.update_stats_display = lambda: None
    app.recalculate_3d_side_geometry = lambda: None
    return app


def run_case(mod, name, img, pxcm=30.0, tone="Reddish-brown", analyze_sides=False,
             border_smoothing_cm=0.15, frame_exit_min_cm=0.3, export_artifacts=False):
    mod.BORDER_SMOOTHING_CM = border_smoothing_cm
    mod.SPINE_FRAME_EXIT_MIN_CM = frame_exit_min_cm

    recorded_pre_island = {}
    orig_reclassify = mod._reclassify_side_islands

    def wrapped_reclassify(ridge_mask, fissure_mask, side_mask, min_contact_px=4):
        recorded_pre_island["ridge_mask"] = ridge_mask.copy()
        recorded_pre_island["fissure_mask"] = fissure_mask.copy()
        recorded_pre_island["side_mask"] = side_mask.copy()
        return orig_reclassify(ridge_mask, fissure_mask, side_mask, min_contact_px)

    mod._reclassify_side_islands = wrapped_reclassify
    try:
        app = make_app(mod, img, pxcm=pxcm, tone=tone, analyze_sides=analyze_sides)
        app._execute_fissure_detection()
    finally:
        mod._reclassify_side_islands = orig_reclassify

    h, w = img.shape[:2]
    rgba = cv2.cvtColor(img, cv2.COLOR_BGR2RGBA)

    payload = {
        "name": name,
        "w": int(w),
        "h": int(h),
        "pxcm": float(pxcm),
        "tone": tone,
        "analyze_sides": bool(analyze_sides),
        "params": {
            "kernelCm": 0.05,
            "minAreaCm2": 0.15,
            "minSpineLengthCm": 0.05,
        },
        "settings": {
            "BORDER_SMOOTHING_CM": float(border_smoothing_cm),
            "SPINE_FRAME_EXIT_MIN_CM": float(frame_exit_min_cm),
        },
        "rgba": rgba.ravel().tolist(),
        "fissure_metrics": app.fissure_metrics,
        "fissure_spine_pts": {str(k): v for k, v in app.fissure_spine_pts.items()},
        "ridge_spine_pts": [[[float(p[0]), float(p[1])] for p in seg] for seg in app.ridge_spine_pts_list],
        "vx_records": app.vx_records,
        "v_index": int(app.v_index),
        "x_index": int(app.x_index),
        "v_index_fissure": int(app.v_index_fissure),
        "x_index_fissure": int(app.x_index_fissure),
        "v_index_ridge": int(app.v_index_ridge),
        "x_index_ridge": int(app.x_index_ridge),
        "fissure_mask": app.fissure_mask.ravel().tolist(),
        "ridge_mask": app.ridge_mask.ravel().tolist(),
        "side_mask": app.side_mask.ravel().tolist(),
        "pre_island_ridge_mask": recorded_pre_island["ridge_mask"].ravel().tolist() if "ridge_mask" in recorded_pre_island else None,
        "pre_island_side_mask": recorded_pre_island["side_mask"].ravel().tolist() if "side_mask" in recorded_pre_island else None,
    }

    if not mod.SPINE_V_EXCLUDES_X:
        payload["settings"]["SPINE_V_EXCLUDES_X"] = False

    out_path = os.path.join(OUT_DIR, f"{name}.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f)
    print(f"Wrote {name}.json: fissures={len(app.fissure_metrics)}, ridge_segs={len(app.ridge_spine_pts_list)}, "
          f"V=({app.v_index_fissure}+{app.v_index_ridge}={app.v_index}), "
          f"X=({app.x_index_fissure}+{app.x_index_ridge}={app.x_index})")

    if export_artifacts:
        app.save_bark_session(os.path.join(OUT_DIR, "python_v50_sample.bark"))
        app.export_csv_results(os.path.join(OUT_DIR, "python_v50_sample.csv"))
        print("Wrote python_v50_sample.bark and python_v50_sample.csv")


def make_crossing(kind, gap=13, width=5):
    img = np.full((200, 300, 3), (90, 100, 102), np.uint8)
    red = (35, 65, 135)
    if kind == "ridge":
        for x in (65, 235):
            cv2.line(img, (x, 0), (x, 199), red, 10)
        for x in (105, 195):
            cv2.line(img, (x, 20), (300-x, 180), (160, 170, 172), 14)
    elif kind == "plus":
        cv2.line(img, (150, 10), (150, 190), red, width)
        cv2.line(img, (115, 100), (185, 100), red, width)
    else:
        for x in (140, 140+gap):
            cv2.line(img, (x, 10), (x, 190), red, width)
        cv2.line(img, (140, 100), (140+gap, 100), red, width)
    return img


def crossing_cases(mod):
    for name in ("case_e_h", "case_f_plus", "case_g_ridge", "case_h_inclusive"):
        mod.SPINE_V_EXCLUDES_X = name != "case_h_inclusive"
        run_case(mod, name, make_crossing(name.split("_")[-1]), analyze_sides=name == "case_g_ridge")
    mod.SPINE_V_EXCLUDES_X = True


def validation_pairs(folder):
    """Write default-settings pairs for the full, non-injected CLI comparison."""
    os.makedirs(folder, exist_ok=True)
    mod = load_v50_module()
    for name, image, sides in [
        ("case_b", make_synthetic_bark_image(), True),
        ("case_e", make_crossing("h"), False),
        ("case_f", make_crossing("plus"), False),
        ("case_g", make_crossing("ridge"), True),
    ]:
        app = make_app(mod, image, analyze_sides=sides)
        # The W8 fixture stubs geometry. Real CSV comparisons need the actual method.
        del app.recalculate_3d_side_geometry
        app.path = name + ".png"
        base = os.path.join(folder, name)
        app._execute_fissure_detection()
        if not (cv2.imwrite(base + ".png", image) and
                app.save_bark_session(base + ".bark") and app.export_csv_results(base + ".csv")):
            raise RuntimeError("Could not export " + name)


def main():
    if len(sys.argv) == 3 and sys.argv[1] == "--validation-dir":
        validation_pairs(sys.argv[2])
        return
    os.makedirs(OUT_DIR, exist_ok=True)
    mod = load_v50_module()
    img = make_synthetic_bark_image(300, 200, seed=2026)

    run_case(mod, "case_a_rb_sides_off", img, tone="Reddish-brown", analyze_sides=False)
    run_case(mod, "case_b_rb_sides_on", img, tone="Reddish-brown", analyze_sides=True, export_artifacts=True)
    run_case(mod, "case_c_rb_sides_on_smooth0", img, tone="Reddish-brown", analyze_sides=True, border_smoothing_cm=0.0)
    run_case(mod, "case_d_rb_sides_off_exit0", img, tone="Reddish-brown", analyze_sides=False, frame_exit_min_cm=0.0)
    crossing_cases(mod)


if __name__ == "__main__":
    main()
