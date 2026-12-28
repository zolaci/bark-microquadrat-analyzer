# Bark Microquadrat Analyzer · Módszerek és értelmezés · 1.0

A törzs felszínének mekkora részét borítják repedések, milyen az elrendeződésük, és mit árulnak el alakjukról a terepi mélységmérések? Az útmutató meghatározza a böngészős eljárást, feltételezéseit és korlátait. A számpéldák szemléltetnek. Belőlük sem biológiai hatás, sem a módszer pontossága nem állapítható meg.

## 1. Mintavételi egység és vizsgálati terv

Egy megfigyelés a rektifikálás és vágás után kapott téglalap alakú munkakép. Minden képpont repedéshez, gerinchez vagy oldalhoz tartozik. A repedés optikai kontraszt és geometria alapján kijelölt árok. A gerinc kiemelkedő kérget jelöl. Az oldal a gerinc és az árok közötti feltételezett lejtő, ha az elkülönítése be van kapcsolva. A szín önmagában nem igazolja a magasságkülönbséget.

A fényképezés előtt rögzítse a fák kiválasztását, a kvadrátok helyét és a kizárási feltételeket. A törzs tengelye legyen függőleges. Egységesítse a mintavételi magasságot, kitettséget, megvilágítást, élességet, tárgytávolságot és nedvességi állapotot. Rögzítse a fa és a kvadrát azonosítóját, a fajt, kerületet, mellmagassági átmérőt (DBH), kéregvastagságot és dátumot. A metaadat tájolása a kitettség. A képen mért szögek a képtengelyekhez viszonyítanak, így a kép forgatása megváltoztatja az értelmezésüket.

Több termőhelyen több fát mintázzon. Az egy fán elhelyezett kvadrátok fejlődéstörténete és környezete közös. Alkalmazzon hierarchikus elemzést, vagy összesítsen a független mintavételi egységek szintjén. Az egy négyzetméterre vetített sűrűség is a megfigyelt kvadrátot jellemzi. Kis ablakokban hosszú vonalak csonkolódnak, zárt foltok megnyílhatnak. Hasonló ablakméreteket használjon.

## 2. Térbeli referencia és osztásjelek

A bal felső saroktól x jobbra, y lefelé nő. W és H a munkakép szélessége és magassága képpontban. Ha a rektifikált kép teljes szélessége B cm, a lépték p = W/B képpont/cm. Egy képpont vetületi területe 1/p² cm². A kvadrát területe A = WH/p². A módszer a javított síkban négyzetes képpontokat feltételez. A képernyő nagyítása és képpontsűrűsége nem módosítja p értékét.

A felső és alsó referenciaskálát azonos irányban rajzolja be. A törtvonal mentén megközelítőleg képpontonként, bilineáris interpolációval veszünk szürkeárnyalatmintát. A g szürkeségi értékre u = 255 − g. A simítás zᵢ = 0,25uᵢ₋₁ + 0,50uᵢ + 0,25uᵢ₊₁, a széleken nullával kiegészítve. A sötét nyomtatott jel csúcsot ad.

Az s érzékenységnél (alapérték 70) a küszöb min(z) + 0,85(1 − s/100) max(1, max(z) − min(z)). A belső csúcs legyen nagyobb a küszöbnél és a bal szomszédnál, a jobb szomszédnál pedig legalább akkora. A max(2, floor(n/450)) mintánál közelebbi csúcsok közül az erősebb marad, ahol n a profil hossza. Nagyobb érzékenységnél gyengébb jelek és több háttérrészlet is bekerül.

## 3. Kalibrálás, rektifikálás és vágás

Ellenőrizze a jelek sorrendjét. Törölje a többszörös jeleket, a hiányzókat a vonalra vetítve pótolja. A két referenciaskálán azonos fizikai kezdőpont és egységes osztásköz kell. A számozás 0-tól indul. Ha az i és j sorszámú jelek d cm-t fognak közre, az osztásköz Δ = d/abs(j − i), a k jel helye kΔ. Hiányzó jel esetén az utána következő koordináták eltolódnak. Ne keverje egy vonalon a centiméteres és milliméteres osztásokat.

A rektifikációs bemutató a demo/for_rectification.jpg kép két 10 cm-es skáláját használja. A skálákról eltávolítottuk a beszállító négy feliratát. Mind a négy felirat a méréshez használt osztásjeleken és a vizsgált kéregfelületen kívül volt. Mindkét skálán kövesse a kiemelt pontokat. A Mm-jelek betöltése gombbal visszaállíthatja az ellenőrzött, szerkeszthető jeleket. Minden milliméterre egy jel jut. A két végponttal együtt skálánként 101 jel van, 0-tól 100-ig számozva.

Kalibráláshoz jelölje ki a 40-es (4 cm) és az 50-es (5 cm) jelet. Az 1 cm-es szakaszon 50 − 40 = 10 osztásköz van, így Δ = 1 cm / 10 = 0,1 cm = 1 mm. Az utolsó jel távolsága a kezdőponttól 100 × 0,1 cm = 10 cm.

A középső részen általában kisebb az objektív széltorzítása. Rövid alapszakaszon viszont a kijelölési hiba relatív hatása nagyobb lehet. A kiválasztott pár a fizikai lépésközt adja meg. A térbeli leképezést az összes megtartott jel alakítja, ezért a hibás szélső pontot a középső pár nem javítja ki. A program nem becsül objektívmodellt.

