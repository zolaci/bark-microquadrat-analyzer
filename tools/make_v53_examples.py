"""Generate independent synthetic reference pairs in a new directory, without Tk."""
import json
from pathlib import Path
import sys
import zipfile

import cv2
import numpy as np
from make_golden_pipeline import _install_gui_stubs

_install_gui_stubs()
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from microquadrat_analyzer_ridge_detection_v53 import BarkMicroquadratAnalyzer as Analyzer

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=False)


def job(name, image, tone="Reddish-brown", sides=False):
    a = Analyzer.__new__(Analyzer)
    a._reset_measurements()
    a.img, a.path, a.current_pxcm = image, name + ".png", image.shape[1]/10
    a.extra_metadata = dict(ID="", Species="Tölgy", Orientation="", Comment='Test, "sample"')
    a.run_settings = dict(fissure_tone=tone, analyze_sides=sides, slider_kernel=.05,
                          slider_area=.15, slider_width=.05)
    a.overlay_snapshot = dict(show_mask=True, show_spine=True)
    return a


def save(a, name):
    base = str(out / name)
    assert a.save_bark_session(base+".bark"), a._batch_last_error
    assert a.export_csv_results(base+".csv"), a._batch_last_error
    row = a._result_row()
    print(name, row["Analysis_Status"], row["Total_Fissures"], row["Fissure_Pattern"],
          row["Enclosed_Ridge_Count"], row["Rugosity_Index"])


for name in ("grid", "crosswise", "shaded", "edge", "zero", "uniform", "saturated"):
    img = np.full((200, 300, 3), 145, np.uint8)
    red = (35, 65, 135)
    tone = "Reddish-brown"
    if name == "grid":
        for x in (100, 200):
            img[:, x-5:x+5] = red
        for y in (50, 150):
            img[y-5:y+5] = red
    if name == "crosswise":
        img[95:105, 20:280] = red
    if name in ("shaded", "edge"):
        tone = "Mixed (Dark & Reddish-brown)"
        img[:, :55] = 66
        img[:, -55:] = 70
        for x in (85, 145, 205):
            img[12:188, x:x+10] = 16
        if name == "edge":
            img[12:188, -9:] = 16
    if name == "zero":
        img[:, :100] = 130
    if name == "saturated":
        img[:] = red
        img[:80, :, 2] += 12
    a = job(name, img, tone, name in ("shaded", "edge"))
    a._classify()
    save(a, name)

a = job("geometry", np.full((300, 300, 3), 140, np.uint8), sides=True)
a.current_pxcm = 100
a.img[:, 140:160] = (35, 65, 135)
a.fissure_mask = np.zeros((300, 300), np.uint8)
a.fissure_mask[:, 140:160] = 255
a.side_mask = np.zeros_like(a.fissure_mask)
a.side_mask[:, 110:140] = a.side_mask[:, 160:190] = 255
a.ridge_mask = 255 - a.side_mask - a.fissure_mask
a.analysis_status = "ok"
a.fissure_metrics = [dict(id=1, area_cm2=.6, cx_px=149.5, cy_px=149.5, orientation_deg=90)]
a.fissure_spine_pts = {1: [[(150, 0), (150, 299)]]}
a.fissure_depth_records = [dict(fid=1, seg_idx=0, click_pt=[150, y], depth_mm=4) for y in (120, 170)]
a._finalize_measurements()
save(a, "geometry")

# A v50-compatible tag, one reading, and stale calculated fields.
with zipfile.ZipFile(out/"geometry.bark") as src, zipfile.ZipFile(out/"legacy.bark", "w", zipfile.ZIP_DEFLATED) as dst:
    for key in src.namelist():
        if key != "session.json":
            dst.writestr(key, src.read(key))
    s = json.loads(src.read("session.json"))
    for key in ("source_version", "analysis_status", "next_depth_id", "method"):
        del s[key]
    s["version"] = "32.0"
    s["extra_metadata"]["Orientation"] = "North"
    s["fissure_depth_records"] = [s["fissure_depth_records"][0]]
    s["fissure_depths"] = {"1": .4}
    s["rugosity_index"] = 999
    dst.writestr("session.json", json.dumps(s))
a.fissure_depth_records = a.fissure_depth_records[:1]
a.source_version = "legacy (file tag 32.0)"
a.extra_metadata["Orientation"] = "North"
a._finalize_measurements()
assert a.export_csv_results(str(out/"legacy.csv"))
