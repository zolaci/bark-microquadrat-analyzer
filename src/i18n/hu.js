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
  'btn.runAnalysis':       'Elemzés indítása',
  'btn.addDepth':          '+ Repedésmélység (kattintás)',
  'btn.metadata':          'További metaadatok…',
  'btn.clearAnalysis':     'Rétegek és maszkok törlése',
  'btn.setScale':          'Képszélesség megadása (cm)…',
  'btn.retryOpenCV':       'Újrapróbálás',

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
  'section.systemStatus': 'Rendszer és feldolgozás',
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
  'status.analyzing':'Elemzés folyamatban…',
  'status.complete': 'Elemzés kész',
  'status.error':    'Hiba',

  // ── OpenCV engine status ──────────────────────────────────
  'engine.uninitialized': 'OpenCV.js: Készenlét',
  'engine.loading':       'OpenCV.js: Betöltés…',
  'engine.ready':         'OpenCV.js: Kész',
  'engine.error':         'OpenCV.js: Hiba',

  // ── Progress stages ───────────────────────────────────────
  'progress.segmentation': 'Repedéstónusok szegmentálása…',
  'progress.components':   'Összefüggő komponensek azonosítása…',
  'progress.spines':       'Repedés-gerincvonalak kinyerése…',
  'progress.skeleton':     'Váz és V-index számítása…',
  'progress.smoothing':    'Repedésmaszk simítása…',
  'progress.ridgeSide':    'Gerinc és oldal régiók osztályozása…',
  'progress.ridgeSpines':  'Gerinc-gerincvonalak és X-index kinyerése…',
  'progress.complete':     'Elemzés befejezve.',

  // ── Canvas area ───────────────────────────────────────────
  'canvas.ready':          'Készen áll. Töltsön be egy képet a kezdéshez.',
  'canvas.imageLoaded':    'Kép betöltve – görgővel nagyíthat, jobb egérgombbal pásztázhat.',
  'canvas.addDepthPrompt': 'REPEDÉSMÉLYSÉG: Kattintson egy kék repedés-gerincvonalra a mélység (mm) megadásához. Kilépés: Esc.',

  // ── Drop zone ─────────────────────────────────────────────
  'dropzone.title':    'Töltsön be egy képet a kezdéshez',
  'dropzone.hint':     'Kattintson a „Kép betöltése…" gombra, vagy húzzon ide egy PNG / JPEG fájlt',
  'dropzone.formats':  'Támogatott: PNG, JPEG',
  'dropzone.dragActive': 'Engedje el a kép betöltéséhez',

  // ── Overlay toggles ───────────────────────────────────────
  'overlay.fissures':         'Repedések',
  'overlay.ridge':            'Gerinc',
  'overlay.side':             'Oldal',
  'overlay.fissureSpines':    'Repedés-gerincvonalak',
  'overlay.ridgeSpines':      'Gerinc-gerincvonalak',
  'overlay.maskLayerLabel':   'Maszkréteg',
  'overlay.maskFinal':        'Végső (simított)',
  'overlay.maskFused':        'Összevont nyers',
  'overlay.maskDark':         'Sötét (K-közép)',
  'overlay.maskReddishBrown': 'Vörösesbarna',
  'overlay.maskLight':        'Világos',

  // ── Analysis parameters ───────────────────────────────────
  'params.fissureTone':      'Repedés tónusa',
  'params.tonePlaceholder':  '-- Válasszon repedéstónust --',
  'params.toneDark':         'Sötét',
  'params.toneReddishBrown': 'Vörösesbarna',
  'params.toneMixed':        'Vegyes (Sötét és Vörösesbarna)',
  'params.toneLight':        'Világos',
  'params.kernelCm':         'Szerkezeti kernel (cm)',
  'params.minAreaCm2':       'Minimális repedésterület (cm²)',
  'params.minSpineLengthCm': 'Minimális gerinchossz (cm)',
  'params.analyzeSides':     'Oldalak elemzése (Gerinc / Oldal)',
  'params.hint':             'Töltsön be képet, adja meg a léptéket és válasszon tónust az elemzéshez.',
  'params.hintNeedImage':    'Először töltsön be egy képet.',
  'params.hintNeedScale':    'Adja meg a léptéket (képszélesség cm-ben) az elemzés előtt.',
  'params.hintNeedTone':     'Válasszon repedéstónust az elemzés engedélyezéséhez.',
  'params.hintNeedOpenCV':   'Várakozás az OpenCV.js inicializálására…',
  'params.hintReady':        'Készen áll a repedéselemzés futtatására.',

  // ── Scale / calibration ───────────────────────────────────
  'scale.uncalibrated':   'Lépték: Kalibrálás nélkül',
  'scale.calibrated':     'Lépték: {value} px/cm',

  // ── Statistics ────────────────────────────────────────────
  'stats.noAnalysis':        'Még nem futott elemzés.',
  'stats.patchInspector':    'Folt-vizsgáló',
  'stats.patchNone':         '-- Válasszon foltot --',
  'stats.patchOption':       '#{id}: {area} cm², hossz {len} cm, szél. {width} cm',
  'stats.fileInfoHeader':    '── FÁJLINFORMÁCIÓ ─────────────────',
  'stats.imageHeader':       '── KÉP ────────────────────────────',
  'stats.fissuresHeader':    '── REPEDÉSEK ──────────────────────',
  'stats.ridgeHeader':       '── GERINC ─────────────────────────',
  'stats.sideHeader':        '── OLDAL ──────────────────────────',
  'stats.recon3dHeader':     '── 3D REKONSTRUKCIÓ ───────────────',
  'stats.ecoHeader':         '── ÖKOLÓGIAI MUTATÓK ──────────────',
  'stats.scopeNoteHeader':   '── 2. FÁZIS HATÓKÖR ───────────────',
  'stats.scopeNoteBody':     'A gerinc/oldal osztályozás, X-index, 3D geometria és további ökológiai mutatók a következő fázisokban készülnek el.',
  'stats.fileLabel':         'Fájl',
  'stats.scaleLabel':        'Lépték',
  'stats.metaIdLabel':       'Azonosító',
  'stats.metaSpeciesLabel':  'Faj',
  'stats.metaCircLabel':     'Kerület',
  'stats.metaDbhLabel':      'DBH',
  'stats.metaBarkLabel':     'Teljes kéregvastagság',
  'stats.metaInnerBarkLabel':'Belső kéregvastagság',
  'stats.metaOrientLabel':   'Tájolás',
  'stats.metaCommentLabel':  'Megjegyzés',
  'stats.imageAreaLabel':    'Képterület',
  'stats.toneLabel':         'Repedés tónusa',
  'stats.countLabel':        'Repedések száma',
  'stats.countM2Label':      'Repedésszám/m²',
  'stats.totalAreaLabel':    'Összterület',
  'stats.meanLengthLabel':   'Átlagos hossz',
  'stats.coverageLabel':     'Borítottság',
  'stats.meanWidthLabel':    'Átlagos szélesség',
  'stats.vertRatioLabel':    'Függőleges arány',
  'stats.vIndexLabel':       'V-index',
  'stats.vIndexM2Label':     'V-index/m²',
  'stats.ridgeAreaLabel':    'Gerincterület',
  'stats.ridgeCoverageLabel':'Gerincborítottság',
  'stats.xIndexLabel':       'X-index',
  'stats.xIndexM2Label':     'X-index/m²',
  'stats.sideAreaLabel':     'Oldalterület (2D)',
  'stats.sideCoverageLabel': 'Oldalborítottság',
  'stats.depthsMeasuredLabel': 'Mért mélységek',
  'stats.meanDepthLabel':    'Átlagos mélység',
  'stats.est3dAreaLabel':    'Becsült 3D oldalterület',
  'stats.ratio3d2dLabel':    '3D/2D arány',
  'stats.ratio3d2dNote':     'oldal 3D/2D, ≥1',
  'stats.riLabel':           'Rücskösségi index (RI)',
  'stats.ovLabel':           'Orientációs vektor (σ)',
  'stats.dwLabel':           'Mélység/Szélesség arány (D/W)',
  'stats.runtimeLabel':      'Futási idő',
  'stats.patchCentroid':     'Súlypont',
  'stats.patchArea':         'Terület',
  'stats.patchLength':       'Gerinchossz',
  'stats.patchMeanWidth':    'Átlagos szélesség',
  'stats.patchMaxWidth':     'Maximális szélesség',
  'stats.patchOrientation':  'Orientáció',
  'stats.patchAspectRatio':  'Oldalarány',
  'stats.patchSegments':     'Gerincszakaszok',

  // ── Placeholder text ──────────────────────────────────────
  'info.analysisPhase2':
    'A repedésszegmentálás, gerincvonal-kinyerés és repedésmérések a jobb oldali Elemzési paraméterek panelen érhetők el. A gerinc/oldal osztályozás és a 3D mutatók a későbbi fázisokban készülnek el.',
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
  'modal.depth.title':           'Repedésmélység mérése',
  'modal.depth.prompt':          'Adja meg a gerincszakasz mért mélységét milliméterben (mm):',
  'modal.depth.label':           'Mélység (mm, 0.1–500.0)',
  'modal.metadata.title':        'További metaadatok',
  'modal.metadata.id':           'Azonosító',
  'modal.metadata.species':      'Faj',
  'modal.metadata.circumference':'Kerület (cm)',
  'modal.metadata.dbh':          'DBH (cm)',
  'modal.metadata.barkThickness':'Teljes kéregvastagság (mm)',
  'modal.metadata.orientation':  'Tájolás',
  'modal.metadata.north':        'Észak',
  'modal.metadata.south':        'Dél',
  'modal.metadata.comment':      'Megjegyzés',
  'modal.save':                  'Mentés',
  'modal.ok':                    'OK',
  'modal.cancel':                'Mégse',
  'context.cancelDepth':         'Mélységmérés törlése #{id} ({depthMm} mm)',

  // ── Toast messages ────────────────────────────────────────
  'toast.imageLoaded':       'Kép betöltve: {filename}',
  'toast.sessionLoaded':     'Munkamenet betöltve.',
  'toast.sessionSaved':      'Munkamenet mentve.',
  'toast.csvExported':       'CSV sikeresen exportálva.',
  'toast.canvasExported':    'Vászon exportálva PNG-ként.',
  'toast.formatUnsupported': 'Nem támogatott fájlformátum. Kérjük, PNG vagy JPEG fájlt használjon.',
  'toast.loadError':         'A kép betöltése sikertelen.',
  'toast.analysisDone':      'Elemzés kész: {count} repedés észlelve (V-index: {vIndex}).',
  'toast.analysisCleared':   'Rétegek és maszkok törölve.',
  'toast.scaleUpdated':      'Lépték kalibrálva: {value} px/cm.',
  'toast.analysisError':     'Az elemzés sikertelen: {message}',
  'toast.depthRecorded':     '#{fid}. repedés: mélység = {depthMm} mm ({lenCm} cm szakaszon). Összesen: {total}',
  'toast.depthRemoved':      '#{id}. mélységmérés törölve. Hátralévő: {remaining}',
  'toast.metadataSaved':     'Metaadatok mentve.',

  // ── Error messages ────────────────────────────────────────
  'error.noImage':        'Nincs betöltött kép.',
  'error.noScale':        'Az elemzéshez kalibrált lépték (px/cm) szükséges.',
  'error.noTone':         'Kérjük, először válasszon repedéstónust.',
  'error.opencvNotReady': 'Az OpenCV.js még nem áll készen.',
  'error.noAnalysis':     'Kérjük, először futtassa az elemzést.',
  'error.loadFailed':   'A fájl betöltése sikertelen.',
  'error.invalidWidth': 'Kérjük, adjon meg egy érvényes pozitív számot.',
};

export default hu;