Mindkét referenciaskálán az egymás utáni jelek képpontban mért távolságainak összegét elosztjuk a centiméterben mért terjedelemmel. A két lépték átlaga p. A közös vízszintes tartomány és p szorzatának kerekített értéke a kimenet szélessége. A magasság a két referenciaskála kezdőpontjai, illetve végpontjai között mért egyenes távolságok átlagának kerekített értéke.

Minden közös c helyen a két szomszédos jel között interpoláljuk a felső T(c) és alsó B(c) pont koordinátáit. A 0 és 1 közötti v relatív sormagasságban a forráskép (1 − v)T(c) + vB(c) pontjából köbös interpolációval mintázunk. Ez kiegyenesíti a két mérce közötti sávot. A takart részek és a helyi domborzat nem nyerhetők vissza. Az m mm-es margó kerekítés előtt mp/10 képpont. Vágáskor p megmarad, A változik. Osztályozás előtt távolítsa el a keretet.

## 4. A repedések tónus szerinti osztályozása

A böngésző színes képpontokra bontja a fotót. Az OpenCV a BGR képet 8 bites Lab térbe alakítja. Az L világosság 0–255 közötti, az a és b színcsatorna semleges értéke közel 128. Az alábbi állandók e kódolt értékekre és a 8 bites vörös, zöld, kék R, G és B csatornákra vonatkoznak. Átskálázás nélkül nem alkalmazhatók közvetlenül a CIE L*a*b* értékeire.

Sötét. Kilenc képpont átmérőjű bilaterális szűrő simítja a Lab képet, 75-ös szín- és térbeli szigmával. Az erős éleknél kevésbé keveri a két oldalt. A négycsoportos k-közép eljárás minden x képpontvektort a négyzetes euklideszi távolság szerinti legközelebbi μ középponthoz rendel. A célfüggvény Σᵢ ‖xᵢ − μ(osztályᵢ)‖². Az OpenCV k-means++ inicializálással tíz kísérletet végez, legfeljebb tíz iterációval vagy 1-es középpont-elmozdulási tűréssel. A legkisebb átlagos L értékű csoport szolgáltatja a jelölteket.

Vörösesbarna. A kezdőpont kijelöléséhez négy feltételnek egyszerre kell teljesülnie. R > 1,10G, G > B, R > 50 és a > 132. Ezek a relatív vörösséget, a meleg színeket és a minimális világosságot vizsgálják. Vörös zuzmó, elszíneződés és színhiba is megfelelhet.

Vegyes. A feldolgozott sötét és vörösesbarna maszk képpontonkénti unióját képezzük. Az átfedő képpont egyszer számít. Egy színes összeköttetés két sötét foltot egyesíthet, ezért a borítás növekedése mellett az önálló repedések száma csökkenhet. A bemutató mindkét árnyalatot tartalmazó kérgén ezt a beállítást használjuk.

Világos. Az egyidejű feltételek L > 110, b > 130, 128 ≤ a ≤ 148 és R ≥ G > B. Ez meleg, világos színeket keres. Fényfolt vagy világos, szabaddá vált faanyag is téves találat lehet. A csoportok összehasonlítása előtt jellemző fák ismert árkain válasszon tónust.

## 5. Szélső árnyékolás és irányított összekötés

A sötét csatorna számításakor W ≥ 16 esetén a világosság körülbelül negyed felbontású képén becsüljük az árnyékolást. A Gauss-simítás szórása vízszintesen 0,4 cm, függőlegesen 0,6 cm, a kicsinyített rácson legalább 0,5 képpont. A középső fél simított hátterének mediánja M, nyers értékeinek 70. percentilise I. Nem pozitív referencia esetén nincs korrekció.

Soronként mindkét szélső nyolcad 70. percentilisét függőlegesen simítjuk. A q a kapott érték I-vel osztott hányadosa és a szélső háttér M-mel osztott hányadosa közül a nagyobb. Az erősség aₛ = clamp((0,9 − q)/0,1, 0, 1). A clamp a megadott határok közé szorít. A t súly a szélső 15%-on 1, majd a széltől mért 30%-ig lineárisan nullára csökken. A b₀ helyi háttérre az erősítés g = 1 + aₛt[clamp(0,9M/max(1,b₀),1,2,6) − 1], ahol a felső korlát 2,6. Az erősítést az eredeti képméretre interpoláljuk.

Ahol g > 1, a sötét jelölt kiesik, ha a szűrt L és g szorzata meghaladja a 0,55M és a két legsötétebb L középpont átlagának nagyobbikát. A cél a szélső árnyékok csökkentése. Valódi széles, sötét árok is elveszhet a szélen. Ellenőrizze az eredeti képet.

A vörösesbarna és világos kezdőpontok hézagait vízszintes, függőleges és két átlós vonalelemmel zárjuk. A zárás tágítás, majd erózió. A négy egymástól független zárás eredményét egyesítjük a kezdőpontokkal. A tengelyirányú méret 0,15p, az átlós rácsméret 0,15p/√2, egészre kerekítve és szükség esetén a következő páratlan számra növelve, legalább három. A széleken a legközelebbi képpont ismétlődik.

