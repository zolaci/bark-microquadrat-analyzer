# Bark Microquadrat Analyzer · A v53 műszaki és módszertani leírása

Az útmutató az alkalmazott méréseket, ökológiai értelmezésüket és a szoftver megvalósítását ismerteti. A mintavételi egység a kalibrált, kivágott fénykép. A területek a képsíkra vetített területek, kivéve a külön jelölt 3D-becsléseket.

## 1. Mintavétel és ökológiai értelmezés

Rögzítse a fa azonosítóját, faját, kerületét vagy mellmagassági átmérőjét, a kéregvastagságot, az égtájat, a mintavételi magasságot és az időpontot. Külön mező hiányában használja a megjegyzést. A törzs tengelye álljon függőlegesen. A csoportokban legyen összehasonlítható a látómező, a felbontás, a nedvesség, a megvilágítás és a feldolgozás. Az árnyék, a nedves kéreg, a zuzmó vagy a vonalzó repedésnek látszhat. Őrizze meg az eredeti képeket is.

A repedésborítás a repedések vetületi részarányát mutatja. A szegélysűrűség a repedések és környezetük érintkezési határát jellemzi. Az elágazások és a körülzárt gerincek sűrűsége a hálózat tagoltságát jelzi. A mélység és az oldalfelület alapján becsülhető a védett terek mérete és a többletfelület. Ezekkel a jellemzőkkel a búvóhelyekre, a vízvisszatartásra vagy a megtelepedésre vonatkozó hipotézisek fogalmazhatók meg. Vizsgálatukhoz önálló biológiai vagy mikroklíma-adatok is kellenek.

A kivágás ágakat csonkolhat és zárt gerincfoltot nyithat meg. Használjon hasonló méretű mintaterületeket. Az ugyanarról a fáról készült képeket egymásba ágyazott mintákként kezelje. Közölje a fák számát, a mintavételi tervet, a kizárásokat, a megmért hossz arányát és a beállítások hatását. Összehasonlítás előtt ellenőrizze a maszkokat függetlenül megjelölt mintaképeken.

## 2. Kalibrálás és mértékegységek

W cm széles, Nₓ oszlopból álló képnél a lépték p = Nₓ / W pixel/cm. A kép területe A = NₓNᵧ / p² cm². Egy n pixeles osztály területe n / p² cm², borítása 100n / (NₓNᵧ) százalék. C darab objektum sűrűsége 10 000C / A darab/m². A hossz a léptékkel, a terület annak négyzetével fordítottan arányos.

Nyers képen a src/algorithms/rectification.js mintavételezi a rajzolt vonalzókat, simítja a jelet és megkeresi a csúcsokat. Kalibrálás előtt pótolja a hiányzó osztásjeleket. Az i és j sorszámú jelek d cm távolságánál az osztásköz d / |j − i|. A program mindkét vonalzón közös vízszintes centiméterértékekhez interpolálja a képpontokat. A kimeneti sorokat a két vonalzó közötti interpoláció adja. Az OpenCV köbös interpolációval mintavételezi újra a képet. A takart felszínek így sem állíthatók helyre.

## 3. Szegmentálás és maszkok

A js/v53/analysis.js ellenőrzi a bemenetet, majd v53 módban hívja a js/pipeline/analysis_v50.js eljárásait. A src/algorithms/segmentation.js Lab színtérbe alakítja a képet. Sötét tónusnál kétoldali szűrés és négycsoportos k-közép osztályozás után a legsötétebb csoportot választja ki, és korrigálja az oldalsó megvilágítás hatását. Az elliptikus zárást nyitás követi. A kernel mérete a Kernel_cm × p értékből származó páratlan szám, legalább három pixel.

A vörösesbarna és a világos mód színfeltételeket használ. A js/v53/colour.js közel 0,15 cm-es léptékben kapcsolja össze a jelölteket vízszintesen, függőlegesen és mindkét átló mentén. A vegyes mód a sötét és vörösesbarna találatokat egyesíti. A nyolcszomszédos összefüggő foltokat a minimális terület és középvonalhossz szűri. A kernel alapértéke 0,05 cm, a területé 0,15 cm², a hosszé 0,05 cm. Kis felbontásnál a pixelre kerekítés elfedheti a finom beállítások hatását.

Az oldalak elemzésekor a src/algorithms/ridgeSideClassify.js a világosságot, a helyi kontrasztjavítás utáni világosságot, a szűrt szürkeárnyalatot, a repedéstől mért távolságot, a nagyobb léptékű világosságot és a helyi simaságot egyesíti. A távolság súlya 1,5. Két csoport alapján választja el a gerinceket az oldalaktól. A szigetek átsorolása és a határok simítása során megmaradnak a középvonalak magjai. Oldalelemzés nélkül a repedéseken kívüli terület gerinc lesz. A végleges maszkok minden pixelt pontosan egy osztályba sorolnak.

