/**
 * i18n/hu.js — Hungarian translations
 *
 * Keys are identical to en.js. Provide a Hungarian translation for every key.
 * Untranslated keys automatically fall back to English (see i18n/index.js).
 */

/** @type {Record<string, string>} */
const hu = {
  // ── Top bar & buttons ────────────────────────────────────
  'btn.loadRaw':          'Kép betöltése…',
  'btn.loadRectified':    'Rektifikált kép betöltése…',
  'btn.loadSession':      '.bark munkamenet megnyitása…',
  'btn.saveSession':      '.bark munkamenet mentése…',
  'btn.exportCsv':        'CSV exportálása…',
  'btn.exportCanvas':     'Vászon mentése PNG-ként…',
  'btn.mergeCsv':         'CSV összefűzés…',
  'btn.clearImage':       'Kép törlése',
  'btn.resetView':        'Visszaállítás',
  'btn.zoomIn':           'Nagyítás',
  'btn.zoomOut':          'Kicsinyítés',
  'btn.toggleAllOverlays': 'Összes réteg megjelenítése / elrejtése',

  // ── Workflow steps ────────────────────────────────────────
  'step.import':         'Importálás',
  'step.rectification':  'Rektifikáció',
  'step.cropping':       'Vágás',
  'step.analysis':       'Elemzés',
  'step.export':         'Export',

  // ── Section titles ────────────────────────────────────────
  'section.imageInfo':    'Képinformáció',
  'section.rectification':'2. Rektifikáció',
  'section.cropping':     '3. Vágás',
  'section.analysis':     '4. Kvantitatív elemzés',
  'section.viewOverlays': 'Nézet és rétegek',
  'section.parameters':   'Elemzési paraméterek',
  'section.scaleInfo':    'Lépték és kalibrálás',
  'section.statistics':   'Statisztikák',
  'section.export':       'Export',

  // ── Image info panel ──────────────────────────────────────
  'info.noImage':    'Nincs betöltött kép.',
  'info.filename':   'Fájlnév',
  'info.dimensions': 'Méretek',
  'info.format':     'Formátum',
  'info.filesize':   'Fájlméret',

  // ── Status bar ────────────────────────────────────────────
  'status.idle':     'Készenléti állapot',
  'status.loading':  'Betöltés…',
  'status.loaded':   'Kép betöltve',
  'status.error':    'Hiba',

  // ── Canvas area ───────────────────────────────────────────
  'canvas.ready':       'Készen áll. Töltsön be egy képet a kezdéshez.',
  'canvas.imageLoaded': 'Kép betöltve – görgővel nagyíthat, jobb egérgombbal pásztázhat.',

  // ── Drop zone ─────────────────────────────────────────────
  'dropzone.title':    'Töltsön be egy képet a kezdéshez',
  'dropzone.hint':     'Kattintson a „Kép betöltése…" gombra, vagy húzzon ide egy PNG / JPEG fájlt',
  'dropzone.formats':  'Támogatott: PNG, JPEG',
  'dropzone.dragActive': 'Engedje el a kép betöltéséhez',

  // ── Overlay toggles ───────────────────────────────────────
  'overlay.fissures':      'Repedések',
  'overlay.ridge':         'Gerinc',
  'overlay.side':          'Oldal',
  'overlay.fissureSpines': 'Repedés-gerincvonalak',
  'overlay.ridgeSpines':   'Gerinc-gerincvonalak',

  // ── Scale / calibration ───────────────────────────────────
  'scale.uncalibrated':   'Lépték: Kalibrálás nélkül',
  'scale.calibrated':     'Lépték: {value} px/cm',

  // ── Statistics ────────────────────────────────────────────
  'stats.noAnalysis':     'Még nem futott elemzés.',

  // ── Placeholder text ──────────────────────────────────────
  'placeholder.rectification':
    'A perspektíva-rektifikáció egy jövőbeli fázisban kerül megvalósításra.',
  'placeholder.cropping':
    'A vágóeszközök egy jövőbeli fázisban kerülnek megvalósításra.',
  'placeholder.analysis':
    'A tudományos képelemzés (repedésdetektálás, gerinc/oldal osztályozás stb.) egy jövőbeli fázisban kerül megvalósításra, OpenCV.js segítségével.',
  'placeholder.parameters':
    'Az elemzési paraméterek a tudományos csővezeték megvalósítása után lesznek elérhetők.',

  // ── Modal dialogs ─────────────────────────────────────────
  'modal.loadRectified.title':   'Rektifikált kép betöltése',
  'modal.loadRectified.prompt':  'Adja meg a kép teljes szélességét centiméterben (cm):',
  'modal.loadRectified.label':   'Képszélesség (cm)',
  'modal.ok':                    'OK',
  'modal.cancel':                'Mégse',

  // ── Toast messages ────────────────────────────────────────
  'toast.imageLoaded':       'Kép betöltve: {filename}',
  'toast.sessionLoaded':     'Munkamenet betöltve.',
  'toast.sessionSaved':      'Munkamenet mentve.',
  'toast.csvExported':       'CSV sikeresen exportálva.',
  'toast.canvasExported':    'Vászon exportálva PNG-ként.',
  'toast.formatUnsupported': 'Nem támogatott fájlformátum. Kérjük, PNG vagy JPEG fájlt használjon.',
  'toast.loadError':         'A kép betöltése sikertelen.',

  // ── Error messages ────────────────────────────────────────
  'error.noImage':      'Nincs betöltött kép.',
  'error.noAnalysis':   'Kérjük, először futtassa az elemzést.',
  'error.loadFailed':   'A fájl betöltése sikertelen.',
  'error.invalidWidth': 'Kérjük, adjon meg egy érvényes pozitív számot.',
};

export default hu;