Legyen h = max(5, 0,30p) képpont. Az összekötött, nyolcszomszédos komponenshez legalább max(10, floor(h/2)) pont kell. Megfelel, ha a tengelyirányú befoglaló téglalap hosszabb oldala eléri a √2h értéket. Ellenkező esetben az átlónak el kell érnie h-t, és a legkisebb területű forgatott téglalap hosszabb oldala egy képponttal növelve legalább h legyen. Ez a felhasználói területszűrés előtt eltávolítja az apró színfoltokat.

## 6. Térbeli szűrés és felbontás

A dilatáció az alakzatot a strukturáló elem által lefedett szomszédságra terjeszti ki. Az erózió azokat a helyeket tartja meg, amelyek teljes szomszédsága az alakzatba esik. A zárás keskeny hézagokat hidal át. A nyitás (erózió, majd dilatáció) keskeny nyúlványokat távolít el. A sötét maszk zárását nyitás követi. Az elliptikus elem átmérője a Kernel_cm × p szorzat kerekített értéke, amelyet legalább 3 pixelre és páratlan számra növelünk.

Az összefüggő foltokhoz az átlósan érintkező pixelek is hozzátartoznak (nyolcszomszédság). Legyen a₀ = Min_Area_cm2 × p². A területi szűrés eltávolítja a kis foltokat, és kitölti a kicsi háttértartományokat. A határok simításakor a 0 és 255 értékű maszkot 0,15p alapján méretezett, legalább 3 pixeles, páratlan Gauss-kernellel szűrjük, majd a 127 feletti értékeket tartjuk meg. A foltban megfelelő hosszú repedésfenéknek vagy gerinctetőnek is lennie kell. A minimális hossz pixelben m = max(6, kerekítés(Min_Line_Length_cm × p)).

A bemutató alapértékeivel (0,05 cm, 0,15 cm² és 0,05 cm) p = 100 esetén ezek rendre 5, 1500 és 6 pixelt jelentenek. A fizikai küszöb kisebb is lehet a pixelben előírt alsó korlátnál. Hasonló eredeti felbontású képeket hasonlítsunk össze. A kis kép felnagyítása nem tár fel finom barázdákat. A nagyobb kernel összekötheti a közeli repedéseket, de el is tüntetheti a keskenyeket, ezért a darabszám változása nem feltétlenül monoton.

## 7. A gerincek és az oldalak elkülönítése

Alapbeállításban minden repedésen kívüli pixel gerinc. A nulla oldalterület ekkor azt jelzi, hogy az oldalak elkülönítése elmaradt. Bekapcsolt oldalelemzéskor a többi pixelt világosság, helyi kontraszt és távolság alapján választjuk szét. Egy x jellemzőre N(x) = (x − min x)/(max x − min x), állandó értéknél nulla. Ha van árnyékkorrekciós térkép, az L világosság és a simított G szürkeárnyalat szorzója 1 + 1,2(g − 1), a felső korlát 255.

S = [N(L) + N(CLAHE(L)) + N(G) + 1,5N(D) + N(B) + 1 − N(σ)]/7,5. A CLAHE helyi hisztogramkiegyenlítés 8 × 8 mezős rácson, 2-es kontrasztkorláttal működik. G a fenti kétoldali szűrést használja. D a repedésektől mért közelítő euklideszi távolság (OpenCV L2, 5 pixeles maszk). B az L területi átlagolással negyedméretre kicsinyített, majd lineáris interpolációval felnagyított változata. A helyi σ = √max(0, átlag(L²) − átlag(L)²) ablaka a 0,12p egészrésze alapján képzett, legalább 5 pixeles páratlan ablak.

A világos, sima és repedésektől távoli pixelek többnyire nagy értéket kapnak. A program 7,5-tel oszt, bár a súlyok összege 6,5. Ez a klaszterezéshez használt skálázás. Az értékből nem olvasható ki osztálytagsági valószínűség. Két k-közép centrumot illesztünk a korábbi iterációs beállításokkal. A középpontjukat elérő vagy meghaladó érték gerincet jelöl. Ha a gerincek átlagos L értéke kisebb az oldalakénál, a címkéket felcseréljük.

A gerincmaszk tisztítási küszöbe 2a₀. A zárás és nyitás 0,30p alapján méretezett páratlan elliptikus elemmel történik. A gerinceknél legalább max(⌊3a₀⌋, 50), az oldalaknál max(⌊2a₀⌋, 30) pixel maradási feltétel. A kimaradó pixelek a legközelebbi osztályba kerülnek, egyezéskor a gerinchez. A repedések 3 × 3-as elliptikus peremén a szomszédos gerincpixelek oldallá válnak. A vékony oldalsáv így a határszabály következménye is lehet.

## 8. Határkijelölés és területmegőrzés

Az elszigetelt oldalfoltok határérintkezéseit megvizsgáljuk. Ha az egyik szomszédos osztály legalább négy, a másik négynél kevesebb érintkezési pixellel van jelen, a folt beolvadhat az elsőbe. Az árnyékos széleken külön feltétel korlátozza a repedéshez sorolást. A megváltozott repedések fenékvonalát újra kellhet számítani.