## 4. Középvonalak, szélesség és foltazonosítás

A js/algorithms eljárásai a folton belüli útvonalakat, elágazásokat és a képszélhez kifutó ágakat keresik. A beállítások a js/config/spine_settings.js fájlban találhatók. Az L vonalhossz a szakaszok euklideszi hosszának összege osztva p-vel. A js/v53/network.js minden vonalat legfeljebb 0,025 cm-es egyenlő közökre bont. A középpontokban interpolálja a 2D / p szélességtérképet. D a végső repedésmaszk L2 távolságtranszformáltja 5-ös maszkmérettel.

Az átlagos szélesség Σℓᵢwᵢ / Σℓᵢ az érvényes pozitív szélességekre. A populációs szórás ugyanezeket a hosszsúlyokat használja. A CSV kvantilisei a halmozott súlyok középpontjai között interpolálnak. A repedésszegély becslése a függőleges és vízszintes átmenetek számából észlelt sarkonként (1 − 1/√2) értéket von le, majd p-vel oszt. A külső képkeret kimarad. A szegélysűrűség a szegélyhossz és A hányadosa cm/cm² egységben.

A Folt-vizsgáló osztályonként címkézi a végső nyolcszomszédos foltokat. A repedések megtartják mérési azonosítójukat. Simításkor összeolvadó foltoknál a megfelelő középvonal jelöli ki a mérést. A gerinchosszba a vonalak folton belüli része számít. A gerinc szélessége a belső vonalpontokban vett kétszeres távolságtranszformált átlaga osztva p-vel. Az oldalak méreteit a pixelközéppontokat befoglaló legkisebb területű téglalap hosszabb és rövidebb oldala adja. Egyetlen pixelsor rövid mérete nulla is lehet. Körülzárt az a gerincfolt, amely sehol sem érinti a képkeretet.

## 5. Irányultság és elágazások

A vízszintestől mért helyi θ érintőszögeket 0,10 cm-es ablakban határozzuk meg. Hosszsúlyozással Zₖ = Σℓᵢ exp(ikθᵢ) / Σℓᵢ, Rₖ = |Zₖ| és αₖ = arg(Zₖ) / k. A vonal megfordítása a páros harmonikusokat változatlanul hagyja. A σ irányultsági mutató a szögszórás fokban, (180/π)√(−2 ln R₂) / 2. R₂ ≤ 10⁻¹² esetén nincs meghatározva. A függőleges arány az érvényes hossz azon százaléka, amely legfeljebb 45°-kal tér el a függőlegestől.

A hosszanti mintázat feltétele R₂ ≥ 0,55 és |α₂| ≥ 60°. A mozaikos mintázaté R₂ < 0,55, R₄ ≥ 0,45 és |α₄| ≤ 22,5°. A többi értékelhető mintázat szabálytalan. A besorolás függ a kép tájolásától.

A js/algorithms/vx_counting.js összevonja a közeli csatlakozásokat, majd a legkisebb távolságtól indulva párosítja az ágegységeket alapértelmezésben 0,5 cm-en belül. Egy pár egy X, a páratlanul maradt egység V. Az elágazási intenzitás pozitív L esetén osztályonként (V + 2X) / L. Ha a mentett beállítás szerint V a párokat is tartalmazza, a képlet V / L. Az összesített érték a repedések és gerincek adatait egyesíti.

## 6. Mélység, térfogat és érdesség

A js/v53/depth.js a milliméterben mért mélységet centiméterre váltja és a mérési helyet az ágra vetíti. A figyelembe vett szakasz mindkét irányban legfeljebb 1 cm, az ág végéig. Az érvénytelen mélység, az eltérő mentett szakasz és a pozitív helyi szélesség hiánya kizárást eredményez. A D/W az egyedi mélység és helyi szélesség hányadosainak mediánja. A megmért hányadhoz áganként az intervallumok uniója számít.

Egy ℓ hosszú szakaszon az átfedő mérések d mélységének, w szélességének és az egyes oldalak b szélességének számtani átlagát használjuk. Háromszög keresztmetszetet feltételezve a térfogat az ℓwd / 2 tagok összege cm³-ben. A térfogatsűrűség ennek és A-nak a hányadosa. Oldalanként a többletfelület ℓ(√(b² + d²) − b). A b értékét merőleges metszet adja. Sikertelen metszéskor a vetületi oldalterületből képzett S / (2L) pótlóérték használható. A program számolja a pótlásokat.

