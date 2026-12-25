/**
 * i18n/hu.js — Hungarian translations
 *
 * Keys are identical to en.js. Provide a Hungarian translation for every key.
 * Untranslated keys automatically fall back to English (see i18n/index.js).
 */

/** @type {Record<string, string>} */
const hu = {
  // ── Top bar & buttons ────────────────────────────────────
  'batch.open': "Mappa megnyitása kötegelt elemzéshez",
  'batch.ready': "Kötegelt elemzés indítása ({total} kép)",
  'batch.running': "Kötegelt elemzés leállítása ({done}/{total} kész)",
  'batch.stopping': "Leállítás… (az aktuális kép még elkészül)",
  'batch.paused': "Kötegelt elemzés folytatása ({done}/{total} kész)",
  'batch.finished': "A kötegelt elemzés befejeződött. Elemzett és mentett képek (.bark + .csv): {saved}/{total}",
  'batch.failed': "Nem mentett képek:",
  'batch.more': "… és még {n} kép",
  'batch.none': "Nem található támogatott kép.",
  'batch.width': "Képek száma: {n}. Adja meg a közös szélességet cm-ben (0,1–1000).",
  'batch.invalid': "A szélesség 0,1 és 1000 cm közé essen.",
  'batch.duplicate': "Az azonos nevű, eltérő kiterjesztésű képek (pl. {name}) eredményei felülírják egymást. Folytatja?",
  'batch.exists': "Már {n} képhez megvan mindkét fájl. 1 = az összes felülírása, 2 = ezek kihagyása, Mégse = visszalépés.",
  'batch.all': "Már minden képhez van eredmény.",
  'batch.preview': "Az első kép nem jeleníthető meg. Az indításhoz válasszon színárnyalatot.",
  'batch.zip': "Válasszon képeket. A végén egy ZIP-fájlban töltheti le az eredményeket. A korábbi fájlok nem ellenőrizhetők.",
  'batch.leave': 'Kilép a szüneteltetett elemzésből ({done}/{total})? A mentett eredmények megmaradnak.',
  'batch.leaveZip': "Kilép a szüneteltetett elemzésből ({done}/{total})? A még le nem töltött ZIP tartalma elvész.",
  'batch.error': "Kötegelt elemzési hiba: {reason}",
  'batch.read': "A kép nem olvasható.",
  'batch.empty': "Nem található repedés.",
  'btn.loadRaw':          'Kép betöltése…',
  'btn.loadRectified':    'Rektifikált kép betöltése…',
  'btn.loadSession':      '.bark munkamenet megnyitása…',
  'btn.saveSession':      '.bark munkamenet mentése…',
  'btn.exportCsv':        'CSV exportálása…',
  'btn.exportCanvas':     'Vászon mentése PNG-ként…',
  'btn.mergeCsv':         'CSV összefűzés…',
  'btn.help':             'Súgó',
  'btn.about':            'Névjegy',
  'btn.clearImage':       'Kép törlése',
  'btn.resetView':        'Visszaállítás',
  'btn.zoom':             'Nagyító keret',
  'btn.zoomActive':       'Nagyító keret (Aktív)',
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
  'status.detectingTicks': 'Beosztások detektálása…',
  'status.rectifying': 'Rektifikáció folyamatban…',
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
  'canvas.drawPolylinePrompt': '{target} VONALZÓ RAJZOLÁSA (#{num}): Bal kattintás: pontok hozzáadása • Jobb kattintás: befejezés.',
  'canvas.editPointsPrompt': 'OSZTÁSVONALAK SZERKESZTÉSE: Mozgassa az egeret a vonalzó fölé az előnézethez • Bal kattintás: hozzáadás • Jobb kattintás: törlés.',
  'canvas.editPointsDone':   'Osztáspontok szerkesztése befejezve. Kattintson a „Lépték kalibrálása (2 pont)” gombra.',
  'canvas.calibP1Prompt':    'KALIBRÁLÁS – 1. PONT: Kattintson az 1. referencia-osztásvonalra.',
  'canvas.calibP2Prompt':    'KALIBRÁLÁS – 2. PONT: Kattintson a 2. referencia-osztásvonalra.',
  'canvas.cropPrompt':       'INTERAKTÍV VÁGÁS: Kattintson és húzzon egy téglalapot a képen a vágáshoz.',
  'canvas.zoomBoxPrompt':    'NAGYÍTÁSI TERÜLET: Húzzon egy téglalapot a vásznon a nagyításhoz. A kikapcsoláshoz kattintson ismét a Nagyító gombra.',
  'canvas.zoomBoxDisabled':  'Nagyító keret mód kikapcsolva.',
  'canvas.modeCanceled':     'Aktív mód megszakítva.',

  // ── Drop zone ─────────────────────────────────────────────
  'dropzone.title':    'Töltsön be egy képet a kezdéshez',
  'dropzone.hint':     'Kattintson a „Kép betöltése…" gombra, vagy húzzon ide egy PNG / JPEG / TIFF / BMP fájlt',
  'dropzone.formats':  'Támogatott: PNG, JPEG, TIFF, BMP',
  'dropzone.dragActive': 'Engedje el a kép betöltéséhez',

  // ── Overlay toggles ───────────────────────────────────────
  'overlay.fissures':         'Repedések',
  'overlay.ridge':            'Gerinc',
  'overlay.side':             'Oldal',
  'overlay.fissureSpines':    'Repedés-gerincvonalak',
  'overlay.ridgeSpines':      'Gerinc-gerincvonalak',
  'overlay.vxFissure': 'Repedés',
  'overlay.vxSegments': 'V / X gerincvonalszakaszok',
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

  // ── Rectification & Cropping ──────────────────────────────
  'rect.drawTop':          '1. Vonalzó útvonal rajzolása (FELSŐ)',
  'rect.drawBottom':       '1. Vonalzó útvonal rajzolása (ALSÓ)',
  'rect.drawDone':         '1. Vonalzó útvonal rajzolása (Kész)',
  'rect.drawIdle':         '1. Vonalzó útvonal rajzolása',
  'rect.sensitivity':      'Osztásdetektálási érzékenység (%)',
  'rect.editPoints':       'Osztáspontok szerkesztése (+/-)',
  'rect.finishEditPoints': 'Osztáspontok szerkesztésének befejezése',
  'rect.calibrate':        'Lépték kalibrálása (2 pont)',
  'rect.clearRuler':       'Aktív vonalzó törlése',
  'rect.execute':          '2. Rektifikáció végrehajtása',
  'rect.calStatusDefault': 'Kalibrálás: 0 / 2 vonalzó megadva',
  'rect.calStatusCount':   'Kalibrálás: {count} / 2 vonalzó megadva',
  'rect.calStatusCalibrated': 'Lépték: {value} px/cm (Kalibrálva)',
  'rect.pointsNone':       'Aktív pontok: Nincs',
  'rect.pointsSummary':    'Aktív pontok ({count}): {list}',
  'rect.pointsMore':       '… (+{extra} további)',
  'crop.drawRect':         'Vágási téglalap rajzolása',
  'crop.topMargin':        'Felső margó (mm):',
  'crop.bottomMargin':     'Alsó margó (mm):',
  'crop.applyMargins':     'Vágás margók alapján',
  'crop.undo':             'Utolsó vágás visszavonása',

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
  'modal.calib.title':           'Lépték kalibrálása',
  'modal.calib.prompt':          'Adja meg a kiválasztott pontok közötti valós távolságot cm-ben ({intervals} osztásköz):',
  'modal.calib.label':           'Távolság (cm)',
  'modal.save':                  'Mentés',
  'modal.ok':                    'OK',
  'modal.cancel':                'Mégse',
  'modal.help.title':            'Felhasználói kézikönyv',
  'modal.help.body':
    'KÉREG MIKROKVADRÁT KVANTITATÍV ELEMZŐ v50\n' +
    '===========================================\n\n' +
    '1. REKTIFIKÁCIÓ ÉS VÁGÁS:\n' +
    '   - Töltsön be képet (PNG, JPEG, TIFF, BMP), rajzolja meg a felső és alsó vonalzó útvonalát.\n' +
    '   - Az osztásvonalak sorszámozva jelennek meg a vásznon.\n' +
    '   - Kalibrálja a léptéket 2 ponttal (cm), majd futtassa a perspektíva-rektifikációt.\n' +
    '   - Interaktív és margóalapú vágás (mm) 1 lépéses visszavonással.\n\n' +
    '2. ELŐRE REKTIFIKÁLT KÉP ELEMZÉSE:\n' +
    '   - Kattintson a „Rektifikált kép betöltése…" gombra, és adja meg a képszélességet cm-ben.\n\n' +
    '3. KVANTITATÍV SZEGMENTÁLÁS (GERINC ÉS OLDAL):\n' +
    '   - Futtassa az elemzést a repedések (piros) és gerincvonalak (kék) kinyeréséhez.\n' +
    '   - A statisztika külön mutatja a repedések és a gerincek V és X pontjainak számát és négyzetméterenkénti sűrűségét.\n' +
    '   - Ha az „Oldalak elemzése” aktív: 6-mutatós együttes és K-közép segítségével elkülöníti a Gerinc (zöld) és Oldal (magenta) régiókat.\n\n' +
    '4. REPEDÉSMÉLYSÉG ÉS 3D OLDALFELÜLET:\n' +
    '   - Kattintson a „+ Repedésmélység (kattintás)” gombra, majd válasszon egy kék repedés-gerincvonalat.\n' +
    '   - Adja meg a mért mélységet mm-ben (<= 2 cm szakaszokon 3D oldalgeometria, RI és D/W számítás).\n\n' +
    '5. MUNKAMENET, EXPORT ÉS CSV ÖSSZEFŰZÉS:\n' +
    '   - .bark ZIP munkamenet mentése/betöltése, 38 oszlopos UTF-8 CSV export, több CSV összefűzése, vászon PNG mentése.' +
    "\n" +
    "\n" +
    "6. V ÉS X PONTOK\n" +
    "A „V / X gerincvonalszakaszok” jelölőnégyzet sárgával mutatja a V, türkizzel az X pontokat. A PNG-re is rákerülnek. Kikapcsolt állapotban is megjelenik az adott pont címkéje, ha fölé viszi az egeret.\n" +
    "A V_Index és az X_Index összesített érték. Az új oszlopok külön a repedésekre és a gerincekre adják meg a kétféle pont számát: V_Index_Fissure, X_Index_Fissure, V_Index_Ridge, X_Index_Ridge. A .bark fájl az elemzés verzióját (analysis_version) és a gerincvonalak beállításait (spine_settings) is tárolja.\n" +
    "\n" +
    "7. KÖTEGELT ELEMZÉS\n" +
    "Nyissa meg az előre rektifikált képek mappáját, adja meg a közös szélességet cm-ben, válasszon színárnyalatot, majd indítsa el az elemzést. A leállítás az aktuális kép után lép érvénybe. Folytatáskor az új beállítások a hátralévő képekre vonatkoznak. A .bark és .csv fájlok a képek mellé kerülnek. Ha a böngésző nem támogatja a mappaválasztást, jelöljön ki több képet, és várja meg a ZIP letöltését.",
  'modal.about.title':           'Névjegy',
  'modal.about.author':          'Készítő: László Zoltán\nEötvös Loránd Tudományegyetem\nNövényrendszertani, Ökológiai és Elméleti Biológiai Tanszék.',
  'context.cancelDepth':         'Mélységmérés törlése #{id} ({depthMm} mm)',

  // ── Toast messages ────────────────────────────────────────
  'toast.imageLoaded':       'Kép betöltve: {filename}',
  'toast.sessionLoaded':     'Munkamenet betöltve.',
  'toast.sessionSaved':      'Munkamenet mentve.',
  'toast.csvExported':       'CSV sikeresen exportálva.',
  'toast.csvMerged':         '{files} CSV fájl összefűzve ({rows} sor).',
  'toast.csvMergedMismatch': '{files} CSV fájl összefűzve ({rows} sor). Eltérő fejléc: {mismatched}',
  'toast.canvasExported':    'Vászon exportálva PNG-ként.',
  'toast.formatUnsupported': 'Nem támogatott fájlformátum. Kérjük, PNG, JPEG, TIFF vagy BMP fájlt használjon.',
  'toast.loadError':         'A kép betöltése sikertelen.',
  'toast.analysisDone':      'Elemzés kész: {count} repedés észlelve (V-index: {vIndex}).',
  'toast.analysisCleared':   'Rétegek és maszkok törölve.',
  'toast.scaleUpdated':      'Lépték kalibrálva: {value} px/cm.',
  'toast.analysisError':     'Az elemzés sikertelen: {message}',
  'toast.depthRecorded':     '#{fid}. repedés: mélység = {depthMm} mm ({lenCm} cm szakaszon). Összesen: {total}',
  'toast.depthRemoved':      '#{id}. mélységmérés törölve. Hátralévő: {remaining}',
  'toast.metadataSaved':     'Metaadatok mentve.',
  'toast.ticksDetected':     'Vonalzó: {count} osztáspont észlelve. Szükség esetén szerkessze, majd kattintson a „Lépték kalibrálása (2 pont)” gombra.',
  'toast.rulerTopCalibrated': 'Felső vonalzó kalibrálva! Most rajzolja meg az alsó (ALSÓ) vonalzót.',
  'toast.bothRulersCalibrated': 'Mindkét vonalzó kalibrálva! Kattintson a „2. Rektifikáció végrehajtása” gombra.',
  'toast.rulerCleared':      'Aktív vonalzó törölve.',
  'toast.rectified':         'Rektifikáció sikeres! Méret: {w}×{h} px, Lépték: {scale} px/cm.',
  'toast.croppedInteractive':'Kép interaktívan vágva ({w}×{h} px).',
  'toast.croppedMargins':    'Margóvágás alkalmazva ({w}×{h} px).',
  'toast.cropUndone':        'Vágás visszavonva. Visszaállított méret: {w}×{h} px.',

  // ── Error messages ────────────────────────────────────────
  'error.noImage':        'Nincs betöltött kép.',
  'error.noScale':        'Az elemzéshez kalibrált lépték (px/cm) szükséges.',
  'error.noTone':         'Kérjük, először válasszon repedéstónust.',
  'error.opencvNotReady': 'Az OpenCV.js még nem áll készen.',
  'error.noAnalysis':     'Kérjük, először futtassa az elemzést.',
  'error.loadFailed':   'A fájl betöltése sikertelen.',
  'error.invalidWidth': 'Kérjük, adjon meg egy érvényes pozitív számot.',
  'error.needTwoPolylinePts': 'A vonalzó útvonalához legalább 2 pont szükséges!',
  'error.needTwoTicks':    'A kalibráláshoz legalább 2 detektált pont szükséges!',
  'error.sameCalibPoint':  'Nem választható ki ugyanaz a pont kétszer!',
  'error.rectNeedTwoRulers': 'Mindkét vonalzónak legalább 2 kalibrált pontra van szüksége.',
  'error.rectInvalidRange': 'Érvénytelen átfedő vonalzótartomány.',
  'error.cropNeedScale':   'Először kalibrálja a léptéket a milliméter alapú vágáshoz!',
  'error.cropInvalidMargins': 'Érvénytelen margóérték. Adjon meg nemnegatív számokat (mm-ben).',
  'error.cropExceedsHeight': 'A margók meghaladják a kép rendelkezésre álló magasságát!',
  'error.cropTooSmall':    'A vágási kijelölésnek legalább 10 × 10 pixel méretűnek kell lennie.',
};

export default hu;