A simítás léptéke σ = 0,15p pixel. Azonos súllyal átlagoljuk a σ és max(0,5, σ/4) szórású Gauss-szűrés eredményeit. Ha σ < 0,5, a lépés kimarad. A repedésfenekek körül védett magot képezünk. Az elliptikus sugár max(1, kerekítés(t/2) + 1), ahol a vonalvastagság t = max(2, kerekítés(0,07p)). Először a magot foglaljuk le, majd csökkenő szűrt érték szerint veszünk fel pixeleket az előző osztályterület eléréséig.

Elsőként a repedések, majd az azokon kívüli gerincek, végül az oldalak kapnak pixeleket. A célterületnél nagyobb védett mag növelheti a területet. A végleges maszkok átfedés nélkül lefedik a képet. A simítás változatlan terület mellett is módosíthatja az élhosszt, a szélességet, az összefüggőséget és a körülzártságot.

## 9. A repedésfenekek és gerinctetők meghatározása

A repedésfenék és a gerinctető a megfelelő folt belsejében futó töröttvonal. A vonal a képen látható helyzetet becsüli. A színes fényképből önmagában nem határozható meg a tényleges legmélyebb vagy legmagasabb pont. Mindkét osztályra ugyanazt az eljárást alkalmazzuk. A max(12, m) pixelnél kisebb jelölteket elvetjük. A pixellista közepe tájáról indulva megkeressük a folton belül legtávolabbi elérhető pixelt, majd onnan megismételjük a keresést. A két bejárás a folton belüli legrövidebb utak közül a leghosszabbat, a geodetikus átmérőt közelíti. Az m-nél rövidebb kiterjedés nem megfelelő.

A háttértől mért r pixeltávolságra u = (r + 0,5)⁻² és c = 0,02 + u/max(u). A lépés költsége a végponti költségek átlaga, tengelyirányban 1-gyel, átlósan √2-vel szorozva. Dijkstra algoritmusa a maszkon belüli összköltséget minimalizálja. A határtól távol olcsóbb a haladás, ezért az út a közép felé húz. Ez a súlyozott közelítés kanyarokban és tág elágazásokban eltérhet a geometriai középvonaltól.

A kép szélétől 4 pixelen belül az érintkezési szakasz lehet kilépés vagy a kerettel párhuzamos lefutás. A befelé mért mélység mediánjának legalább 2,5-szeresét elérő kiterjedés keretkövetésre utal. Az elkülönülő kilépések megfelelő távolság esetén végpontokat rögzíthetnek. A kilépési beállítások között 0,30 cm-es minimum és legfeljebb 12 keretág szerepel. A keretnél az út megfigyelése megszakad, a repedés a mintán kívül folytatódhat.

Egy körülbelül 10 000 pixelt célzó ritkított keresés legfeljebb három további ágat azonosít. A kiállás az ághossz és a csatlakozási sugár különbsége. Legalább max(m/2, 8, 2 × ágszélesség) pixel szükséges. A szélesség az ág mentén mért háttértávolság mediánjának kétszerese. Ez kiszűri a széles foltok rövid kitüremkedéseit.

A koordinátákat három menetben, legfeljebb hét ponton simítjuk, a végpontokat megőrizve, a maszkot ellenőrizve. A Douglas–Peucker egyszerűsítés tűrése az úthossz 1,5%-a, legalább 1 és legfeljebb 3 pixel. A max(3, m/5) pixelnél hosszabb szakaszok maradnak meg. Az egyszerűsítés kissé módosítja az ívhosszt és az elágazások mért helyét.

## 10. Terület, darabszám, hossz és foltvizsgálat

Az nⱼ pixeles j osztály területe Aⱼ = nⱼ/p² cm², borítása 100 nⱼ/(WH) százalék. Kerekítés előtt a területek összege A, a százalékoké 100. Rögzített maszkon p megduplázása felezi a hosszakat és negyedeli a területeket. Új szegmentáláskor a megváltozott p magát a maszkot is módosíthatja.

Az F repedésszám a különböző mért repedésazonosítók száma. A határok módosítása után egy összefüggő folt több mért utat is tartalmazhat. A zárt gerinc nyolcszomszédság szerint összefüggő gerincfolt, amely egyetlen pixellel sem érinti a keretet. Mindkét N darabszámra a négyzetméterenkénti sűrűség 10 000 N/A. Például 100 cm²-en három zárt gerinc 300 darab/m² értéket ad. Az átszámítás nem pótolja a kereten kívüli szomszédokat.

Az egyes tárolt szakaszok egymást követő pontpárjaira összegezzük a √(Δx² + Δy²)/p távolságokat, külön a repedésekre (L) és a gerincekre (Lᵣ). Az egyik ág végét nem kötjük össze a másik elejével. Ha F > 0, az átlagos repedéshossz L/F. Egy elágazó repedés teljes hossza kis végponttávolság mellett is nagy lehet.

A foltvizsgáló a mutató alatti nyolcszomszédos komponenst emeli ki. Összeolvadt repedésnél a legközelebbi megfelelő repedésfenék alapján keresi a mérési rekordot, szükség esetén a súlypontot használja. Gerincnél a vonalak folton belüli részeit és a belső csúcspontokon mért kétszeres háttértávolság átlagát veszi, p-vel osztva. Oldalnál a pixelközéppontokat befoglaló legkisebb területű téglalap hosszabb és rövidebb oldalát méri. Egyetlen pixel vagy egyenes folt esetén a szélesség nulla is lehet. A helyi szélesség jelentése tehát osztályonként eltér.