Az összesített E többlettel a becsült oldalfelület S + E, az oldalfelületek aránya (S + E) / S, az érdességi index RI = 1 + E / A. Érvényes mélységadat és pozitív oldalterület szükséges. Csak a megmért szakaszok adnak többletet. A ritka mintavétel csökkentheti a becslést, ezért eltérő lefedettségnél óvatosan hasonlítsa össze a mintákat.

## 7. Adatok és minőség-ellenőrzés

Az ok állapot értékelhető hálózatot jelez. A zero_detected esetén nincs repedés, a teljes terület gerinc. A low_contrast három pixelnél kisebb képméretet jelez valamelyik tengelyen, vagy mindhárom RGB-csatornában hatnál kisebb értéktartományt. A mask_saturated teljesen kitöltött repedésmaszkot, az incomplete hiányos vagy ellentmondásos geometriát jelent. Ezeket külön ellenőrizze. A hiányzó eredmény a CSV-ben üres, a statisztikában N/A.

A js/v53/result.js állítja össze a közös eredménysort. A 70 oszlopos CSV a Kernel_cm, Min_Area_cm2 és Min_Spine_cm mezőket tartalmazza. A .bark ZIP-archívum tartalma image.png, esetleges maszkok és vázképek PNG formátumban, valamint session.json. A három érték az összesítésben és külön is szerepel a slider_kernel, slider_area és a minimális hosszra használt korábbi slider_width néven. Az ismételhetőséghez őrizze meg a source_version, analysis_version, method és spine_settings mezőket, valamint a program Git-verzióját.

## 8. Fejlesztés és ellenőrzés

Node 20 alatt az npm ci telepíti a függőségeket, az npm run dev indítja a fejlesztői kiszolgálót. Közzététel előtt futtassa az npm test és az npm run build parancsot. A Vite relatív útvonalakkal építi a GitHub Pages változatot. A src/main.js kapcsolja össze az AppState állapotát, a paneleket, az ablakokat és a CanvasView nézetet. A src/algorithms/analyzePicture.js rögzíti a futtatás beállításait. A kliens azonosítóval küldi a feladatokat az OpenCV.js-t futtató analysis.worker.js szálnak. Az OpenCV mátrixait finally blokkban kell felszabadítani. A vizsgálati kiemelést külön kell kezelni az elemzés eredményétől.

A src/image/ImageLoader.js a böngésző képdekódolóját, az UTIF könyvtárat, szükség esetén a BMP-olvasót és HEIC/HEIF esetén az igény szerint betöltött heic-to 1.6.7 csomagot használja. A libheif alapú dekódoló LGPL-3.0 licenccel érhető el a https://github.com/hoppergee/heic-to címen. A GitHub fájlválasztó a main ág fájlfáját és a kiválasztott fájlt kéri le. A helyi képfeldolgozás nem igényel feltöltést.

A GitHub fájlválasztó a test_images/ mappa és almappái _overlay végződésű képeit 10 cm széles, rektifikált mintaként kezeli a kiadáshoz mellékelt példányok esetén is. A kezdeti lépték a dekódolt kép képpontokban mért szélességének tizede (px/cm). A többi felvétel kalibrálást igényel. A helyi képek, a kötegelt feladatok és a munkamenetek saját léptékkezelése változatlan.

A src/ui/demo.js két bemutatója külön böngészőkeretben, saját feldolgozószállal nyitja meg a 35_2_CS_É (2) képpár mellékelt példányait. A rektifikációs bemutató felismeri az osztásjeleket, majd vonalzónként tizenegy ellenőrzött, egymástól 1 cm-re lévő pontot kínál fel. A pontok és a vágási margók az adott képhez tartoznak. Mintacsere előtt mindkettőt ellenőrizni kell. Az elemzési bemutató a megfelelő _overlay.png képen futtatja a szokásos eljárást.

Kis képernyőn a src/ui/mobile.js úgy vált a három panel között, hogy a vászon mérete megmarad. A CanvasView az ujj felemelésekor rögzíti a koppintást. Kétujjas nagyításkor a nézethatárokon belül ugyanaz a képpont marad az ujjak középpontja alatt. A nézetváltás nem módosítja az elemzés koordinátáit és a kalibrációt.

A tests/v53 rögzített geometriája és CSV mintái a mértékegységek, hiányzó adatok, átfedések és korábbi munkamenetek ellenőrzésére szolgálnak. Új szegmentálási eljárást függetlenül jelölt, eltérő tónusú képekkel is ellenőrizzen. A maszkegyezést és a kalibrálás hatását a referenciaprogrammal való egyezéstől külön értékelje.
