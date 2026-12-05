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
import io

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
        # CHANGE 1: Title updated to v24.0
        self.root.title("Bark Microquadrat Quantitative Analyzer v37.0 (Ridge & Side Edition)")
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
        self.fissure_mask = None    
        self.ridge_mask = None      
        self.side_mask = None       
        self.fissure_skeleton = None
        self.width_map = None       
        self.fissure_metrics = []   
        self.fissure_depths = {}
        self.fissure_depth_records = []  # v36: list of dicts for per-fragment <=2cm depth measurements
        self._hover_depth_id = None
        self.zoom_box_active = False
        self.zoom_box_start = None
        self.zoom_box_end = None
        self.preview_tick_pt = None
        self.preview_tick_normal = None
        self.estimated_3d_side_area_cm2 = None
        self.x_index = 0
        self.ridge_skeleton = None          # Ridge midline image (for display)
        self.ridge_spine_pts_list = []      # list of np.array segments for ridge spines
        self.show_ridge_spine_var = tk.BooleanVar(value=True)
        # CHANGE 7: V-index state variable
        self.v_index = 0
        self.ratio_3d_vs_2d = 1.0

        # CHANGE 11: Ecological indices state
        self.rugosity_index = None
        self.fissure_orientation_vector = None
        self.depth_to_width_ratio = None

        self.extra_metadata = {
            "ID": "",
            "Species": "",
            "Circumference_cm": "",
            "DBH_cm": "",
            "Bark_thickness_mm": "",
            "Orientation": "North",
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

        self.detect_btn = button(sec3.content_frame, "Run analysis", self.run_fissure_detection, tk.DISABLED, bg="#d81b60")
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
        tk.Checkbutton(tgl_frame, text="Fisure spines", variable=self.show_spine_var, bg="#1c242b", fg="#40c4ff",
                       selectcolor="#37474f", activebackground="#1c242b", font=("Arial", 9, "bold"), command=self.refresh).pack(anchor="w", pady=0)
        tk.Checkbutton(tgl_frame, text="Ridge spines", variable=self.show_ridge_spine_var, bg="#1c242b", fg="#ff9800",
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

    @staticmethod
    def _extract_subsegment(seg_pts, click_pt, half_len_px):
        """
        Extracts a subsegment of seg_pts centered at the projection of click_pt,
        extending at most half_len_px along the polyline in both directions (max 2 * half_len_px).
        Returns: (sub_pts_list, actual_length_px)
        """
        pts = np.array(seg_pts, dtype=np.float32)
        if len(pts) < 2:
            return [tuple(p) for p in pts], 0.0

        diffs = np.diff(pts, axis=0)
        seg_lens = np.hypot(diffs[:, 0], diffs[:, 1])
        cum_lens = np.insert(np.cumsum(seg_lens), 0, 0.0)
        total_len = float(cum_lens[-1])
        if total_len <= 1e-6:
            return [tuple(p) for p in pts], 0.0

        # Find closest point on polyline to click_pt
        best_dist = float("inf")
        best_s = 0.0
        c = np.array(click_pt, dtype=np.float32)
        for i in range(len(pts) - 1):
            p1, p2 = pts[i], pts[i+1]
            v = p2 - p1
            v_len_sq = float(np.sum(v**2))
            if v_len_sq < 1e-12:
                continue
            u = float(np.clip(np.dot(c - p1, v) / v_len_sq, 0.0, 1.0))
            proj = p1 + u * v
            dist = float(np.hypot(c[0] - proj[0], c[1] - proj[1]))
            if dist < best_dist:
                best_dist = dist
                best_s = float(cum_lens[i] + u * seg_lens[i])

        s_min = max(0.0, best_s - half_len_px)
        s_max = min(total_len, best_s + half_len_px)

        def pt_at_s(s_val):
            idx = int(np.searchsorted(cum_lens, s_val))
            if idx == 0:
                return (float(pts[0][0]), float(pts[0][1]))
            if idx >= len(cum_lens):
                return (float(pts[-1][0]), float(pts[-1][1]))
            s0, s1 = cum_lens[idx-1], cum_lens[idx]
            if s1 - s0 < 1e-8:
                return (float(pts[idx][0]), float(pts[idx][1]))
            t = (s_val - s0) / (s1 - s0)
            p = pts[idx-1] + t * (pts[idx] - pts[idx-1])
            return (float(p[0]), float(p[1]))

        start_pt = pt_at_s(s_min)
        end_pt = pt_at_s(s_max)

        sub = [start_pt]
        for i in range(len(pts)):
            if s_min + 1e-4 < cum_lens[i] < s_max - 1e-4:
                sub.append((float(pts[i][0]), float(pts[i][1])))
        sub.append(end_pt)

        actual_len = s_max - s_min
        return sub, actual_len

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
            "BARK MICROQUADRAT QUANTITATIVE ANALYZER v20.0\n"
            "=============================================\n\n"
            "1. RECTIFICATION & CROPPING:\n"
            "   - Load field image, draw ruler paths on top and bottom rulers.\n"
            "   - Point index numbers (1, 2, 3...) appear next to points and in Info Panel.\n"
            "   - Calibrate scale using 2 points (using cm) and execute perspective rectification.\n"
            "   - Crop tool is available at any time to remove boundaries. (Values in mm!)\n\n"
            "2. DIRECT PRE-RECTIFIED ANALYSIS:\n"
            "   - Click 'Open Pre-Rectified Image...' and enter image width in cm.\n\n"
            "3. QUANTITATIVE SEGMENTATION (RIDGE & SIDE):\n"
            "   - Run pipeline to extract dark fissures (Red) and central spines (Blue).\n"
            "   - Analyzes fissures branches (X-index represents intersection counts).\n"
            "   - IF side analysis is ON: Uses dynamic distance-shade analysis to \n"
            "     distinguish central Ridge (Green) and transitional Side (Magenta).\n\n"
            "4. INTERACTIVE FISSURE DEPTH & 3D SIDE AREA:\n"
            "   - Click '+ Add Fissure Depth' and select any blue fissure spine.\n"
            "   - Enter measured depth in mm. The software computes right-angled triangle\n"
            "     hypotenuse geometry based on averaged depths and widths to estimate 3D Side surface area.\n\n"
            "5. EXPORT & CSV MERGER:\n"
            "   - Export single-row CSV starting with 'ID' (image filename without ext).\n"
            "   - Metrics are in cm and cm²."
        )
        win = tk.Toplevel(self.root)
        win.title("User manual")
        win.geometry("660x600")
        txt = tk.Text(win, wrap=tk.WORD, font=("Arial", 9), bg="#eceff1", fg="#263238", padx=12, pady=12)
        txt.insert(tk.END, manual_text)
        txt.config(state=tk.DISABLED)
        txt.pack(expand=True, fill=tk.BOTH)

    def show_about(self):
        win = tk.Toplevel(self.root)
        win.title("About")
        win.geometry("500x250")
        tk.Label(win, text="Bark Microquadrat Quantitative Analyzer v37.0", font=("Arial", 12, "bold")).pack(pady=15)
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
        orient_menu = tk.OptionMenu(win, v_orient, "North", "South")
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

    def update_stats_display(self):
        """Compute all statistics and update the grouped stats_text widget."""
        if not self.fissure_metrics:
            self._reset_stats_text()
            return

        pxcm = self.current_pxcm if self.current_pxcm else 1.0
        fname = os.path.basename(self.path) if self.path else "N/A"

        # Image area
        img_area_cm2 = (self.img.shape[0] * self.img.shape[1]) / (pxcm ** 2) if self.img is not None else 0.0
        img_area_m2 = img_area_cm2 / 10000.0  # 1 m² = 10000 cm²

        # Fissure stats
        fissure_count = len(self.fissure_metrics)
        total_fissure_area_cm2 = sum(m["area_cm2"] for m in self.fissure_metrics)
        total_fissure_length_cm = sum(m["length_cm"] for m in self.fissure_metrics)
        mean_fissure_length_cm = (total_fissure_length_cm / fissure_count) if fissure_count > 0 else 0.0
        fissure_coverage_pct = (total_fissure_area_cm2 / img_area_cm2 * 100.0) if img_area_cm2 > 0 else 0.0
        mean_fissure_width_cm = float(np.mean([m["mean_width_cm"] for m in self.fissure_metrics])) if self.fissure_metrics else 0.0

        # Vertical orientation ratio (45–135 degrees)
        vert_count = sum(1 for m in self.fissure_metrics if 45.0 <= m["orientation_deg"] <= 135.0)
        vert_ratio_pct = (vert_count / fissure_count * 100.0) if fissure_count > 0 else 0.0

        # CHANGE 6: X-Index and V-Index moved into FISSURES section
        x_index = self.x_index
        v_index = self.v_index

        # Ridge stats
        ridge_area_cm2 = (np.count_nonzero(self.ridge_mask) / (pxcm ** 2)) if self.ridge_mask is not None else 0.0
        ridge_coverage_pct = (ridge_area_cm2 / img_area_cm2 * 100.0) if img_area_cm2 > 0 else 0.0

        # Side stats
        side_area_cm2 = (np.count_nonzero(self.side_mask) / (pxcm ** 2)) if self.side_mask is not None else 0.0
        side_coverage_pct = (side_area_cm2 / img_area_cm2 * 100.0) if img_area_cm2 > 0 else 0.0

        # Depth stats
        measured_depth_count = len(self.fissure_depths)
        mean_depth_cm = 0.0
        if measured_depth_count > 0:
            mean_depth_cm = float(np.mean(list(self.fissure_depths.values())))
            depth_str = f"{mean_depth_cm:.3f} cm"
        else:
            depth_str = "N/A"

        # 3D stats
        est_3d = self.estimated_3d_side_area_cm2

        lines = []
        lines.append("── FILE INFO ──────────────────────")
        lines.append(f"File: {fname}")
        lines.append(f"Scale: {pxcm:.2f} px/cm")
        meta = self.extra_metadata
        if meta.get("ID"): lines.append(f"ID: {meta['ID']}")
        if meta.get("Species"): lines.append(f"Species: {meta['Species']}")
        if meta.get("Circumference_cm"): lines.append(f"Circumference: {meta['Circumference_cm']} cm")
        if meta.get("DBH_cm"): lines.append(f"DBH: {meta['DBH_cm']} cm")
        if meta.get("Bark_thickness_mm"):
            lines.append(f"Total bark thickness: {meta['Bark_thickness_mm']} mm")
            if measured_depth_count > 0:
                try:
                    _inner = float(meta["Bark_thickness_mm"]) - (mean_depth_cm * 10.0)
                    lines.append(f"Inner bark thickness: {_inner:.2f} mm")
                except ValueError:
                    pass
        if meta.get("Orientation"): lines.append(f"Orientation: {meta['Orientation']}")
        if meta.get("Comment"): lines.append(f"Comment: {meta['Comment']}")
        lines.append("")
        lines.append("── IMAGE ──────────────────────")
        lines.append(f"Image Area: {img_area_cm2:.2f} cm\u00b2")
        lines.append("")
        lines.append("── FISSURES ──────────────────────")
        _tone_val = self.fissure_tone_var.get()
        if _tone_val:
            lines.append(f"Fissure tone: {_tone_val}")
        else:
            lines.append(f"Fissure tone: {'Light' if self.reddish_brown_detected else 'Dark'}")
        lines.append(f"Fissure count: {fissure_count}")
        if img_area_m2 > 0:
            lines.append(f"Fissure count/m\u00b2: {fissure_count / img_area_m2:.1f}")
        lines.append(f"Total area: {total_fissure_area_cm2:.2f} cm\u00b2")
        lines.append(f"Mean length: {mean_fissure_length_cm:.3f} cm")
        lines.append(f"Coverage: {fissure_coverage_pct:.2f}%")
        lines.append(f"Mean width: {mean_fissure_width_cm:.3f} cm")
        lines.append(f"Vertical ratio: {vert_ratio_pct:.1f}%")
        # CHANGE 6: X-Index and V-Index now in FISSURES section (no separate X-INDEX section)
        lines.append(f"V-index: {v_index}")
        if img_area_m2 > 0:
            lines.append(f"V-index/m\u00b2: {v_index / img_area_m2:.2f}")
        lines.append("")
        lines.append("── RIDGE ──────────────────────")
        lines.append(f"Ridge area: {ridge_area_cm2:.2f} cm\u00b2")
        lines.append(f"Ridge coverage: {ridge_coverage_pct:.2f}%")
        lines.append(f"X-index: {x_index}")
        if img_area_m2 > 0:
            lines.append(f"X-index/m\u00b2: {x_index / img_area_m2:.2f}")
        lines.append("")
        lines.append("── SIDE ───────────────────────")
        lines.append(f"Side area (2D): {side_area_cm2:.2f} cm\u00b2")
        lines.append(f"Side coverage: {side_coverage_pct:.2f}%")
        lines.append(f"Depths measured: {measured_depth_count}")
        lines.append(f"Mean depth: {depth_str}")

        if est_3d is not None:
            ratio_3d_vs_2d = (est_3d / side_area_cm2) if side_area_cm2 > 0 else 1.0
            lines.append("")
            lines.append("── 3D RECONSTRUCTION ──────────────────────")
            lines.append(f"Est. 3D side area: {est_3d:.2f} cm\u00b2")
            lines.append(f"3D/2D ratio: {ratio_3d_vs_2d:.4f}x  (side 3D/2D, ≥1)")

        lines.append("")
        lines.append("── ECOLOGICAL INDICES ──────────────────────")
        ri = self.rugosity_index
        lines.append(f"Rugosity Index (RI): {ri if ri is not None else 'N/A'}")
        ov = self.fissure_orientation_vector
        lines.append(f"Orientation vector (\u03c3): {str(ov) + '\u00b0' if ov is not None else 'N/A'}")
        dw = self.depth_to_width_ratio
        lines.append(f"Depth/Width ratio (D/W): {dw if dw is not None else 'N/A'}")

        display_text = "\n".join(lines)

        self.stats_text.config(state="normal")
        self.stats_text.delete("1.0", tk.END)
        self.stats_text.insert(tk.END, display_text)
        self.stats_text.config(state="disabled")

    # --------------------------------------------------------------------------
    # BLOCK 2.2: IMAGE LOADING & VIEW NAVIGATION
    # --------------------------------------------------------------------------
    def load_image(self):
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
        self.fissure_mask = None
        self.ridge_mask = None
        self.side_mask = None
        self.fissure_skeleton = None
        self.width_map = None
        self.fissure_metrics = []
        self.fissure_depths = {}
        self.estimated_3d_side_area_cm2 = None
        self.ridge_skeleton = None
        self.ridge_spine_pts_list = []
        self.x_index = 0
        # CHANGE 7: reset v_index
        self.v_index = 0
        self.ratio_3d_vs_2d = 1.0
        # CHANGE 12: reset ecological indices
        self.rugosity_index = None
        self.fissure_orientation_vector = None
        self.depth_to_width_ratio = None

        self.extra_metadata = {
            "ID": "",
            "Species": "",
            "Circumference_cm": "",
            "DBH_cm": "",
            "Bark_thickness_mm": "",
            "Orientation": "North",
            "Comment": ""
        }
        self._hover_fissure_id = None
        self.fissure_spine_pts = {}  # fissure_id -> list of (x, y) pixel coords
        self.fissure_tone_var.set("")
        self.mode = None

        self.fissure_depth_records = []
        self._hover_depth_id = None
        self.preview_tick_pt = None
        self.fissure_depth_records = []
        self._hover_depth_id = None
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

        self.path = p
        self.raw_img = img.copy()
        self.img = img.copy()
        self.undo_img = None
        self.undo_raw_img = None
        
        width_px = img.shape[1]
        self.current_pxcm = width_px / width_cm

        self.lines = []
        self.current_line = None
        self.fissure_mask = None
        self.ridge_mask = None
        self.side_mask = None
        self.fissure_skeleton = None
        self.width_map = None
        self.fissure_metrics = []
        self.fissure_depths = {}
        self.estimated_3d_side_area_cm2 = None
        self.ridge_skeleton = None
        self.ridge_spine_pts_list = []
        self.x_index = 0
        # CHANGE 7: reset v_index
        self.v_index = 0
        self.ratio_3d_vs_2d = 1.0
        # CHANGE 12: reset ecological indices
        self.rugosity_index = None
        self.fissure_orientation_vector = None
        self.depth_to_width_ratio = None

        self.extra_metadata = {
            "ID": "",
            "Species": "",
            "Circumference_cm": "",
            "DBH_cm": "",
            "Bark_thickness_mm": "",
            "Orientation": "North",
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
        self.fissure_depth_records = []
        self._hover_depth_id = None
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
        self.fissure_mask = None
        self.ridge_mask = None
        self.side_mask = None
        self.fissure_skeleton = None
        self.width_map = None
        self.fissure_metrics = []
        self.fissure_depths = {}
        self.fissure_depth_records = []
        self._hover_depth_id = None
        self.fissure_spine_pts = {}
        self._hover_fissure_id = None
        self.estimated_3d_side_area_cm2 = None
        self.ridge_skeleton = None
        self.ridge_spine_pts_list = []
        # CHANGE 7: reset v_index
        self.v_index = 0
        self.x_index = 0
        # CHANGE 12: reset ecological indices
        self.rugosity_index = None
        self.fissure_orientation_vector = None
        self.depth_to_width_ratio = None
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
            for sp in sub_seg:
                d = np.hypot(sp[0] - click_img[0], sp[1] - click_img[1])
                if d < best_dist:
                    best_dist = d
                    best_rec = rec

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

        # Hover detection for depth-measured spine sub-segments (v36)
        if self.show_spine_var.get() and self.img is not None and getattr(self, "fissure_depth_records", None):
            _ecx, _ecy = self.get_event_canvas_pt(event)
            _cx_img, _cy_img = self.c2i(_ecx, _ecy)
            _best_id = None
            _best_dist = float('inf')
            for rec in self.fissure_depth_records:
                for sp in rec.get("sub_seg", []):
                    d = np.hypot(sp[0] - _cx_img, sp[1] - _cy_img)
                    if d < _best_dist:
                        _best_dist = d
                        _best_id = rec["id"]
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
            messagebox.showwarning("Warning", "Run Analysis first before adding fissure depths!")
            return
        self.mode = "ADD_DEPTH"
        self.set_status("ADD FISSURE DEPTH:\nClick on any blue fissure spine to enter its measured depth (mm).")

    def handle_add_depth_click(self, click_pt):
        if not self.fissure_metrics: return

        # v36: Identify the exact fragment clicked on (find segment with closest orthogonal projection or point)
        best_fid = None
        best_seg_idx = None
        best_dist = float('inf')

        for m in self.fissure_metrics:
            fid = m["id"]
            segs = self.fissure_spine_pts.get(fid, [])
            for s_idx, seg in enumerate(segs):
                if len(seg) < 2:
                    continue
                proj, dist, _ = self._project_point_on_polyline(seg, click_pt)
                if dist < best_dist:
                    best_dist = dist
                    best_fid = fid
                    best_seg_idx = s_idx

        # Only accept if click is near a spine (within 35 canvas pixels)
        if best_fid is None or (best_dist * self.scale) > 35:
            return

        depth_val = simpledialog.askfloat("Fissure Depth Measurement",
                                          f"Enter measured depth for this spine fragment (mm):",
                                          minvalue=0.1, maxvalue=500.0)
        if depth_val is not None:
            # v36: Extract subsegment spanning at most 2 cm (1 cm up, 1 cm down from click along this fragment)
            half_len_px = 1.0 * (self.current_pxcm if self.current_pxcm else 100.0)
            target_seg = self.fissure_spine_pts[best_fid][best_seg_idx]
            sub_pts, actual_len_px = self._extract_subsegment(target_seg, click_pt, half_len_px)
            actual_len_cm = actual_len_px / (self.current_pxcm if self.current_pxcm else 1.0)

            rec_id = len(getattr(self, "fissure_depth_records", [])) + 1
            rec = {
                "id": rec_id,
                "fid": best_fid,
                "seg_idx": best_seg_idx,
                "depth_mm": float(depth_val),
                "depth_cm": float(depth_val / 10.0),
                "click_pt": (float(click_pt[0]), float(click_pt[1])),
                "sub_seg": sub_pts,
                "length_cm": float(actual_len_cm)
            }
            if not hasattr(self, "fissure_depth_records"):
                self.fissure_depth_records = []
            self.fissure_depth_records.append(rec)
            self.fissure_depths[rec_id] = rec["depth_cm"]

            self.recalculate_3d_side_geometry()
            self.compute_ecological_indices()
            self.set_status(f"Spine Fragment (Fissure #{best_fid}): Depth recorded = {depth_val:.2f} mm (applied over {actual_len_cm:.2f} cm).\nTotal depth measurements: {len(self.fissure_depth_records)}")
            self.draw()

    def recalculate_3d_side_geometry(self):
        """
        Calculates 3D side area using hypotenuse geometry strictly on the measured
        <=2cm spine sub-segments (v36). Unmeasured spine lengths remain 2D.
        """
        if not self.analyze_sides_var.get() or self.side_mask is None or np.count_nonzero(self.side_mask) == 0:
            self.estimated_3d_side_area_cm2 = None
            self.update_stats_display()
            return

        pxcm = self.current_pxcm
        side_area_2d_cm2 = np.count_nonzero(self.side_mask) / (pxcm ** 2)

        records = getattr(self, "fissure_depth_records", [])
        if not records or len(self.fissure_metrics) == 0:
            self.estimated_3d_side_area_cm2 = side_area_2d_cm2
            self.update_stats_display()
            return

        total_spine_length_cm = sum(m["length_cm"] for m in self.fissure_metrics)
        if total_spine_length_cm <= 0:
            self.estimated_3d_side_area_cm2 = side_area_2d_cm2
            self.update_stats_display()
            return

        avg_side_width_2d = side_area_2d_cm2 / (total_spine_length_cm * 2.0)

        # Apply 3D hypotenuse expansion ONLY to the measured <=2cm portions
        total_3d_area = 0.0
        total_measured_len_cm = 0.0

        for rec in records:
            rec_len = rec.get("length_cm", 0.0)
            depth_cm = rec.get("depth_cm", 0.0)
            if rec_len <= 0:
                continue
            side_width_3d = float(np.sqrt(depth_cm**2 + avg_side_width_2d**2))
            total_3d_area += side_width_3d * (rec_len * 2.0)
            total_measured_len_cm += rec_len

        # Unmeasured spine length remains at 2D width (depth = 0)
        unmeasured_len_cm = max(0.0, total_spine_length_cm - total_measured_len_cm)
        total_3d_area += avg_side_width_2d * (unmeasured_len_cm * 2.0)

        self.estimated_3d_side_area_cm2 = total_3d_area
        self.update_stats_display()

    def _smooth_and_deisland_mask(self, mask, min_area, smooth_radius, bounding_mask=None):
        """
        Removes islands smaller than min_area, fills holes smaller than min_area,
        and smooths the boundaries using Gaussian Blur.
        """
        if np.count_nonzero(mask) == 0:
            return mask
            
        num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
        clean_mask = np.zeros_like(mask)
        for i in range(1, num_labels):
            if stats[i, cv2.CC_STAT_AREA] >= min_area:
                clean_mask[labels == i] = 255
                
        inv_mask = cv2.bitwise_not(clean_mask)
        if bounding_mask is not None:
            inv_mask = cv2.bitwise_and(inv_mask, bounding_mask)
            
        num_labels_inv, labels_inv, stats_inv, _ = cv2.connectedComponentsWithStats(inv_mask, connectivity=8)
        for i in range(1, num_labels_inv):
            if stats_inv[i, cv2.CC_STAT_AREA] < min_area:
                clean_mask[labels_inv == i] = 255
                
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

    def _extract_patch_spine(self, comp_crop, min_len_px):
        """
        Extracts multi-branch midlines for a patch strictly within its own mask
        using PCA slicing + constrained MST routing.
        Guarantees that spine points and connecting lines never leave the patch area
        or connect across adjacent patches.

        v35 redesign (from v33/v34):
        - Kruskal's MST (union-find) instead of Prim's
        - BFS component merging with parallel-path detection (no artificial loops)
        - Edge-traversal segment extraction (each edge visited exactly once,
          no duplicate or redundant parallel segments)
        """
        y_pts, x_pts = np.where(comp_crop > 0)
        if len(x_pts) < max(12, min_len_px):
            return [], 0.0, 1.0

        pts = np.column_stack((x_pts, y_pts)).astype(np.float32)

        mean, eigenvectors, eigenvalues = cv2.PCACompute2(pts, mean=None)
        center = mean[0]
        v1 = eigenvectors[0]

        angle_deg = (np.degrees(np.arctan2(v1[1], v1[0])) + 180.0) % 180.0
        val1, val2 = max(1e-5, float(eigenvalues[0][0])), max(1e-5, float(eigenvalues[1][0]))
        aspect_ratio = float(np.sqrt(val1 / val2))

        angle_rad = np.arctan2(v1[1], v1[0])

        cos_a, sin_a = np.cos(-angle_rad), np.sin(-angle_rad)
        R = np.array([[cos_a, -sin_a], [sin_a, cos_a]], dtype=np.float32)
        R_inv = np.array([[cos_a, sin_a], [-sin_a, cos_a]], dtype=np.float32)

        pts_centered = pts - center
        pts_rot = pts_centered @ R.T

        x_min, x_max = pts_rot[:, 0].min(), pts_rot[:, 0].max()
        length_rot = x_max - x_min

        if length_rot < min_len_px:
            return [], angle_deg, aspect_ratio

        step = 3.0
        x_slices = np.arange(x_min, x_max, step)

        spine_points_rot = []
        half_bin = step * 1.2
        gap_threshold = max(6.0, length_rot * 0.05)
        h_crop, w_crop = comp_crop.shape[:2]

        for x_val in x_slices:
            in_slice_mask = (pts_rot[:, 0] >= x_val - half_bin) & (pts_rot[:, 0] <= x_val + half_bin)
            if np.any(in_slice_mask):
                slice_pts_rot = pts_rot[in_slice_mask]
                slice_pts_orig = pts[in_slice_mask]

                order = np.argsort(slice_pts_rot[:, 1])
                y_vals = slice_pts_rot[order, 1]
                orig_sorted = slice_pts_orig[order]

                clusters_y = []
                clusters_orig = []
                curr_cy = [y_vals[0]]
                curr_corig = [orig_sorted[0]]

                for i in range(1, len(y_vals)):
                    if y_vals[i] - y_vals[i-1] > gap_threshold:
                        clusters_y.append(curr_cy)
                        clusters_orig.append(curr_corig)
                        curr_cy = [y_vals[i]]
                        curr_corig = [orig_sorted[i]]
                    else:
                        curr_cy.append(y_vals[i])
                        curr_corig.append(orig_sorted[i])
                clusters_y.append(curr_cy)
                clusters_orig.append(curr_corig)

                for cy, corig in zip(clusters_y, clusters_orig):
                    if len(cy) == 0:
                        continue
                    med_y = float(np.median(cy))
                    cand_rot = np.array([x_val, med_y], dtype=np.float32)
                    cand_orig = (cand_rot @ R_inv.T) + center
                    cx_int = int(round(cand_orig[0]))
                    cy_int = int(round(cand_orig[1]))

                    if 0 <= cy_int < h_crop and 0 <= cx_int < w_crop and comp_crop[cy_int, cx_int] > 0:
                        spine_points_rot.append([x_val, med_y])
                    else:
                        # Median falls outside patch; pick cluster point strictly inside patch closest to median
                        corig_arr = np.array(corig, dtype=np.float32)
                        cy_arr = np.array(cy, dtype=np.float32)
                        valid_idx = []
                        for idx_pt in range(len(corig_arr)):
                            px_i = int(round(corig_arr[idx_pt, 0]))
                            py_i = int(round(corig_arr[idx_pt, 1]))
                            if 0 <= py_i < h_crop and 0 <= px_i < w_crop and comp_crop[py_i, px_i] > 0:
                                valid_idx.append(idx_pt)
                        if valid_idx:
                            best_sub = valid_idx[np.argmin(np.abs(cy_arr[valid_idx] - med_y))]
                            pt_valid_rot = (corig_arr[best_sub] - center) @ R.T
                            spine_points_rot.append([pt_valid_rot[0], pt_valid_rot[1]])

        N = len(spine_points_rot)
        if N < 2:
            return [], angle_deg, aspect_ratio

        pts_sp = np.array(spine_points_rot, dtype=np.float32)
        pts_sp_orig = (pts_sp @ R_inv.T) + center

        # --- Build distance matrix with mask constraint (unchanged) ---
        diffs = pts_sp[:, None, :] - pts_sp[None, :, :]
        dist_matrix = np.sum(diffs**2, axis=-1)
        np.fill_diagonal(dist_matrix, np.inf)

        # Allow connections ONLY between points whose straight line segment lies strictly inside comp_crop
        max_jump = max(40.0, step * 12.0)
        for i in range(N):
            for j in range(i + 1, N):
                d2 = dist_matrix[i, j]
                if d2 > max_jump ** 2 or not self._is_line_in_mask(pts_sp_orig[i], pts_sp_orig[j], comp_crop):
                    dist_matrix[i, j] = np.inf
                    dist_matrix[j, i] = np.inf

        # --- Build MST using Kruskal's algorithm with union-find ---
        # Collect all finite edges sorted by distance
        edges = []
        for i in range(N):
            for j in range(i + 1, N):
                d2 = dist_matrix[i, j]
                if d2 < np.inf:
                    edges.append((d2, i, j))
        edges.sort(key=lambda e: e[0])

        # Union-find data structure
        uf_parent = list(range(N))
        uf_rank = [0] * N

        def _uf_find(x):
            while uf_parent[x] != x:
                uf_parent[x] = uf_parent[uf_parent[x]]  # path compression
                x = uf_parent[x]
            return x

        def _uf_union(a, b):
            ra, rb = _uf_find(a), _uf_find(b)
            if ra == rb:
                return False
            if uf_rank[ra] < uf_rank[rb]:
                ra, rb = rb, ra
            uf_parent[rb] = ra
            if uf_rank[ra] == uf_rank[rb]:
                uf_rank[ra] += 1
            return True

        adj_list = {i: [] for i in range(N)}
        total_edges = 0

        for d2, i, j in edges:
            if _uf_union(i, j):
                adj_list[i].append(j)
                adj_list[j].append(i)
                total_edges += 1

        if total_edges == 0:
            return [], angle_deg, aspect_ratio

        # --- Connected components in MST ---
        comp_id = [-1] * N
        num_comps = 0
        comp_pts = {}
        for start in range(N):
            if comp_id[start] == -1:
                stack_bfs = [start]
                comp_id[start] = num_comps
                comp_pts[num_comps] = [start]
                while stack_bfs:
                    cur = stack_bfs.pop()
                    for nb in adj_list[cur]:
                        if comp_id[nb] == -1:
                            comp_id[nb] = num_comps
                            comp_pts[num_comps].append(nb)
                            stack_bfs.append(nb)
                num_comps += 1

        def _comp_len(pt_indices):
            total = 0.0
            for idx_i in pt_indices:
                for nb_i in adj_list[idx_i]:
                    if nb_i > idx_i:
                        total += np.hypot(pts_sp_orig[idx_i][0] - pts_sp_orig[nb_i][0],
                                          pts_sp_orig[idx_i][1] - pts_sp_orig[nb_i][1])
            return total

        # Extract maximal chain segments for a given set of nodes (each edge visited once)
        def _extract_chains_from_nodes(node_set):
            sub_adj = {i: [nb for nb in adj_list[i] if nb in node_set] for i in node_set}
            sub_deg = {i: len(sub_adj[i]) for i in node_set}
            edge_visited = set()
            chains = []
            start_nodes = [i for i in node_set if sub_deg[i] == 1 or sub_deg[i] >= 3]
            if not start_nodes and len(node_set) > 0:
                start_nodes = [i for i in node_set if sub_deg[i] > 0][:1]

            for start in start_nodes:
                for nb in list(sub_adj[start]):
                    ek = frozenset({start, nb})
                    if ek in edge_visited:
                        continue
                    chain = [start, nb]
                    edge_visited.add(ek)
                    prev, curr = start, nb
                    while sub_deg[curr] == 2:
                        nxts = [x for x in sub_adj[curr] if x != prev]
                        if not nxts: break
                        nxt = nxts[0]
                        ek2 = frozenset({curr, nxt})
                        if ek2 in edge_visited: break
                        edge_visited.add(ek2)
                        chain.append(nxt)
                        prev, curr = curr, nxt
                    chains.append(chain)
            return chains

        # Identify main network component (largest total edge length)
        main_comp = max(comp_pts.keys(), key=lambda c: _comp_len(comp_pts[c]))
        main_chains = _extract_chains_from_nodes(set(comp_pts[main_comp]))

        # All raw segments of main component
        final_segments = []
        for ch in main_chains:
            if len(ch) >= 2:
                final_segments.append(pts_sp_orig[ch].copy())

        # Build target raster for main network
        target_mask = np.zeros((h_crop, w_crop), dtype=bool)
        for seg in final_segments:
            pts_cv = np.int32([np.round(seg)])
            seg_img = np.zeros((h_crop, w_crop), dtype=np.uint8)
            cv2.polylines(seg_img, pts_cv, isClosed=False, color=1, thickness=1)
            target_mask |= (seg_img > 0)

        from collections import deque
        def _bfs_to_target(start_pt, t_mask):
            sx, sy = int(round(start_pt[0])), int(round(start_pt[1]))
            if sx < 0 or sx >= w_crop or sy < 0 or sy >= h_crop or comp_crop[sy, sx] == 0:
                return None, float('inf')
            if t_mask[sy, sx]:
                return np.array([(sx, sy)], dtype=np.float32), 0.0

            visited = np.zeros((h_crop, w_crop), dtype=bool)
            parent = {}
            q = deque([(sx, sy)])
            visited[sy, sx] = True
            dirs = [(-1,-1),(-1,0),(-1,1),(0,-1),(0,1),(1,-1),(1,0),(1,1)]
            found = None
            while q:
                cx, cy = q.popleft()
                if t_mask[cy, cx]:
                    found = (cx, cy)
                    break
                for dx, dy in dirs:
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < w_crop and 0 <= ny < h_crop and not visited[ny, nx] and comp_crop[ny, nx] > 0:
                        visited[ny, nx] = True
                        parent[(nx, ny)] = (cx, cy)
                        q.append((nx, ny))

            if not found:
                return None, float('inf')
            path = []
            cur = found
            while cur != (sx, sy):
                path.append(cur)
                cur = parent[cur]
            path.append((sx, sy))
            path.reverse()

            path_arr = np.array(path, dtype=np.float32)
            diffs_p = np.diff(path_arr, axis=0)
            plen = float(np.sum(np.hypot(diffs_p[:, 0], diffs_p[:, 1])))
            return path_arr, plen

        # ── v35 TOPOLOGY-AWARE FRAGMENT CONNECTION ─────────────────────────
        # Key improvements over v34:
        # 1. One-endpoint-per-fragment default (second connection only if
        #    strong geometric evidence supports it).
        # 2. Explicit cycle-prevention via Union-Find on connected graph
        #    (but allowed when patch shape genuinely supports it).
        # 3. Directional-continuity score added to candidate ranking.
        # 4. Patch-shape descriptor (elongation) used to gate dual connections.
        # 5. All connections validated to stay inside comp_crop mask.
        # ───────────────────────────────────────────────────────────────────

        # Minimum fragment length (below this: discard completely)
        min_frag_len = max(step * 4.0, min_len_px * 0.4)

        # ── Helper: local tangent direction at an endpoint ──────────────────
        def _endpoint_tangent(ep, adj_node_indices, node_pts, look_ahead=4):
            """
            Return the unit tangent vector pointing *away from the spine interior*
            at endpoint `ep` (a 2-D float array [x, y]).
            `adj_node_indices` are the graph-neighbour indices of ep's node
            in pts_sp_orig. We walk up to `look_ahead` hops inward to get a
            stable direction estimate.
            """
            if not adj_node_indices:
                return np.array([0.0, 0.0])
            # pick the single neighbour (endpoints have degree 1)
            prev_pt = ep
            curr_idx = adj_node_indices[0]
            curr_pt  = pts_sp_orig[curr_idx]
            for _ in range(look_ahead - 1):
                nbs = [nb for nb in adj_list[curr_idx] if not np.allclose(pts_sp_orig[nb], prev_pt)]
                if not nbs:
                    break
                prev_pt, curr_idx = curr_pt, nbs[0]
                curr_pt = pts_sp_orig[curr_idx]
            tangent = ep - curr_pt          # points outward from interior
            norm = float(np.hypot(tangent[0], tangent[1]))
            if norm < 1e-6:
                return np.array([0.0, 0.0])
            return tangent / norm

        # ── Helper: directional alignment score ────────────────────────────
        def _direction_score(ep, tangent, path_arr):
            """
            Score (0..1) measuring how well the BFS path continues the
            fragment's local tangent direction at `ep`.
            Uses the dot product between the outward tangent and the
            initial direction of the connection path.
            """
            if path_arr is None or len(path_arr) < 2:
                return 0.0
            conn_dir = path_arr[1].astype(float) - path_arr[0].astype(float)
            conn_norm = float(np.hypot(conn_dir[0], conn_dir[1]))
            if conn_norm < 1e-6:
                return 0.0
            conn_dir /= conn_norm
            dot = float(np.dot(tangent, conn_dir))
            # Map [-1, 1] → [0, 1]; dot==1 means perfect alignment
            return float(np.clip((dot + 1.0) / 2.0, 0.0, 1.0))

        # ── Patch shape descriptor: elongation ─────────────────────────────
        # aspect_ratio is already computed above from PCA eigenvalues.
        # An elongated patch (aspect_ratio >= elongation_threshold) is treated
        # conservatively: dual connections are allowed only when the two landing
        # points are truly far apart AND the fragment is itself long.
        elongation_threshold = 2.5   # patch is "elongated" above this ratio

        # ── Union-Find for the connected graph (all pts, main + fragments) ──
        # We use a separate UF that tracks which pts are reachable from each
        # other through ACCEPTED connections, to prevent artificial cycles.
        # Nodes are indices 0..N-1 (same as adj_list).
        uf2_parent = list(range(N))
        uf2_rank   = [0] * N

        def _uf2_find(x):
            while uf2_parent[x] != x:
                uf2_parent[x] = uf2_parent[uf2_parent[x]]
                x = uf2_parent[x]
            return x

        def _uf2_union(a, b):
            ra, rb = _uf2_find(a), _uf2_find(b)
            if ra == rb:
                return False    # already connected
            if uf2_rank[ra] < uf2_rank[rb]:
                ra, rb = rb, ra
            uf2_parent[rb] = ra
            if uf2_rank[ra] == uf2_rank[rb]:
                uf2_rank[ra] += 1
            return True

        # Seed UF2 with the edges already in the MST
        for _i in range(N):
            for _j in adj_list[_i]:
                if _j > _i:
                    _uf2_union(_i, _j)

        # Helper: find the nearest spine-graph node to a pixel coordinate
        def _nearest_node_to_pixel(px_coord):
            """Return index of pts_sp_orig nearest to px_coord [x, y]."""
            diffs_n = pts_sp_orig - np.array(px_coord, dtype=np.float32)
            dists_n = diffs_n[:, 0]**2 + diffs_n[:, 1]**2
            return int(np.argmin(dists_n))

        # ── Main fragment loop ──────────────────────────────────────────────
        # Process each fragment component
        for c in comp_pts.keys():
            if c == main_comp:
                continue
            c_nodes = set(comp_pts[c])
            c_len = _comp_len(c_nodes)

            # Rule 1: Discard short fragments
            if c_len < min_frag_len or len(c_nodes) < 3:
                continue

            c_chains = _extract_chains_from_nodes(c_nodes)
            c_segs = [pts_sp_orig[ch].copy() for ch in c_chains if len(ch) >= 2]
            if not c_segs:
                continue

            # ── Identify fragment endpoints (leaf nodes) ────────────────────
            sub_adj_c = {i: [nb for nb in adj_list[i] if nb in c_nodes] for i in c_nodes}
            leaf_nodes = [i for i in c_nodes if len(sub_adj_c[i]) == 1]

            # Gather all genuine leaf endpoints; fall back to chain ends
            if len(leaf_nodes) >= 2:
                ep_nodes = leaf_nodes          # may be >2 for branched fragments
            elif len(c_segs[0]) >= 2:
                # single-chain fragment without clear leaves: use chain ends
                # find node indices for the chain's first and last points
                ep_nodes = []
                for ch in c_chains:
                    if len(ch) >= 1:
                        ep_nodes.append(ch[0])
                    if len(ch) >= 2 and ch[-1] != ch[0]:
                        ep_nodes.append(ch[-1])
                ep_nodes = list(dict.fromkeys(ep_nodes))  # deduplicate
                if not ep_nodes:
                    continue
            else:
                continue

            # ── Evaluate each endpoint: BFS path + composite score ──────────
            # Score = w_dist * (1 - dist_norm) + w_dir * dir_score
            # where dist_norm = dist / max_conn_dist
            w_dist = 0.6
            w_dir  = 0.4
            max_conn_dist = max(60.0, step * 20.0)

            candidates = []   # list of (score, ep_node_idx, path_arr, dist)
            for ep_node in ep_nodes:
                ep = pts_sp_orig[ep_node]
                # local tangent at this endpoint
                tangent = _endpoint_tangent(ep, sub_adj_c[ep_node], pts_sp_orig)

                path_arr, dist = _bfs_to_target(ep, target_mask)
                if path_arr is None or dist > max_conn_dist:
                    continue

                dist_norm = float(dist) / max_conn_dist
                dir_sc    = _direction_score(ep, tangent, path_arr)
                score     = w_dist * (1.0 - dist_norm) + w_dir * dir_sc

                candidates.append((score, ep_node, path_arr, dist))

            if not candidates:
                # No reachable endpoint → keep fragment only if it is long enough
                if c_len >= min_len_px:
                    final_segments.extend(c_segs)
                    for seg in c_segs:
                        pts_cv = np.int32([np.round(seg)])
                        seg_img = np.zeros((h_crop, w_crop), dtype=np.uint8)
                        cv2.polylines(seg_img, pts_cv, isClosed=False, color=1, thickness=1)
                        target_mask |= (seg_img > 0)
                continue

            # Sort best score first
            candidates.sort(key=lambda x: -x[0])

            # ── Decide: single or dual connection? ─────────────────────────
            # Default: connect via the BEST endpoint only.
            # Dual connection is allowed ONLY when ALL of the following hold:
            #   (a) at least 2 candidates with positive score exist
            #   (b) the two landing pixels on the target network are far apart
            #   (c) connecting both does NOT close a cycle in the graph (or the
            #       patch shape genuinely supports a cycle: non-elongated patch
            #       with the fragment itself being long enough to form a plausible
            #       closed structure)
            #   (d) the fragment itself is long (>= min_len_px), indicating it
            #       is a substantial structural element

            best = candidates[0]
            second = candidates[1] if len(candidates) >= 2 else None

            # Find nearest main-network node for cycle detection
            best_ep    = pts_sp_orig[best[1]]
            best_land  = best[2][-1]   # landing pixel on target mask
            best_land_node = _nearest_node_to_pixel(best_land)

            allow_dual = False
            if second is not None and c_len >= min_len_px:
                sec_ep   = pts_sp_orig[second[1]]
                sec_land = second[2][-1]
                sec_land_node = _nearest_node_to_pixel(sec_land)

                # (b) landing points must be well separated
                tgt_sep = float(np.hypot(best_land[0] - sec_land[0],
                                          best_land[1] - sec_land[1]))
                min_sep = max(20.0, c_len * 0.4)

                # (c) would connecting both create a cycle?
                # Cycle = best_land_node and sec_land_node already in same
                # UF2 component AND the fragment's nodes are also connected
                # to that component via the first connection.
                # We tentatively union best endpoint and check if second would close a cycle.
                _test_root_ep  = _uf2_find(best[1])
                _test_root_tgt = _uf2_find(best_land_node)
                # After connecting best, would sec_land_node be in same component?
                # (approximate: check whether best_land_node == sec_land_node's root)
                _would_cycle = (_uf2_find(best[1]) == _uf2_find(sec_land_node) or
                                _uf2_find(best_land_node) == _uf2_find(second[1]))

                # (d) patch shape: elongated patches only get dual connection when
                # the separation is very large (>= 60% of comp length) AND the
                # fragment itself is long
                if aspect_ratio >= elongation_threshold:
                    min_sep = max(min_sep, c_len * 0.6)

                if tgt_sep >= min_sep:
                    if not _would_cycle:
                        allow_dual = True
                    elif aspect_ratio < elongation_threshold and c_len >= min_len_px * 1.5:
                        # Non-elongated, geometrically substantial: allow even if
                        # it closes a cycle (e.g., genuine rectangular loop)
                        allow_dual = True

            # ── Build connection segments ───────────────────────────────────
            def _build_conn_seg(ep_pt, path_arr_c):
                """Convert BFS path to a simplified polyline segment."""
                tgt = path_arr_c[-1]
                if self._is_line_in_mask(ep_pt, tgt, comp_crop):
                    return np.array([ep_pt, tgt], dtype=np.float32)
                dec = max(1, int(step))
                dec_p = path_arr_c[::dec]
                if not np.array_equal(dec_p[-1], path_arr_c[-1]):
                    dec_p = np.vstack([dec_p, path_arr_c[-1]])
                return dec_p.astype(np.float32)

            conn_segs = []
            ep_nodes_connected = []

            # Connect the best endpoint unconditionally
            cs = _build_conn_seg(best_ep, best[2])
            if cs is not None:
                conn_segs.append(cs)
                ep_nodes_connected.append(best[1])
                _uf2_union(best[1], best_land_node)

            if allow_dual and second is not None:
                sec_ep_pt = pts_sp_orig[second[1]]
                cs2 = _build_conn_seg(sec_ep_pt, second[2])
                if cs2 is not None:
                    conn_segs.append(cs2)
                    ep_nodes_connected.append(second[1])
                    _uf2_union(second[1], _nearest_node_to_pixel(second[2][-1]))

            # ── Commit fragments and connections to final_segments ──────────
            connected_any = len(conn_segs) > 0
            if connected_any or c_len >= min_len_px:
                final_segments.extend(c_segs)
                final_segments.extend(conn_segs)
                # Update target_mask so subsequent fragments connect to new network
                for seg in c_segs:
                    pts_cv = np.int32([np.round(seg)])
                    seg_img = np.zeros((h_crop, w_crop), dtype=np.uint8)
                    cv2.polylines(seg_img, pts_cv, isClosed=False, color=1, thickness=1)
                    target_mask |= (seg_img > 0)

        # Final smooth & validation
        spine_segments_orig = []
        for seg in final_segments:
            if len(seg) < 2:
                continue
            seg_orig = seg.copy()
            if len(seg_orig) >= 3:
                for k in range(1, len(seg_orig) - 1):
                    cand = (seg_orig[k-1] + seg_orig[k] + seg_orig[k+1]) / 3.0
                    if self._is_line_in_mask(seg_orig[k-1], cand, comp_crop) and self._is_line_in_mask(cand, seg_orig[k+1], comp_crop):
                        seg_orig[k] = cand

            sub_segs = []
            curr_sub = [seg_orig[0]]
            for k in range(len(seg_orig) - 1):
                if self._is_line_in_mask(seg_orig[k], seg_orig[k+1], comp_crop):
                    curr_sub.append(seg_orig[k+1])
                else:
                    if len(curr_sub) >= 2:
                        sub_segs.append(np.array(curr_sub, dtype=np.float32))
                    curr_sub = [seg_orig[k+1]]
            if len(curr_sub) >= 2:
                sub_segs.append(np.array(curr_sub, dtype=np.float32))

            for sub in sub_segs:
                diffs_orig = np.diff(sub, axis=0)
                seg_len = np.sum(np.hypot(diffs_orig[:, 0], diffs_orig[:, 1]))
                if seg_len > max(3.0, min_len_px / 5.0):
                    spine_segments_orig.append(sub)

        # Douglas-Peucker spine simplification (v37)
        # Remove micro-zigzag noise from spine segments to ensure accurate polyline lengths.
        simplified_segments_orig = []
        for seg in spine_segments_orig:
            if len(seg) < 2:
                continue
            # Adaptive epsilon: proportional to segment length, clamped 1.5..4.0 px
            diffs_dp = np.diff(seg, axis=0)
            seg_len_dp = float(np.sum(np.hypot(diffs_dp[:, 0], diffs_dp[:, 1])))
            epsilon = float(np.clip(seg_len_dp * 0.015, 1.5, 4.0))
            seg_cv = seg.reshape((-1, 1, 2)).astype(np.float32)
            approx = cv2.approxPolyDP(seg_cv, epsilon, closed=False)
            approx = approx.reshape(-1, 2).astype(np.float32)
            if len(approx) >= 2:
                simplified_segments_orig.append(approx)
            else:
                simplified_segments_orig.append(seg)
        spine_segments_orig = simplified_segments_orig

        return spine_segments_orig, angle_deg, aspect_ratio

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

        # Indicate working status & show hourglass cursor (v36)
        self.set_status("Working... Classification in progress...")
        self.root.config(cursor="watch")
        self.canvas.config(cursor="watch")
        self.root.update()

        try:
            self._execute_fissure_detection()
        finally:
            self.root.config(cursor="")
            self.canvas.config(cursor="crosshair")

    def _execute_fissure_detection(self):

        # Reddish-brown / directional-texture fissure detection (v24)
        # Uses colour-ratio invariance instead of fixed HSV thresholds,
        # so detection is stable across dark shadows and bright highlights.
        working_img = self.img.copy()
        mask_rb_final = None

        # --- Step 1: Channel-ratio mask (illumination-invariant) ---
        # Physical invariant: reddish-brown always satisfies R > G > B
        # and red dominates green by a stable proportional margin.
        _B_rb, _G_rb, _R_rb = cv2.split(working_img.astype(np.float32))

        # Condition 1 – channel hierarchy with relative dominance threshold
        # R > G * 1.10  →  red is at least 10 % above green
        # G > B         →  green exceeds blue (rules out pure reds)
        # R > 50        →  suppress noisy near-black pixels
        _ratio_mask = (
            (_R_rb > _G_rb * 1.10) &
            (_G_rb > _B_rb) &
            (_R_rb > 50)
        ).astype(np.uint8) * 255

        # --- Step 2: CIELAB a* channel filter (light-level independent) ---
        # In OpenCV LAB, neutral grey = a* = 128; warm/reddish tones > 128.
        # Threshold at 132 gives a comfortable margin above neutral.
        _lab_rb = cv2.cvtColor(working_img, cv2.COLOR_BGR2LAB)
        _a_rb = _lab_rb[:, :, 1].astype(np.float32)  # a* channel (0-255, centre=128)
        _lab_mask = (_a_rb > 132).astype(np.uint8) * 255

        # --- Step 3: Fuse both conditions (logical AND) ---
        # Keeps only pixels that satisfy BOTH the spatial ratio invariant
        # AND the perceptual redness criterion – eliminates epiphyte overlap.
        _rb_seed = cv2.bitwise_and(_ratio_mask, _lab_mask)

        # --- Step 4: Vertical morphological chaining ---
        # Bridge small gaps along vertical fissure trajectories.
        _vert_K = max(9, int(round(self.current_pxcm * 0.15)))
        if _vert_K % 2 == 0: _vert_K += 1
        _vert_elem = cv2.getStructuringElement(cv2.MORPH_RECT, (3, _vert_K))
        _rb_chained = cv2.morphologyEx(_rb_seed, cv2.MORPH_CLOSE, _vert_elem)

        # --- Step 5: Geometric filter ---
        # Retain only vertically elongated components (H/W >= 2, min height).
        _min_h_px = max(5, int(round(self.current_pxcm * 0.30)))
        _n_rb, _rb_labels, _rb_stats, _ = cv2.connectedComponentsWithStats(
            _rb_chained, connectivity=8)
        _mask_geo = np.zeros_like(_rb_chained)
        for _ri in range(1, _n_rb):
            _rw = max(1, _rb_stats[_ri, cv2.CC_STAT_WIDTH])
            _rh = _rb_stats[_ri, cv2.CC_STAT_HEIGHT]
            _ra = _rb_stats[_ri, cv2.CC_STAT_AREA]
            # Keep: height >= min, aspect ratio H/W >= 2.0, min area
            if _rh >= _min_h_px and (_rh / _rw) >= 2.0 and _ra >= max(10, _min_h_px // 2):
                _mask_geo[_rb_labels == _ri] = 255

        # --- Step 6: Integration ---
        mask_rb_final = _mask_geo
        # NOTE: reddish_brown_detected is determined AFTER filtered_mask is built,
        # by sampling the actual mean BGR colour of fissure pixels (see below).

        # --- NEW K-MEANS COLOR SEGMENTATION FOR FISSURES ---
        # CHANGE 9: use working_img instead of self.img
        lab = cv2.cvtColor(working_img, cv2.COLOR_BGR2LAB)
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

        kernel_cm = float(self.kernel_slider.get())
        kernel_px = max(3, int(round(kernel_cm * self.current_pxcm)))
        if kernel_px % 2 == 0: kernel_px += 1
        
        struct_elem = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (kernel_px, kernel_px))
        cleaned_mask = cv2.morphologyEx(raw_mask, cv2.MORPH_CLOSE, struct_elem)
        cleaned_mask = cv2.morphologyEx(cleaned_mask, cv2.MORPH_OPEN, struct_elem)
        # --- V29: NEW "Light" fissure detection (beige/cream/greyish-pink/sand tones) ---
        # LAB-based dual-branch masking for light-coloured fissures
        _lab_v29 = cv2.cvtColor(working_img, cv2.COLOR_BGR2Lab)
        _L_v29 = _lab_v29[:, :, 0].astype(np.float32)   # 0-255 scale
        _A_v29 = _lab_v29[:, :, 1].astype(np.float32)   # 0-255, neutral=128
        _B_v29 = _lab_v29[:, :, 2].astype(np.float32)   # 0-255, neutral=128

        # Branch A: Dark reddish-brown (original mask_rb_final covers this)
        # Branch B: Light/beige/cream/sandy fissures
        #   - High lightness: L* > 110 (on OpenCV 0-255 scale)
        #   - Warm yellow shift: B* > 130 (yellow dominates over blue, neutral=128)
        #   - Muted redness (not oversaturated): A* between 128 and 145
        #   - Exclude cold grey/green epiphytes: A* must be >= 128 (not cool-shifted)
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

        # Vertical morphological chaining for light fissures
        _vert_K_light = max(9, int(self.current_pxcm * 0.15))
        if _vert_K_light % 2 == 0: _vert_K_light += 1
        _vert_elem_light = cv2.getStructuringElement(cv2.MORPH_RECT, (3, _vert_K_light))
        _light_fiss_chained = cv2.morphologyEx(_light_fiss_mask, cv2.MORPH_CLOSE, _vert_elem_light)

        # Geometric filter: keep only vertically elongated components (H/W >= 2.0)
        _min_h_px_light = max(5, int(round(self.current_pxcm * 0.30)))
        _n_lf, _lf_labels, _lf_stats, _ = cv2.connectedComponentsWithStats(
            _light_fiss_chained, connectivity=8)
        mask_light_final = np.zeros_like(_light_fiss_chained)
        for _lfi in range(1, _n_lf):
            _lfw = max(1, _lf_stats[_lfi, cv2.CC_STAT_WIDTH])
            _lfh = _lf_stats[_lfi, cv2.CC_STAT_HEIGHT]
            _lfa = _lf_stats[_lfi, cv2.CC_STAT_AREA]
            if _lfh >= _min_h_px_light and (_lfh / _lfw) >= 2.0 and _lfa >= max(10, _min_h_px_light // 2):
                mask_light_final[_lf_labels == _lfi] = 255

        # Fuse masks based on tone selection
        _tone = self.fissure_tone_var.get()
        if _tone == "Dark":
            # Use only K-means dark mask
            pass  # cleaned_mask already contains dark fissures only
        elif _tone == "Reddish-brown":
            # Use only the reddish-brown mask (formerly "Light")
            if mask_rb_final is not None and np.count_nonzero(mask_rb_final) > 0:
                cleaned_mask = mask_rb_final.copy()
            else:
                cleaned_mask = np.zeros(self.img.shape[:2], dtype=np.uint8)
        elif _tone == "Light":
            # NEW: use only the light/beige/cream/sandy mask
            if np.count_nonzero(mask_light_final) > 0:
                cleaned_mask = mask_light_final.copy()
            else:
                cleaned_mask = np.zeros(self.img.shape[:2], dtype=np.uint8)
        else:
            # "Mixed (Dark & Reddish-brown)" or default: combine dark + reddish-brown
            if mask_rb_final is not None:
                cleaned_mask = cv2.bitwise_or(cleaned_mask, mask_rb_final)

        # Top-1cm horizontal crack suppression removed (v21)

        dist_px = cv2.distanceTransform(cleaned_mask, cv2.DIST_L2, 5)
        dist_cm_map = (dist_px * 2.0) / self.current_pxcm

        min_area_cm2 = float(self.area_slider.get())
        min_area_px = min_area_cm2 * (self.current_pxcm ** 2)

        num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(cleaned_mask, connectivity=8)
        filtered_mask = np.zeros_like(cleaned_mask)
        min_spine_cm = float(self.width_slider.get())
        min_len_px = max(6, int(round(min_spine_cm * self.current_pxcm)))

        all_spines_global = []
        self.fissure_metrics = []
        self.fissure_spine_pts = {}
        total_length_px = 0.0

        fissure_id = 1
        for i in range(1, num_labels):
            area_px = stats[i, cv2.CC_STAT_AREA]
            if area_px < min_area_px:
                continue

            x, y, w, h, _ = stats[i]
            comp_crop = (labels[y:y+h, x:x+w] == i).astype(np.uint8) * 255

            # V30: Extract spines strictly within component mask (no contour hole filling)
            spine_segments, orientation_deg, aspect_ratio = self._extract_patch_spine(comp_crop, min_len_px)

            if not spine_segments:
                continue

            filtered_mask[labels == i] = 255

            spine_len_cm = 0.0
            widths_along_spine = []
            _spine_segs = []
            
            for seg in spine_segments:
                seg_global = seg + np.array([x, y], dtype=np.float32)
                all_spines_global.append(seg_global)
                _spine_segs.append([(float(pt[0]), float(pt[1])) for pt in seg_global])

                diffs = np.diff(seg_global, axis=0)
                seg_lens = np.hypot(diffs[:, 0], diffs[:, 1])
                spine_len_cm += float(np.sum(seg_lens) / self.current_pxcm)
                total_length_px += np.sum(seg_lens)

                spine_pts_int = np.clip(np.round(seg_global).astype(int), 0, [self.img.shape[1]-1, self.img.shape[0]-1])
                widths_along_spine.extend(dist_cm_map[spine_pts_int[:, 1], spine_pts_int[:, 0]])
            mean_width_cm = float(np.mean(widths_along_spine)) if len(widths_along_spine) > 0 else 0.0
            max_width_cm = float(np.max(widths_along_spine)) if len(widths_along_spine) > 0 else 0.0

            area_cm2 = float(area_px / (self.current_pxcm ** 2))
            cx, cy = centroids[i]

            self.fissure_metrics.append({
                "id": fissure_id,
                "cx_px": round(float(cx), 1),
                "cy_px": round(float(cy), 1),
                "area_cm2": round(area_cm2, 2),
                "length_cm": round(spine_len_cm, 2),
                "mean_width_cm": round(mean_width_cm, 2),
                "max_width_cm": round(max_width_cm, 2),
                "orientation_deg": round(float(orientation_deg), 1),
                "aspect_ratio": round(aspect_ratio, 2)
            })
            # V30: Spine segments are computed strictly inside their own component area
            self.fissure_spine_pts[fissure_id] = _spine_segs

            fissure_id += 1

        # --- FISSURE TONE DETERMINATION based on user selection ---
        _tone = self.fissure_tone_var.get()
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

        skel_map = np.zeros(self.img.shape[:2], dtype=np.uint16)
        for spine in all_spines_global:
            pts_cv = np.int32([spine])
            cv2.polylines(vis_skeleton, pts_cv, isClosed=False, color=255, thickness=line_thick_px)
            
            temp_skel = np.zeros(self.img.shape[:2], dtype=np.uint8)
            cv2.polylines(temp_skel, pts_cv, isClosed=False, color=1, thickness=1)
            skel_map += temp_skel

        # --- RIDGE MIDLINE COMPUTATION for X-index (v22) ---
        # Compute ridge midlines on the inter_fissure_mask area using the same
        # PCA-slice + MST method used for fissure spines.
        # This is done AFTER ridge_mask is finalised, so we must compute it there.
        # We pre-compute the ridge skeleton here after ridge/side classification.
        # (X-index will be set after ridge_mask is computed, see below)
        _ridge_spines_all = []  # populated after ridge classification
        self.ridge_spine_pts_list = []

        # CHANGE 7: V-index computation
        try:
            thin = cv2.ximgproc.thinning(vis_skeleton)
        except AttributeError:
            # fallback: use vis_skeleton as-is
            thin = vis_skeleton.copy()

        # Find branch points: pixels with >= 3 neighbors in skeleton
        branch_map = np.zeros(thin.shape, dtype=np.uint8)
        skbin = (thin > 0).astype(np.uint8)
        for dy in range(-1, 2):
            for dx in range(-1, 2):
                if dx == 0 and dy == 0: continue
                shifted = np.roll(np.roll(skbin, dy, axis=0), dx, axis=1)
                branch_map += shifted
        branch_pts = ((skbin > 0) & (branch_map >= 3)).astype(np.uint8) * 255

        # Remove X-crossing areas from branch_pts to get pure V-branches
        overlap_bin = (skel_map > 1).astype(np.uint8) * 255
        overlap_bin_u8 = (overlap_bin > 0).astype(np.uint8) * 255
        branch_pts_no_x = cv2.bitwise_and(branch_pts, cv2.bitwise_not(overlap_bin_u8))

        num_v, _, v_stats, _ = cv2.connectedComponentsWithStats(branch_pts_no_x, connectivity=8)
        v_index_count = 0
        for _vi in range(1, num_v):
            if v_stats[_vi, cv2.CC_STAT_AREA] >= 3:
                v_index_count += 1
        self.v_index = v_index_count

        smooth_radius = max(3, int(round(self.current_pxcm * 0.15)))
        min_island_px = min_area_px
        
        self.fissure_mask = self._smooth_and_deisland_mask(filtered_mask, min_island_px, smooth_radius)
        self.fissure_skeleton = vis_skeleton
        self.width_map = dist_cm_map

        # --- RIDGE & SIDE CLASSIFICATION LOGIC ---
        inter_fissure_mask = cv2.bitwise_not(self.fissure_mask)

        if not self.analyze_sides_var.get():
            self.ridge_mask = inter_fissure_mask.copy()
            self.side_mask = np.zeros_like(self.fissure_mask)
        else:
            # ── ENSEMBLE MULTI-TRANSFORM RIDGE/SIDE CLASSIFICATION (v17) ──────
            l_chan, _, _ = cv2.split(lab)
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
            for _ri2 in range(1, _rn):
                if _rs[_ri2, cv2.CC_STAT_AREA] >= _min_ridge_blob:
                    _ridge_clean[_rl == _ri2] = 255

            self.ridge_mask = _ridge_clean
            self.side_mask = cv2.subtract(inter_fissure_mask, self.ridge_mask)

            # Remove small side islands (speckles)
            _min_side_blob = max(int(min_area_px * 2), 30)
            _sn, _sl, _ss, _ = cv2.connectedComponentsWithStats(self.side_mask, connectivity=8)
            _side_clean = np.zeros_like(self.side_mask)
            for _si2 in range(1, _sn):
                if _ss[_si2, cv2.CC_STAT_AREA] >= _min_side_blob:
                    _side_clean[_sl == _si2] = 255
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

        # --- Ridge midline extraction & X-index (v22) ---
        _ridge_skel_img = np.zeros(self.img.shape[:2], dtype=np.uint8)
        _ridge_skel_map = np.zeros(self.img.shape[:2], dtype=np.uint16)
        _ridge_spines_all = []
        if self.ridge_mask is not None and np.count_nonzero(self.ridge_mask) > 0:
            _r_num, _r_labels, _r_stats, _ = cv2.connectedComponentsWithStats(
                self.ridge_mask, connectivity=8)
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
                _rc_segs, _, _ = self._extract_patch_spine(_rc, min_len_px)
                for _seg in _rc_segs:
                    _seg_g = _seg + np.array([_rx, _ry], dtype=np.float32)
                    _ridge_spines_all.append(_seg_g)
                    _pts_cv = np.int32([_seg_g])
                    cv2.polylines(_ridge_skel_img, _pts_cv, isClosed=False, color=255, thickness=line_thick_px)
                    _ts = np.zeros(self.img.shape[:2], dtype=np.uint8)
                    cv2.polylines(_ts, _pts_cv, isClosed=False, color=1, thickness=1)
                    _ridge_skel_map += _ts
                    self.ridge_spine_pts_list.append(_seg_g)

        self.ridge_skeleton = _ridge_skel_img

        # X-index: crossings of RIDGE midlines (clusters of >=5 overlap pixels)
        _roverlap_bin = (_ridge_skel_map > 1).astype(np.uint8) * 255
        _num_cross_r, _, _cross_stats_r, _ = cv2.connectedComponentsWithStats(_roverlap_bin, connectivity=8)
        x_index_count = 0
        for _ci in range(1, _num_cross_r):
            if _cross_stats_r[_ci, cv2.CC_STAT_AREA] >= 5:
                x_index_count += 1
        self.x_index = x_index_count

        self.recalculate_3d_side_geometry()

        self.export_csv_btn.config(state=tk.NORMAL)
        self.add_depth_btn.config(state=tk.NORMAL)
        self.save_bark_btn.config(state=tk.NORMAL)

        # Update grouped stats panel
        self.update_stats_display()

        # CHANGE 11: Compute ecological indices at the end of analysis
        self.compute_ecological_indices()

        _tone_disp = self.fissure_tone_var.get()
        if _tone_disp == "Mixed (Dark & Reddish-brown)":
            _tone_msg = "Mixed fissure tones (dark + reddish-brown)."
        elif _tone_disp == "Reddish-brown":
            _tone_msg = "Reddish-brown fissures."
        elif _tone_disp == "Light":
            _tone_msg = "Light-colored fissures (beige/cream/sandy)."
        else:
            _tone_msg = "Dark-colored fissures."
        status = f'Quantitative analysis complete.\n{_tone_msg}'
        self.set_status(status)
        self.refresh()

    # --------------------------------------------------------------------------
    # BLOCK 2.5b: ECOLOGICAL INDICES
    # --------------------------------------------------------------------------
    def compute_ecological_indices(self):
        """Compute ecological indices from analysis results."""
        pxcm = self.current_pxcm if self.current_pxcm else 1.0
        img_area_cm2 = (self.img.shape[0] * self.img.shape[1]) / (pxcm**2) if self.img is not None else 1.0

        # 1. Rugosity Index
        if self.estimated_3d_side_area_cm2 is not None and img_area_cm2 > 0:
            # Total 3D surface = ridge area (flat) + estimated 3D side area
            ridge_area = (np.count_nonzero(self.ridge_mask) / pxcm**2) if self.ridge_mask is not None else 0.0
            total_3d = ridge_area + (self.estimated_3d_side_area_cm2 or 0.0)
            self.rugosity_index = round(total_3d / img_area_cm2, 4) if img_area_cm2 > 0 else None
        else:
            self.rugosity_index = None

        # 2. Fissure Orientation Vector (circular std of orientations)
        if self.fissure_metrics:
            angles_rad = [np.radians(m["orientation_deg"]) for m in self.fissure_metrics]
            # Circular std: sqrt(-2 * log(R)) where R = mean resultant length
            sin_mean = np.mean(np.sin(angles_rad))
            cos_mean = np.mean(np.cos(angles_rad))
            R = np.sqrt(sin_mean**2 + cos_mean**2)
            R = min(R, 1.0 - 1e-10)
            circ_std_deg = round(float(np.degrees(np.sqrt(-2.0 * np.log(R)))), 2)
            self.fissure_orientation_vector = circ_std_deg
        else:
            self.fissure_orientation_vector = None

        # 3. Depth-to-Width Ratio
        if self.fissure_depths and self.fissure_metrics:
            mean_depth_cm = float(np.mean(list(self.fissure_depths.values())))
            mean_width_cm = float(np.mean([m["mean_width_cm"] for m in self.fissure_metrics]))
            if mean_width_cm > 0:
                self.depth_to_width_ratio = round(mean_depth_cm / mean_width_cm, 4)
            else:
                self.depth_to_width_ratio = None
        else:
            self.depth_to_width_ratio = None

        self.update_stats_display()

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

    def export_csv_results(self):
        if not self.fissure_metrics:
            messagebox.showwarning("Warning", "No analysis data available to export.")
            return

        default_name = self._get_default_filename("results", "csv")
        p = filedialog.asksaveasfilename(
            title="Export single-row CSV",
            initialfile=default_name,
            defaultextension=".csv",
            filetypes=[("CSV file", "*.csv"), ("All Files", "*.*")]
        )
        if not p: return

        try:
            pxcm = self.current_pxcm if self.current_pxcm else 1.0
            fname = os.path.basename(self.path) if self.path else "unknown_image"
            img_name = os.path.splitext(fname)[0]

            img_area_cm2 = (self.img.shape[0] * self.img.shape[1]) / (pxcm ** 2) if self.img is not None else 0.0
            img_area_m2 = img_area_cm2 / 10000.0  # 1 m² = 10000 cm²

            total_fissures = len(self.fissure_metrics)
            total_fissure_length_cm = sum(m["length_cm"] for m in self.fissure_metrics)
            mean_fissure_length_cm = (total_fissure_length_cm / total_fissures) if total_fissures > 0 else 0.0
            total_fissure_area_cm2 = sum(m["area_cm2"] for m in self.fissure_metrics)
            fissure_coverage_pct = (total_fissure_area_cm2 / img_area_cm2 * 100.0) if img_area_cm2 > 0 else 0.0
            mean_fissure_width_cm = float(np.mean([m["mean_width_cm"] for m in self.fissure_metrics])) if self.fissure_metrics else 0.0

            vert_count = sum(1 for m in self.fissure_metrics if 45.0 <= m["orientation_deg"] <= 135.0)
            vert_ratio_pct = (vert_count / total_fissures * 100.0) if total_fissures > 0 else 0.0

            x_index = self.x_index
            # CHANGE 8: V_Index in CSV
            v_index = self.v_index

            ridge_area_cm2 = (np.count_nonzero(self.ridge_mask) / (pxcm ** 2)) if self.ridge_mask is not None else 0.0
            ridge_coverage_pct = (ridge_area_cm2 / img_area_cm2 * 100.0) if img_area_cm2 > 0 else 0.0

            side_area_cm2 = (np.count_nonzero(self.side_mask) / (pxcm ** 2)) if self.side_mask is not None else 0.0
            side_coverage_pct = (side_area_cm2 / img_area_cm2 * 100.0) if img_area_cm2 > 0 else 0.0

            measured_depths_count = len(self.fissure_depths)
            mean_fissure_depth_cm = float(np.mean(list(self.fissure_depths.values()))) if self.fissure_depths else 0.0

            est_3d_side_area_cm2 = self.estimated_3d_side_area_cm2 if self.estimated_3d_side_area_cm2 is not None else 0.0
            ratio_3d_vs_2d = (est_3d_side_area_cm2 / side_area_cm2) if side_area_cm2 > 0 else 1.0

            meta = self.extra_metadata
            inner_bark_mm = ""
            if meta.get("Bark_thickness_mm") and measured_depths_count > 0:
                try:
                    inner_bark_mm = f"{float(meta['Bark_thickness_mm']) - (mean_fissure_depth_cm * 10.0):.4f}"
                except ValueError:
                    pass

            headers = [
                "Sample_ID", "Species", "Circumference_cm", "DBH_cm",
                "Bark_thickness_mm", "Inner_bark_thickness_mm", "Orientation", "Comment",
                "ID", "Image_Name", "Scale_px_per_cm", "Image_Area_cm2",
                "Total_Fissures", "Mean_Fissure_Length_cm", "Total_Fissure_Area_cm2",
                "Fissure_Coverage_pct", "Mean_Fissure_Width_cm", "Vertical_Orientation_Ratio_pct",
                "X_Index", "V_Index",
                "Fissure_Count_per_m2", "V_Index_per_m2", "X_Index_per_m2",
                "Ridge_Area_cm2", "Ridge_Coverage_pct",
                "Side_Area_cm2", "Side_Coverage_pct",
                "Measured_Depths_Count", "Mean_Fissure_Depth_cm",
                "Estimated_Side_3D_Area_cm2", "Ratio_3D_vs_2D",
                "Rugosity_Index", "Fissure_Orientation_Vector_deg",
                "Depth_Width_Ratio"
            ]

            row = [
                meta.get("ID", img_name),
                meta.get("Species", ""),
                meta.get("Circumference_cm", ""),
                meta.get("DBH_cm", ""),
                meta.get("Bark_thickness_mm", ""),
                inner_bark_mm,
                meta.get("Orientation", ""),
                meta.get("Comment", ""),
                img_name,
                fname,
                round(pxcm, 4),
                round(img_area_cm2, 4),
                total_fissures,
                round(mean_fissure_length_cm, 4),
                round(total_fissure_area_cm2, 4),
                round(fissure_coverage_pct, 4),
                round(mean_fissure_width_cm, 4),
                round(vert_ratio_pct, 4),
                x_index,
                v_index,
                round((total_fissures / img_area_m2) if img_area_m2 > 0 else 0.0, 4),
                round((v_index / img_area_m2) if img_area_m2 > 0 else 0.0, 4),
                round((x_index / img_area_m2) if img_area_m2 > 0 else 0.0, 4),
                round(ridge_area_cm2, 4),
                round(ridge_coverage_pct, 4),
                round(side_area_cm2, 4),
                round(side_coverage_pct, 4),
                measured_depths_count,
                round(mean_fissure_depth_cm, 4),
                round(est_3d_side_area_cm2, 4),
                round(ratio_3d_vs_2d, 6),
                self.rugosity_index if self.rugosity_index is not None else "",
                self.fissure_orientation_vector if self.fissure_orientation_vector is not None else "",
                self.depth_to_width_ratio if self.depth_to_width_ratio is not None else "",
            ]

            with open(p, 'w', newline='', encoding='utf-8') as f:
                writer = csv.writer(f)
                writer.writerow(headers)
                writer.writerow(row)

            messagebox.showinfo("Export Successful", f"CSV exported successfully:\n{os.path.basename(p)}")
            self.set_status(f"CSV exported: {os.path.basename(p)}")
        except Exception as e:
            messagebox.showerror("Export Error", f"Failed to export CSV:\n{str(e)}")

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
            with open(out_p, 'w', newline='', encoding='utf-8') as out_f:
                writer = csv.writer(out_f)
                header_written = False

                for f in files:
                    with open(f, 'r', encoding='utf-8', errors='replace') as in_f:
                        reader = csv.reader(in_f)
                        header = next(reader, None)
                        if header and not header_written:
                            writer.writerow(header)
                            header_written = True
                        for row in reader:
                            writer.writerow(row)

            messagebox.showinfo("Merge Successful", f"{len(files)} CSV file(s) merged successfully!\nSaved to: {os.path.basename(out_p)}")
            self.set_status(f"{len(files)} CSV files merged successfully.")
        except Exception as e:
            messagebox.showerror("Merge Error", f"Failed to merge CSV files:\n{str(e)}")

    def save_bark_session(self):
        """Save full analysis session to a .bark file (ZIP-based archive)."""
        if self.img is None:
            messagebox.showwarning("Warning", "No image loaded to save.")
            return

        default_name = self._get_default_filename("session", "bark")
        p = filedialog.asksaveasfilename(
            title="Save .bark session",
            initialfile=default_name,
            defaultextension=".bark",
            filetypes=[("Bark Session", "*.bark"), ("All Files", "*.*")]
        )
        if not p: return

        try:
            with zipfile.ZipFile(p, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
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

                pxcm = self.current_pxcm if self.current_pxcm else 1.0
                img_area_cm2 = (self.img.shape[0] * self.img.shape[1]) / (pxcm ** 2) if self.img is not None else 0.0
                img_area_m2 = img_area_cm2 / 10000.0
                fissure_count = len(self.fissure_metrics)
                total_fissure_length_cm = sum(m["length_cm"] for m in self.fissure_metrics)
                mean_fissure_length_cm = (total_fissure_length_cm / fissure_count) if fissure_count > 0 else 0.0

                # Session metadata
                session = {
                    "version": "32.0",
                    "current_pxcm": self.current_pxcm,
                    "original_path": self.path or "",
                    "fissure_tone": self.fissure_tone_var.get(),
                    "fissure_metrics": self.fissure_metrics,
                    "fissure_depths": {str(k): v for k, v in self.fissure_depths.items()},
                    "fissure_depth_records": getattr(self, "fissure_depth_records", []),
                    "x_index": int(self.x_index),
                    "v_index": int(self.v_index),
                    "fissure_count_per_m2": round((fissure_count / img_area_m2) if img_area_m2 > 0 else 0.0, 4),
                    "v_index_per_m2": round((self.v_index / img_area_m2) if img_area_m2 > 0 else 0.0, 4),
                    "x_index_per_m2": round((self.x_index / img_area_m2) if img_area_m2 > 0 else 0.0, 4),
                    "mean_fissure_length_cm": round(mean_fissure_length_cm, 4),
                    "estimated_3d_side_area_cm2": self.estimated_3d_side_area_cm2,
                    "analyze_sides": bool(self.analyze_sides_var.get()),
                    "slider_kernel": float(self.kernel_slider.get()),
                    "slider_area":   float(self.area_slider.get()),
                    "slider_width":  float(self.width_slider.get()),
                    "show_mask":  bool(self.show_mask_var.get()),
                    "show_ridge": bool(self.show_ridge_var.get()),
                    "show_side":  bool(self.show_side_var.get()),
                    "show_spine": bool(self.show_spine_var.get()),
                    "extra_metadata": self.extra_metadata,
                    "fissure_spine_pts": {str(k): v for k, v in self.fissure_spine_pts.items()},
                    "reddish_brown_detected": bool(self.reddish_brown_detected),
                    "rugosity_index": self.rugosity_index,
                    "fissure_orientation_vector": self.fissure_orientation_vector,
                    "depth_to_width_ratio": self.depth_to_width_ratio,
                    "ridge_spine_pts": [[list(pt) for pt in seg] for seg in self.ridge_spine_pts_list],
                }
                zf.writestr("session.json",
                            json.dumps(session, indent=2, ensure_ascii=False))

            messagebox.showinfo("Save Successful",
                                f".bark session saved:\n{os.path.basename(p)}")
            self.set_status(f".bark session saved: {os.path.basename(p)}")
        except Exception as e:
            messagebox.showerror("Save Error",
                                 f"Failed to save .bark session:\n{str(e)}")

    def load_bark_session(self):
        """Load a .bark session file and restore the full analysis state."""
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
            self.path         = session.get("original_path") or p
            self.img          = img
            self.raw_img      = img.copy()
            self.undo_img     = None
            self.undo_raw_img = None

            self.current_pxcm            = session.get("current_pxcm")
            self.fissure_metrics         = session.get("fissure_metrics", [])
            self.fissure_depths          = {int(k): v for k, v in session.get("fissure_depths", {}).items()}
            self.fissure_depth_records   = session.get("fissure_depth_records", [])
            self.x_index                 = session.get("x_index", 0)
            # CHANGE 8: restore v_index
            self.v_index                 = session.get("v_index", 0)
            self.fissure_tone_var.set(session.get("fissure_tone", ""))
            self.estimated_3d_side_area_cm2 = session.get("estimated_3d_side_area_cm2")
            self.extra_metadata = session.get("extra_metadata", self.extra_metadata)
            _raw_spts = session.get("fissure_spine_pts", {})
            self.fissure_spine_pts = {
                int(k): [[(float(pt[0]), float(pt[1])) for pt in seg] for seg in v]
                for k, v in _raw_spts.items()
            }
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
            self.ratio_3d_vs_2d          = 1.0
            self.reddish_brown_detected = session.get("reddish_brown_detected", False)
            _eco = session.get("ecological_indices", {}) if isinstance(session.get("ecological_indices"), dict) else {}
            self.rugosity_index = session.get("rugosity_index", _eco.get("rugosity_index", None))
            self.fissure_orientation_vector = session.get("fissure_orientation_vector", _eco.get("fissure_orientation_vector", None))
            self.depth_to_width_ratio = session.get("depth_to_width_ratio", _eco.get("depth_to_width_ratio", None))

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

            # ── Update UI ───────────────────────────────────────────────────
            has_analysis = len(self.fissure_metrics) > 0
            self.clear_canvas_btn.config(state=tk.NORMAL)
            if self.fissure_tone_var.get() in ("Dark", "Reddish-brown", "Mixed (Dark & Reddish-brown)", "Light"):
                self.detect_btn.config(state=tk.NORMAL)
            else:
                self.detect_btn.config(state=tk.DISABLED)
            self.crop_interactive_btn.config(state=tk.NORMAL)
            self.crop_margins_btn.config(state=tk.NORMAL)
            self.undo_crop_btn.config(state=tk.DISABLED)
            self.save_bark_btn.config(state=tk.NORMAL)
            self.export_csv_btn.config(state=tk.NORMAL if has_analysis else tk.DISABLED)
            self.export_canvas_btn.config(state=tk.NORMAL)
            self.add_depth_btn.config(state=tk.NORMAL if has_analysis else tk.DISABLED)
            self.update_rectification_ui_state()

            self.reset_view()
            self.update_calstatus()
            self.update_stats_display()
            self.refresh()  # ensure overlay + depth highlights are shown
            _tone_disp = self.fissure_tone_var.get()
            if _tone_disp == "Mixed (Dark & Reddish-brown)":
                _tone_msg = "Mixed fissure tones (dark + reddish-brown)."
            elif _tone_disp == "Reddish-brown":
                _tone_msg = "Reddish-brown fissures."
            elif _tone_disp == "Light":
                _tone_msg = "Light-colored fissures (beige/cream/sandy)."
            else:
                _tone_msg = "Dark-colored fissures."
            self.set_status(
                f".bark session loaded: {os.path.basename(p)}\n"
                f"Image: {img.shape[1]}×{img.shape[0]} px"
                + (f" | Scale: {self.current_pxcm:.2f} px/cm"
                   if self.current_pxcm else "")
                + f"\n{_tone_msg}"
            )
            self.refresh()

        except Exception as e:
            messagebox.showerror("Load Error",
                                 f"Failed to load .bark session:\n{str(e)}")


if __name__ == "__main__":
    root = tk.Tk()
    app = BarkMicroquadratAnalyzer(root)
    root.mainloop()