## 11. Szélességeloszlás és repedésszegély-sűrűség

Minden l cm pozitív hosszúságú repedésvonalat ⌈l/0,025⌉ egyenlő szakaszra osztunk. A felezőpontokban bilineárisan mintavételezzük a végleges repedésmaszk D távolságtranszformáltját. A wᵢ = 2D/p cm szélesség a helyi beírt kör átmérőjét közelíti. A súly a képviselt ℓᵢ hossz cm-ben. Csak véges pozitív szélességek számítanak. A középtől eltérő út alulbecslést, egy kereszteződés túlbecslést okozhat.

Legyen T = Σℓᵢ. Az átlag μ = Σℓᵢwᵢ/T, a sokasági szórás √[Σℓᵢ(wᵢ − μ)²/T]. A maximum a legnagyobb érvényes minta. A szélességeket sorba rendezzük. A halmozott hely qᵢ = (Σⱼ≤ᵢ ℓⱼ − ℓᵢ/2)/T. A szomszédos (qᵢ, wᵢ) pontok között interpolálunk, kívül a szélső szélességet vesszük. A medián Q(0,5), a P90 értéke Q(0,9), az interkvartilis terjedelem IQR = Q(0,75) − Q(0,25). A hosszú repedések súlya nagyobb a rövidekénél.

A kerülethez U a repedés és a többi pixel közötti vízszintes és függőleges váltások száma a képen belül. Minden 2 × 2-es blokkban egyet adunk C-hez, ha csak az egyik sorban van váltás, sakktáblamintánál kettőt, egyébként nullát. A korrigált élhossz P = [U − (1 − 1/√2)C]/p cm. A P/A élsűrűség a vetületi területre jutó határhossz. A külső keret nem számít. Egy kanyargós, keskeny repedés kis borítás mellett is nagy élsűrűséget adhat.

## 12. Irányeloszlás és mintázati osztályozás

Minden s mintavételi felezőpontnál az azonos vonalon lévő s − 0,05 és s + 0,05 cm helyek között húrt képezünk, a vonal végén levágva. Az elhanyagolható hosszú húrok kimaradnak. Legyen θᵢ = atan2(Δy, Δx) a kép vízszintesétől mérve. A bejárás megfordítása a tengelyt nem változtatja meg. A Vertical_Orientation_Ratio_pct a függőlegestől legfeljebb 45°-ra eső érvényes hossz százaléka, 180°-onként ismétlődő irányokkal.

A k = 2 és 4 értékekre az érvényes irányokból Cₖ = Σℓᵢ cos(kθᵢ)/Σℓᵢ és Sₖ = Σℓᵢ sin(kθᵢ)/Σℓᵢ. Az Rₖ = √(Cₖ² + Sₖ²) értéke nulla és egy közé esik. A tengely φₖ = atan2(Sₖ, Cₖ)/k. A szögkétszerezés az ellentétes, a négyszerezés az egymásra merőleges irányokat is egyesíti. R₂ az egyetlen tengely körüli tömörülést, R₄ az ismétlődő derékszögű szerkezetet méri.

A Fissure_Orientation_Vector_deg mező történeti neve ellenére a szögszórást adja fokban, σθ = (180/π)√(−2 ln R₂)/2. A kis érték párhuzamosságot jelez. R₂ ≤ 10⁻¹² esetén nem értelmezett, 1 − R₂ < 10⁻¹⁴ esetén nulla. Gyenge irányítottság esetén meghaladhatja a 90°-ot. Az uralkodó tengely irányát nem adja meg.

Hosszanti (Longitudinal) a mintázat, ha R₂ ≥ 0,55 és abs(φ₂) ≥ 60°. Mozaikos (Tessellated), ha R₂ < 0,55, R₄ ≥ 0,45 és abs(φ₄) ≤ 22,5°. A többi érvényes eset szabálytalan (Irregular). Érvényes irány hiányában a mezők üresek. Egyforma vízszintes és függőleges hossz mellett R₂ ≈ 0, R₄ = 1, a függőleges arány 50%, a mintázat mozaikos. A párhuzamos vízszintes repedések a szögfeltétel miatt szabálytalannak számítanak. A geometriai szabályok a kép tengelyeihez igazodnak, fajonkénti tanítás nélkül.

## 13. V- és X-index és elágazási intenzitás

Minden foltot és osztályt külön vizsgálunk. A szakaszvégpont legközelebbi vetületét keressük egy másik vonalon, a = max(5, 0,08p) pixelen belül. A vetület egyenes vonalú távolsága a fogadó vonal mindkét végétől legyen nagyobb a-nál. Ez különíti el a vonal belsejéhez csatlakozó ágat az egyszerű végponti folytatástól.

A max(a, 0,10p) pixelen belüli kapcsolatokat láncszerűen csoportosítjuk. A csoportot a súlypont képviseli. Minden különböző, sorrendtől független vonalpár egy egység. Legfeljebb 0,50p pixelre eső, akár egybeeső egységeket párosítunk. A jelölteket távolság, majd azonosító szerint rendezzük. Sorban elfogadjuk azokat a párokat, amelyek mindkét tagja szabad. Egy elfogadott pár egy X-et, a fennmaradó egységek alapbeállításban egy-egy V-t adnak.

Legyen Lⱼ az osztály repedésfenekeinek vagy gerinctetőinek teljes hossza. Ha Lⱼ > 0, az elágazási intenzitás (V + 2X)/Lⱼ egység/cm. Ha V a párosított egységeket is tartalmazza, akkor V/Lⱼ az eredmény. Az összesített indexek a gerincek és repedések darabszámainak összegei. A négyzetméterenkénti érték darabszám × 10 000/A. Hat centiméteren három egységből egy párral V = 1, X = 1, az intenzitás 0,5 egység/cm. X párosított csatlakozást jelöl, tényleges kereszteződés nélkül is létrejöhet.

## 14. Terepi mélység, átfedés és repedéstérfogat

A mélységet külön meg kell mérni. A megfelelő helyet a repedésfenéktől 35 képernyőpixelen belül jelöljük ki. Nagyítással pontosíthatunk. A legközelebbi szakaszra merőlegesen vetítünk, szükség esetén a végpontra korlátozva a vetületet. A beírt milliméterértéket tízzel osztva kapjuk a d mélységet cm-ben. Az s vetületi ívhossz körül [s − 1, s + 1] cm tartományt rendelünk hozzá, az ág végén levágva. A mérés hatóköre nem lép át másik ágra.

Hiányzó szakasz, hibás mélység, nem pozitív helyi szélesség vagy az újraszámított végpontoktól egy pixelnél jobban eltérő mentett tartomány a rekord kizárásához vezethet. A kizárások száma az Excluded_Depths_Count. Az n elfogadott mérés átlaga Σdᵢ/n. Legalább két mérés esetén a sokasági szórás √[Σ(dᵢ − átlag)²/n]. Minden mérés súlya azonos, az ismételt helyeken is.

A Depth_Width_Ratio az egyes dᵢ/wᵢ hányadosok mediánja, a vetületnél mért szélességgel. Legalább két mérés esetén Depth_Width_IQR = Q(0,75) − Q(0,25). A rendezett értékek között a nullától számozott (n − 1)q indexnél lineárisan interpolálunk. Nagyon kis szélességeknél szélsőséges arányok keletkezhetnek. Ellenőrizzük a mérési pontot és a léptéket.

Az integráláshoz repedésazonosító és szakasz szerint csoportosítunk. A rendezett intervallumhatároknál felosztjuk a vonalat, ahol az aktív mérések halmaza változik. Minden lefedett ℓ hosszú részen külön átlagoljuk az aktív mélységeket, szélességeket és a két oldal szélességét. Az M mért hossz a lefedett részek összege, az átfedést egyszer számítva. Ha L > 0, a lefedettség 100M/L. Az 1–3 és 2–4 cm közötti tartományok például 3 cm-t fednek le. Csak a középső centiméteren szerepel mindkét mérés.

A keresztmetszetet w szélességű és d mélységű háromszögnek véve a térfogat V = ½Σℓwd cm³. A V/A térfogatsűrűség egysége cm³/cm². A szorzat az intervallumátlagokat használja. A méretlen hosszra nem becsülünk térfogatot. Érvényes mélység nélkül M = 0, a térfogat nem adható meg. Két kvadrát eltérése pusztán az eltérő mérési lefedettségből is származhat.

## 15. Oldalfelszín és érdesség

Legyen S a teljes vetületi oldalterület. Minden vetületből mindkét normális mentén félpixeles lépésekkel haladunk. A repedésből kilépve összefüggő oldalsávon át gerincig jutunk. A síkbeli b szélességet cm-ben fejezzük ki. Ha ilyen sáv nem mérhető, S/(2L) a helyettesítő érték, a kétoldali modell átlagos szélessége. A Side_Width_Fallback_Count a helyettesített irányok száma. Egy mélységhez akár két helyettesítés is tartozhat.

Ha egy egyenes lejtő b vízszintes távolságon d-t süllyed, hossza √(b² + d²). A vetülethez képest a többlet √(b² + d²) − b. Mindkét oldalra és az összes lefedett részre összegezve E = Σℓ[√(b₁² + d²) − b₁ + √(b₂² + d²) − b₂] cm². A becsült oldalfelszín S + E. Az oldalak aránya Ratio_3D_vs_2D = (S + E)/S. A teljes kvadrát érdességi indexe RI = 1 + E/A. Mindkét arányhoz érvényes mélység és pozitív oldalterület szükséges.

Példa. Legyen A = 100 cm², S = 20 cm² és L = 20 cm. Egy 4 mm-es mérés 2 cm hosszt képvisel, w = 0,2 cm, b₁ = b₂ = 0,3 cm. Ekkor d = 0,4 cm, d/w = 2, a lefedettség 10%, V = 0,08 cm³, V/A = 0,0008 cm³/cm². Mindkét lejtő 0,5 cm hosszú. E = 2 × (0,2 + 0,2) = 0,8 cm². A becsült oldalfelszín 20,8 cm², az oldalak aránya 1,04 és RI = 1,008.

A méretlen felszín a becslésben sík marad. Az ívelt lejtők, aláhajlások, finom érdesség, vízvisszatartás és a belső üregek tényleges geometriája nem állapítható meg. Az RI és a térfogat mellett közöljük a lefedettséget és a helyettesítések számát. A geometriai feltevések ellenőrzéséhez térbeli szkennelés vagy független profilmérés szükséges.

## 16. Az eredmények és minőségi jelzések értelmezése

Az Analysis_Status mezőben az ok mérhető hálózatot jelez. A zero_detected értékelhető eredmény megmaradt repedés nélkül. A teljes ablak gerinc, a repedésszám és a repedéshossz nulla, a repedést igénylő mennyiségek, például az átlagos szélesség vagy az irány üresek. Biológiai hiány megállapítása előtt ellenőrizzük a tónusválasztást, az élességet és a szűrés hatását.

A low_contrast jelzés oka három pixelnél kisebb képméret valamelyik irányban, vagy mindhárom RGB-csatornán hat intenzitásfokozatnál kisebb terjedelem. A mask_saturated teljesen repedésként azonosított képet jelez. Az incomplete hiányos vagy ellentmondásos geometriát, a not_run befejezett mérés hiányát jelöli. Érvénytelen állapotnál őrizzük meg az azonosítókat és a beállításokat, hagyjuk ki a mérési mezőket, és ismétlés előtt keressük meg az okot. A hiányzó értékeket a statisztikai feldolgozásban is őrizzük meg.

Az Analyzer_Version a program kiadását jelöli (1.0). A Segmentation_Version a maszkok eredeti verzióját őrzi meg, amely betöltött munkamenetnél eltérhet. A Min_Line_Length_cm a repedésfenekekre és a gerinctetőkre egyaránt vonatkozik. A 70 oszlopos CSV elején a metaadatok, a forrásnév, a lépték, a terület, az állapot, az elemzési és szegmentálási verzió, a tónus, az oldalelemzés és a három fizikai küszöb szerepel. Ha a Sample_ID hiányzik, az alapfájlnév kerül a helyére. Az ID a kiterjesztés nélküli név. Az Image_Name a kiterjesztést is megőrzi. Mappák között is egyedi azonosítókat használjunk. A többi mezőt a 10–15. fejezet határozza meg. A mértékegységet az utótag jelzi. Az export legfeljebb 12 értékes jegyet őriz meg. A kijelzés kerekítése nem határozza meg a mérés pontosságát.

## 17. Ökológiai következtetés és validálási terv

A borítás a vetületi területfoglalást, az élsűrűség a határhosszt, az elágazási intenzitás az úthosszra jutó csatlakozásokat méri. Eltérő élőhelyi kérdésekre adnak választ. Az epifitonok előfordulásával való összefüggés vizsgálatára például hasonló borítás mellett hasonlítsuk össze a kis és nagy élsűrűségű mintákat. Az élőlényeket függetlenül mérjük fel. Egyetlen indexből sem következik önmagában az élőhely minősége, a biodiverzitás, a nedvesség vagy a kéreg kora.

A hangolás előtt különítsük el a beállításhoz és az ellenőrzéshez használt fákat. Független megfigyelők írott módszer szerint rajzolják körbe a referenciaterületeket. Osztályonként számoljuk meg a helyes pozitív (TP), téves pozitív (FP) és téves negatív (FN) pixeleket. A metszet és unió hányadosa TP/(TP + FP + FN). A Dice-együttható 2TP/(2TP + FP + FN). A nulla nevezőket külön jelöljük. Közöljük az osztálytévesztéseket, határeltéréseket, hossz- és elágazási hibákat. Az azonos terület elfedheti az eltolódott hálózatot.

Több megfigyelővel ismételjük meg a referenciaskálák kijelölését és a szegmentálást. A választott eljárás körül külön változtassuk a léptéket és az egyes fizikai küszöböket, majd ellenőrizzük a kombinációkat. Táblázatban közöljük a mérőszámok és a mintázati osztály változását. A bizonytalanságot fánként értékeljük, például a fák valamennyi kvadrátjának együttes újramintázásával. Az összefüggő pixelek és a szabályos távolságonként vett szélességminták nem független biológiai ismétlések.

## 18. Szoftverfelépítés és reprodukálhatóság

Az új osztályozásoknál a Segmentation_Version értéke 1.0-r2. Az alkalmazás verziója továbbra is 1.0. Az OpenCV véletlenszám-generátorának kezdőértéke minden képnél 0. Mindkét k-közép eljárás figyeli az ismétlésszámot és a középpontok elmozdulását. Az irányonkénti morfológiai zárások az eredeti színmaszkból indulnak ki. Így az egyik irányban kialakult kapcsolat nem terjed tovább másik irányban. A komponensek statisztikáit a WebAssembly memóriájának növekedésekor is megőrzi a program. A korábbi maszkok betöltéskor megtartják a forrásuk verziójelét. Az újraosztályozás módosíthatja az eredményt, ezért őrizzük meg az eredeti munkameneteket, és az összehasonlított mintákat egységes módszerváltozattal dolgozzuk fel.

Betöltéskor a program ellenőrzi a kalibrálást, a maszkok méretét és az osztályok lefedettségét, a repedésazonosítók egyediségét és a csomópontok összesítését. A hiányzó gerincmaszk a repedés- és oldalmaszk egyesítésének komplementereként visszaállítható. Bekapcsolt oldalelemzésnél az oldalmaszk hiánya nem oldható fel egyértelműen. Az ellentmondásos geometria hiányos eredményhez vezethet. A program kizárja az eltérő mértékegységekben egymásnak ellentmondó mélységadatokat. A régebbi munkamenetekből újrarajzolt vonalak képpontonként eltérhetnek az eredetitől.

A bemeneti kép legfeljebb 25 millió, az elemzett vagy rektifikált kép 13 millió képpontos lehet. A hosszabb oldal felső határa 16 384 képpont, a léptéké 4096 képpont/cm, az elemzés szerkezeti eleméé 511 képpont, a szélességi minták száma legfeljebb egymillió. A rektifikálás egyszerre legfeljebb 256 képsorhoz készít leképezést, a felbontás változatlan marad. A .bark fájl legfeljebb 128 MiB, kicsomagolva 192 MiB lehet, ebből a JSON legfeljebb 32 MiB. A kötegelt ZIP-mentés a körülbelül 64 MiB-os határt elérő kép után szünetel. A rendelkezésre álló memória eszközönként eltér.

A betöltést és a felhasználói műveleteket a src/main.js irányítja. A src/state/AppState.js tárolja az aktuális munkaképet, nézetet és elemzést. A src/image/ImageLoader.js a böngésző dekódolását, TIFF- és BMP-segédprogramokat, HEIC/HEIF esetén igény szerint betöltött heic-to dekódert használ. Ellenőrizzük a tájolást, színt és léptéket. A tároló fájlválasztója a demo/for_analysis.png fájlt és a test_images mappa _overlay végű képeit rektifikált, 10 cm széles mintának tekinti. Az automatikus kalibrálás az elérési úthoz kötődik, azonos nevű helyi fájlokra nem vonatkozik. A nyers felvételekhez referenciaskála szükséges. A bemutató az eredeti munkamenettől elkülönítve fut.

Az OpenCV.js külön Web Worker szálon fut. A js/v53/analysis.js ellenőrzi a léptéket és a geometriát, majd meghívja a js/pipeline/analysis_v50.js kódját. A pixelosztályozás a src/algorithms/segmentation.js és ridgeSideClassify.js fájlokban, a repedésfenekek, gerinctetők és csomópontok kezelése a js/algorithms könyvtárban található. A hossz szerint súlyozott méréseket a js/v53/network.js, a terepi adatokat a js/v53/depth.js kezeli. A js/v53/result.js az elemzéskori állapotból állítja össze a közös eredménysort. A csúszka utólagos módosítása nem írja át a kész eredményhez használt beállítást.

A src/io/session.js a session.json, image.png, valamint az elérhető maszkok és geometria felhasználásával .bark ZIP-fájlt készít. Régebbi, kompatibilis munkamenet megnyitásakor a tárolt geometriát a jelenlegi definíciók szerint újramérheti. Az eredeti fotót és archívumot külön őrizzük meg, és mindkét verziót jegyezzük fel. A PNG a rétegbeállításokat szemlélteti. A CSV önmagában nem elegendő a szegmentálás visszaállításához. A böngésző helyben dolgozik. A hibajelentés mailto hivatkozással megnyitja a levelezőprogramot. A hivatkozásban nincs munkamenetadat. A .bark fájlt a felhasználó töltheti le és csatolhatja a levélhez.

A megismételhető építéshez Node 24, npm ci és npm run dev szükséges. Futtassuk az npm test és az npm run build parancsot. A statikus oldalt a Vite készíti. Rögzítsük a Git-verziót, a függőségek zárolási fájlját, a böngészőt, a bemeneti képméretet és a vonalkeresés módosított beállításait. Algoritmusmódosítás előtt hasonlítsuk össze a tests/v53 rögzített geometriáit és CSV-mintáit. Ellenőrizzük a maszkok felosztását, az egységeket, a hiányzó értékeket, az átfedő mélységeket, a kilépéseket és a visszatöltést. A regressziós tesztek a tesztmintákon ellenőrzik a következetességet. A terepi pontosság megítéléséhez független megfigyelések szükségesek.

## 19. Közlés és módszertani források

A programra az idézés gombbal elérhető formában hivatkozzunk. Közöljük a kódverziót, a felvételi eljárást, a léptéket, a kivágást, a tónust, a küszöböket, az oldalelemzést, a kizárásokat, a független fák számát és a mélységmérések lefedettségét. Jelezzük az alapértékektől való eltérést. Az alábbi források a módszertani alapokat ismertetik. Az alkalmazás saját küszöbeit és döntési szabályait a szoftver határozza meg.

CIE (2018). Colorimetry, 4th edition. CIE 015:2018.

Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. Numerische Mathematik 1, 269–271. doi:10.1007/BF01386390.

Douglas, D. H. & Peucker, T. K. (1973). Algorithms for the reduction of the number of points required to represent a digitized line or its caricature. The Canadian Cartographer 10, 112–122. doi:10.3138/FM57-6770-U75U-7727.

Fisher, N. I. (1993). Statistical Analysis of Circular Data. Cambridge University Press.

OpenCV 4.x. Image processing and core array operations. https://docs.opencv.org/4.x/
