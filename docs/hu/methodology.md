# Bark Microquadrat Analyzer · Módszerek és értelmezés · 1.0

Az 1–3. fejezet a két elemzés közös mintavételi és kalibrálási alapjait ismerteti. A 4–16. fejezet a 4/a. Repedéselemzésben vizsgált hálózatot, a 17–21. fejezet a 4/b. Mintázatelemzésben vizsgált egyedi képleteket tárgyalja. Mindkét eljárás használhatja ugyanazt a fényképet és léptéket. A számpéldák a számításokat szemléltetik. A biológiai értelmezéshez és a pontosság megítéléséhez független megfigyelések szükségesek.

## 1. Mintavételi egység és vizsgálati terv

Egy megfigyelés a rektifikálás és vágás után kapott téglalap alakú munkakép. A repedéselemzésben minden képpont repedéshez, gerinchez vagy oldalhoz tartozik. A repedés optikai kontraszt és geometria alapján kijelölt árok. A gerinc kiemelkedő kérget jelöl. Az oldal a gerinc és az árok közötti feltételezett lejtő, ha az elkülönítése be van kapcsolva. A szín önmagában nem igazolja a magasságkülönbséget.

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

## 12. A repedések irányeloszlása és a hálózat osztályozása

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

## 16. A repedéselemzés eredményei és minőségi jelzései

Az Analysis_Status mezőben az ok mérhető hálózatot jelez. A zero_detected értékelhető eredmény megmaradt repedés nélkül. A teljes ablak gerinc, a repedésszám és a repedéshossz nulla, a repedést igénylő mennyiségek, például az átlagos szélesség vagy az irány üresek. Biológiai hiány megállapítása előtt ellenőrizzük a tónusválasztást, az élességet és a szűrés hatását.

A low_contrast jelzés oka három pixelnél kisebb képméret valamelyik irányban, vagy mindhárom RGB-csatornán hat intenzitásfokozatnál kisebb terjedelem. A mask_saturated teljesen repedésként azonosított képet jelez. Az incomplete hiányos vagy ellentmondásos geometriát, a not_run befejezett mérés hiányát jelöli. Érvénytelen állapotnál őrizzük meg az azonosítókat és a beállításokat, hagyjuk ki a mérési mezőket, és ismétlés előtt keressük meg az okot. A hiányzó értékeket a statisztikai feldolgozásban is őrizzük meg.

Az Analyzer_Version a program kiadását jelöli (1.0). A Segmentation_Version a maszkok eredeti verzióját őrzi meg, amely betöltött munkamenetnél eltérhet. A Min_Line_Length_cm a repedésfenekekre és a gerinctetőkre egyaránt vonatkozik. A repedéselemzés 70 oszlopos CSV-fájljának elején a metaadatok, a forrásnév, a lépték, a terület, az állapot, az elemzési és szegmentálási verzió, a tónus, az oldalelemzés és a három fizikai küszöb szerepel. Ha a Sample_ID hiányzik, az alapfájlnév kerül a helyére. Az ID a kiterjesztés nélküli név. Az Image_Name a kiterjesztést is megőrzi. Mappák között is egyedi azonosítókat használjunk. A többi mezőt a 10–15. fejezet határozza meg. A mértékegységet az utótag jelzi. Az export legfeljebb 12 értékes jegyet őriz meg. A kijelzés kerekítése nem határozza meg a mérés pontosságát.

## 17. Mintázatelemzés és számlálókeret

A 4/b. Mintázatelemzés a kéreg felszínén elkülöníthető képleteket vizsgálja. A léptéket a rektifikált, kalibrált munkakép adja. Az eljárás független a repedések maszkjától, tónusától és mélységadataitól. Ha csak a középpontot jelöljük meg, egy helyet rögzítünk. Körberajzoláskor a képlet vetületét határoljuk le, és a helyét a terület súlypontja adja. Ugyanahhoz a képlethez külön rögzíthető a típus (lenticella, dudor, egyéb vagy ismeretlen), az alak és az ellenőrzés eredménye. Az értelmezéskor is különítsük el őket.

Ha p a centiméterenkénti képpontok száma, akkor q = p/10 a milliméterenkénti képpontszám. A W × H képpontos képen m mm margóval a számlálókeret oldalai W/q − 2m és H/q − 2m milliméter hosszúak. Szorzatuk a keret F területe mm²-ben. A felső és a bal oldali határ a kerethez tartozik, az alsó és a jobb oldali határ kimarad. A margót a sűrűségi eredmények megismerése előtt válasszuk meg. A kereten kívül is fotózzunk le annyi kérget, hogy a szélső képletek körvonala követhető legyen.

Legyen N a keretbe eső középpontok száma. A terület cm²-ben F/100, a 100 cm²-re jutó darabszám 10 000N/F. Például egy 100 × 80 mm-es fotón 5 mm margó mellett a keret 90 × 70 mm-es, területe 63 cm². Ha 21 középpont esik bele, 100 cm²-re 33,3 képlet jut. Az egyes típusok sűrűségét ugyanígy számítjuk. A margó megváltoztatása az értékelt képletek körét és a viszonyítási területet egyaránt érinti.

A csak ponttal jelölt képlet a darabszám és a távolságok mérésében részt vehet, de a területe ismeretlen. A kereten kívüli középpontú képlet keretbe nyúló része is hozzájárulhat a borításhoz. A körberajzolt területeket a keret határán levágjuk. A borítás százalékban az így kapott területek uniójának és F-nek a hányadosa szorozva százzal. Az átfedések egyszer számítanak. A sokszögek uniójának területét vízszintes sávonként számítjuk. A sávhatárokat a csúcsok magassága, az élek metszéspontjai és a kerettel való metszéspontok adják. Egy sávon belül a fedett szélesség lineárisan változik, így a sáv közepén mért értéket a sáv magasságával szorozzuk, majd összegezünk. Ha a számításhoz 12 milliónál többször kellene aktív élt vizsgálni, a borítás üresen marad.

Üres mintában a borítás nulla. Ha minden képletnek csak a középpontját jelöltük meg, a borítás nem ismert. Vegyes felmérésnél a százalék csak a körberajzolt képletek vetületére vonatkozik. A számlálókereten átnyúló körvonal még lehet teljes. Ha azonban eléri a fénykép tényleges szélét, a képlet csonka lehet. A beszámított képletek közül ezeket szélsőként tartjuk nyilván, alakjuk az összesítésben ismeretlen. A méret és az irány összesítéséhez csak a kép szélétől elkülönülő, beszámított körvonalakat használjuk.

## 18. Képletek keresése, példák és ellenőrzés

Az automatikus keresés a munkakép felbontásán fut. Alapbeállításként minden képlettípust keresünk, a környezetüknél világosabb és sötétebb részleteket is. A hossztartomány 0,8–12 mm, az s érzékenység 50 az 1–100 skálán. A törzs dőlése és a margó kezdetben nulla. A hossz a körvonal két főtengelyre vett vetülete közül a hosszabb. A hosszkorlátokat q-val szorozva képpontokra váltjuk. Az alsó határ legalább két képpont, a felső legfeljebb a képátló.

Az egész értékű világosság Y = floor((77R + 150G + 29B + 128)/256). A képpontok halmozott összegeiből számítjuk a helyi átlagokat. A keresési tartományt egymást követő [a,b] részekre bontjuk, ahol b = min(3a, felső határ). Két négyzetes ablakot vizsgálunk, amelyek sugara floor(a/12), illetve ceil(0,8b) képpont. A széleken csak a képre eső részt használjuk. A kisebb ablak átlagából kivonjuk a nagyobbét. A D különbség alapján a világos képpontok feltétele D ≥ 20 − 0,16s, a sötéteké D ≤ −(20 − 0,16s). A nagyobb érzékenység a kontraszt és a pontszám küszöbét is csökkenti.

Az azonos előjelű képpontokat nyolcszomszédság alapján kapcsoljuk össze. Kiesnek a kép két szélső sorába vagy oszlopába nyúló foltok. Legalább max(5, a²/24) képpont kell, és a foltnak ki kell töltenie a tengelyekkel párhuzamos befoglaló téglalap legalább 20%-át. A téglalap átlója legalább a, hosszabb oldala legfeljebb 1,42b legyen. A téglalap közepén a választott előjelű kontrasztnak el kell érnie a helyi küszöb felét. Ha a belső ablak sugara pozitív, leválasztjuk a halvány peremet. A határ a külső átlagtól a belső felé számított különbség 40%-ánál van. Legalább öt képpont maradjon.

A megmaradt képpontok sarkait körülvevő konvex burokból legfeljebb 128 csúcsot tartunk meg. A jelöltet az L hosszának megfelelő mérettartományban vizsgáljuk. Kiesik, ha a B szélesség két képpontnál kisebb, L/B > 8, vagy a folt képpontszáma és a sokszög területének U aránya 0,63 alatti. Az U kiszámításakor a megmaradt képpontok számát osztjuk a konvex burok területével. A hányados felső határa egy. Az exportált konvexitási arányt a végleges körvonalból számítjuk.

A középpontot 16 egyenletes szögközű környezeti mintával hasonlítjuk össze egy 0,73L + 1 és 0,73B + 1 képpont féltengelyű ellipszisen. Minden mintánál floor(B/8) sugarú négyzetben átlagolunk. A mintapont essen a képre, és az alfaértéke legyen legalább 128. Sötét képletnél megfordítjuk a kontraszt előjelét. Legalább tíz külső minta legyen érvényes, legalább 69%-uknál érje el az előjeles különbség az 5-öt, és a C átlagkontraszt is legalább 5 legyen. A feltételt teljesítő minták aránya f, az előjeles kontrasztok teljes sokaságra számított szórása σ.

A g(x) függvény x értékét a [0,1] intervallumra korlátozza. Legyen e = L/B, a hossztengelynek a törzs keresztirányával bezárt szöge θ. Ekkor I = g((1 − U)/0,37) és J = (1 − |cos θ|)g((e − 2)/3). A megmaradt képpontok világosságának teljes sokaságra számított szórása T. A kezdeti pontszám g(0,56C/(C + σ + 1,5T + 8) + 0,23g(C/35) + 0,21f − 0,30I − wJ). A w értéke 0,15, ha a befoglaló téglalap kitöltöttsége legfeljebb 0,64, különben 0,30. Így a rombuszhoz hasonló, elkeskenyedő körvonalakat kisebb levonás terheli. A J tag csökkenti a törzs mentén futó hosszú árkok pontszámát, de emiatt valódi megnyúlt képletek is kimaradhatnak. A pontszám rangsorolásra szolgál. Valószínűségként nem értelmezhető.

A program előzetesen lenticellát javasol, ha e ≥ 1,8 vagy a befoglaló téglalap kitöltöttsége legfeljebb 0,64. Dudort javasol, ha e ≤ 1,45 és a kitöltöttség legalább 0,68, de 0,90 alatti. A többi típus kezdetben ismeretlen. Az összes képlet keresésekor minden típus megmaradhat. Lenticella vagy dudor keresésekor a javasolt típus szerint szűrünk. Az egyéb képlet választása az egyéb címkét rendeli a jelöltekhez. A külső megjelenésen alapuló besorolás anatómiai igazolásához független megfigyelés szükséges.

A keresés kihagyja az ellenőrzött helyekre eső új jelölteket. Az ellenőrzött példák használatakor minden elfogadott és elutasított képlethez a legmagasabb pontszámú közeli jelölt szolgál összehasonlítási alapként. Ilyen jelölt híján a kontrasztfeltételeknek megfelelő körvonal önmagában is használható, egy középponthoz azonban kell közeli találat.

Azonos előjelű kontrasztnál az i jelölt és a j példa hasonlósága exp(−2 ln²(Lᵢ/Lⱼ) − 3 ln²(eᵢ/eⱼ) − (ΔY/48)² − (ΔC/55)² − (Δkitöltöttség/0,18)²). A ΔY a középpontok világosságának különbsége. Ellentétes előjelnél a hasonlóság nulla. Legyen u az elfogadott, v az elutasított példákhoz mért legnagyobb hasonlóság, példa híján nulla. Ha u ≥ 0,55 és u > v, a jelölt átveheti az elfogadott példa ismert típusát. A pontszám módosítása +0,24u − 0,50v. Az eredményt a [0,1] tartományra korlátozzuk, és legalább 0,85 − 0,0045s pontot követelünk meg.

A megmaradt jelölteket csökkenő pontszám szerint vizsgáljuk. Két jelölt közül csak az egyik marad meg, ha az egyik középpontja a másik főtengelyeivel párhuzamos téglalapba esik. A téglalap a középponttól mindkét irányban az adott teljes tengelyhossz 0,52-szereséig terjed. Ez kiszűri a több mérettartományban észlelt ismétlődéseket, de összeérő képletek is kimaradhatnak. A téves találatok mellett a hiányokat is ellenőrizzük. Új kereséskor az ellenőrzött képletek megmaradnak, a függőben lévő javaslatok lecserélődnek. A program nem tanul más munkamenetek adataiból.

A konvex burokból kimaradó bemélyedéseket kézzel rajzolhatjuk meg. Az érvényes körvonal 3–128 csúcsú, önmagát nem metsző sokszög, amelynek területe legalább egy négyzetpixel. A szétválasztás a két kijelölt ponton átmenő egyenessel történik. Két érvényes résznek kell keletkeznie. Az összevonás konvex burkot képez, így a részek közti hézagot is kitöltheti. Mindkét művelet eredményét ellenőrizzük, szükség esetén rajzoljuk újra. Egy mintában az elutasított találatokkal együtt legfeljebb 1000 bejegyzés lehet. A memóriaigény korlátozására 8000 ideiglenes jelölt összegyűlésekor a keresés a legmagasabb pontszámú 4000-et tartja meg, majd folytatódik. A csonkolt találati lista hiányos felmérést jelent.

## 19. Vetületi alak és irány

A képpontban megadott (xᵢ,yᵢ) csúcsok sorát az első csúccsal zárjuk. Legyen cᵢ = xᵢyᵢ₊₁ − xᵢ₊₁yᵢ. A terület a = |Σcᵢ|/(2q²) mm², a kerület P = Σ√(Δxᵢ² + Δyᵢ²)/q mm. A súlypont x koordinátája képpontban Σ(xᵢ + xᵢ₊₁)cᵢ/(3Σcᵢ), az y koordináta hasonlóan számítható. A mérést a körülhatárolt területen végezzük. Egy egyenes oldal súlya változatlan marad, ha több ponttal rajzoljuk meg.

A terület kovarianciamátrixából kapott főirány szöge ½atan2(2cov(x,y), var(x) − var(y)). Ha a sajátértékek különbsége legfeljebb az összegük 10⁻⁹-szerese, az irány határozatlan. Ilyenkor az alak illesztéséhez a súlyponttól legtávolabbi csúcsok egyikét használjuk viszonyítási pontként. A csúcsokat a választott tengelyre és a rá merőlegesre vetítjük. Mindkét vetület legnagyobb és legkisebb értékének különbségét q-val osztjuk. A hosszabb szakasz az L hossz, a rövidebb a B szélesség milliméterben. A megnyúltság L/B, a befoglaló téglalap kitöltöttsége a/(LB), a köralakúság 4πa/P², a konvexitási arány a osztva a konvex burok területével. A körvonal finom egyenetlenségei növelik P-t és csökkenthetik a köralakúságot. Hasonló képfelbontást és rajzolási részletességet használjunk.

Egy 8 × 3 mm-es ellipszis és egy ugyanekkora átlójú rombusz megnyúltsága egyaránt 2,67. Az ideális ellipszis a téglalap π/4 részét tölti ki, területe 6π ≈ 18,85 mm². A rombusz a téglalap felét foglalja el, területe 12 mm². A megnyúltság önmagában nem különíti el őket.

Az automatikus alakbesoroláshoz a főtengelyekhez igazított téglalap középpontját az origóba helyezzük, és mindkét oldalt két egység hosszúra skálázzuk. Az átalakított körvonalat az ellipszis x² + y² ≤ 1 és a rombusz |x| + |y| ≤ 1 tartományával hasonlítjuk össze. Mindkét illeszkedési érték a metszet és az unió területének hányadosa. Három képpontnál kisebb szélességnél az alak ismeretlen. Ha a konvexitási arány 0,78 alatti, az alak szabálytalan. Ha az illeszkedési értékek különbsége 0,06-nál kisebb, az alak ismeretlen. Egyébként a jobb illeszkedésű rombuszhoz legalább 0,76, az ellipszishez legalább 0,82 kell. Utóbbi L/B < 1,2 esetén kerek. Ha a jobb illeszkedés sem éri el a küszöböt, az alak szabálytalan. A küszöbök az eljárás részei. Őrizzük meg a bizonytalan alakokat, és dokumentáljuk a kézi felülbírálást.

A teljes körvonalú, beszámított képletek hosszát, szélességét, területét, megnyúltságát, köralakúságát, konvexitási arányát és kitöltöttségét azonos súllyal átlagoljuk. A hossz, a szélesség és a terület mediánját is megadjuk. Páros elemszámnál a két középső érték átlagát vesszük. Az alak szerinti darabszámnál a kézi besorolás felülírja az automatikusat. Ha K az ismert alakú képletek száma, és a j osztályba nⱼ tartozik, akkor a rombuszok százalékos aránya 100n_rombusz/K. Az alakváltozatosság a nem üres osztályokra számított −Σ(nⱼ/K)ln(nⱼ/K) entrópia, nat egységben. Ha K = 0, egyik mutató sem értelmezhető. Közöljük az ismeretlen alakú képletek számát és arányát az összes beszámított képletre vetítve. Az interkvartilis terjedelem a 75. és a 25. percentilis különbsége. A rendezett mintában nullától számozva az (n − 1)p helyen lineárisan interpolálunk, ahol p = 0,75 vagy 0,25. A 100 cm²-re számított sűrűség százszorosa adja a négyzetméterenkénti értéket.

A törzs α dőlésszögét a képen a függőlegestől az óramutató járásával egyezően adjuk meg. A törzs keresztiránya ugyanennyire tér el a kép vízszintesétől. A hosszabb vetület képhez viszonyított, azonos irányban mért szögéből kivonjuk α-t, majd az eredményt a [0°,180°) tartományra hozzuk. Ez adja θ-t. A csak középponttal jelölt, határozatlan főirányú, három képpontnál keskenyebb vagy L/B < 1,2 arányú képleteket kihagyjuk az irányok összesítéséből. A 0°-tól vagy 180°-tól legfeljebb 20°-kal eltérő irány keresztirányú, a 90°-tól legfeljebb 20°-kal eltérő tengelyirányú, a többi ferde. A minta égtáji kitettsége ettől független adat.

Az irányok százalékos arányának nevezője az értékelhető szögek n száma. Ezekből C = Σcos(2θ)/n, S = Σsin(2θ)/n és R = √(C² + S²). A szögfüggvényekhez a fokokat radiánra váltjuk. Minden képlet azonos súlyú. A C irányegyensúly +1, ha minden képlet keresztirányú, és −1, ha mind tengelyirányú. Az R az egy tengely körüli tömörülés erősségét méri. Ugyanannyi keresztirányú és tengelyirányú képlet esetén C ≈ 0, ahogy akkor is, ha minden képlet 45°-os. Az R az első esetben nullához, a másodikban egyhez közelít. A szögszórás (180/π)√(−2 ln R)/2 fok, ha R > 10⁻¹². A 12. fejezet a repedések hosszával súlyoz és a kép tengelyeihez viszonyít, így más kérdésre válaszol.

## 20. Legközelebbi szomszédok és keresztirányú sávok

Ha a keretben legalább két középpont van, mindegyikhez megkeressük a hozzá legközelebbi másik beszámított középpontot. Az euklideszi távolságok mediánját milliméterben adjuk meg. A csoportosulási arányhoz a távolságok számtani átlagát osztjuk a teljes térbeli véletlenszerűség mellett várható átlaggal. A téglalap alakú keret F területe mm²-ben, P_f kerülete mm-ben szerepel. A várható átlag Donnelly-féle közelítése 0,5√(F/N) + (0,0514 + 0,041/√N)P_f/N. A szélhatás korrekciója a várható értékre vonatkozik. A közölt medián korrigálatlan.

Az egynél kisebb hányados ehhez a viszonyítási alaphoz képest csoportosulásra, az egynél nagyobb szabályosabb térközökre utal. Leíró mutatóról van szó. A kis elemszám, a véges méretű képletek közötti kizárás, az ismételten megjelölt középpontok, az eltérő észlelhetőség és a törzs menti fokozatos változások mind befolyásolják. Térbeli hipotézis vizsgálatához hasonló geometriájú és méretkorlátú független szimulációkat használjunk.

A sávok a középpontok elrendeződését írják le. A keresztirányban megnyúlt képletek elszórtan is állhatnak, és függőleges rombuszok is alkothatnak keresztirányú sorokat. A keresztirányhoz képest három szögben (0°, −4°, +4°) vizsgálunk párhuzamos sávokat. A keret sávokra merőleges vetületének hossza D mm. A sávszélesség w = min(3 mm, 0,10D), μ = Nw/D, a szükséges legkisebb csoportlétszám pedig max(3, ceil(μ + 2√μ)). Ez keresési szabály, nem tartozik hozzá szignifikanciaszint.

A középpontokat a sávokra merőleges koordinátájuk szerint rendezzük. Minden ponttól indulva összegyűjtjük a w távolságon belüli következő pontokat. A sáv középvonala a két szélső merőleges koordináta között félúton fut. A pontok középvonalra vetített terjedelme érje el a vonal kereten belüli hosszának legalább 30%-át. Előnyben részesítjük a nagyobb létszámú, egyezéskor a keskenyebb csoportokat. Egy pont csak egy sávhoz tartozhat, a középvonalak távolsága legalább w. A legtöbb pontot sávokba rendező irányt választjuk, döntetlennél azt, amelynél kisebb a csoportok merőleges terjedelmének összege.

A sávokba eső középpontok százalékos aránya a besorolt pontok számának százszorosa osztva N-nel. A sávköz a szomszédos középvonalak merőleges távolságának mediánja milliméterben, amihez legalább két sáv kell. A folytonosság méréséhez a képletek körvonalát a középvonalra vetítjük, a vetületeket a látható szakaszra korlátozzuk, és uniójuk hosszát elosztjuk a szakasz hosszával. A sávok százalékos értékeit átlagoljuk. Ha nincs sáv, vagy bármelyik sávtag körvonala hiányzik, a folytonosság nem ismert. Különálló képletek vetülete is lehet folytonos. A felvétel a törzsnek csak egy helyi részletét mutatja.

Vegyünk egy 100 × 100 mm-es kvadrátot függőleges törzsön. Helyezzünk el három vízszintes sorban négy-négy, egyenként 16 mm hosszú és 5 mm széles, függőlegesen megnyúlt rombuszt. A szomszédos középpontok távolsága egy soron belül 25 mm, a sorok között 30 mm legyen. Mind a 12 középpont sávba esik, a rombuszok mégis csak a sorok látható hosszának 20%-át fedik le. Az irányegyensúly −1. A képletek egyenként tengelyirányúak, a sorok viszont keresztirányúak.

## 21. A mintázatelemzés adatai és eredménytáblái

Az accepted, pending és rejected mezőben az egész fényképre vonatkozó elfogadott, függőben lévő és elutasított képletek száma szerepel. A sűrűséghez használt darabszám a kerettől is függ. A mintázatelemzés összesítő CSV-fájljában ugyanahhoz a mintához két sor tartozik. A scope mező reviewed értékénél csak az elfogadott képletek szerepelnek. Az inclusive sor az elfogadott és a függőben lévő találatokat egyaránt tartalmazza, ez felel meg a képernyőn látható statisztikának. Az elutasított képletek mindkettőből kimaradnak. Közöljük, melyik sort használtuk. Teljes ellenőrzés után a két sor a scope mező kivételével megegyezik. A két sort egyetlen mintához tartozó eredményként kezeljük.

A képletenkénti CSV-fájl az elutasított és a kereten kívüli bejegyzéseket is tartalmazza. A darabszám a status és az inFrame mezővel ellenőrizhető. Az edge mező jelzi a kép szélén levágott körvonalakat. A detectionAxisDeg az utolsó automatikus kereséskor beállított dőlés, az axisDeg a méréshez használt jelenlegi érték. A centerXmm és centerYmm koordináták kezdőpontja a munkakép bal felső sarka. A source megkülönbözteti a kézi felvételt, az automatikus javaslatot, a szétválasztást és az összevonást. A suggestedKind és a score az eredeti javaslatra utal. A kind a jelenlegi típust, a measuredShape a számított alakot, a shapeOverride a kézi választást, a shape az eredő besorolást mutatja. Az inclusiveBand az összes elfogadott és függőben lévő találatból illesztett sáv sorszáma. A függőben lévő találatok elhagyása a teljes sávrendszert módosíthatja.

Egyetlen megjelölt ponthoz nem tartozik mért terület, kerület, tengelyhossz vagy irány. A hiányzó értékeket hagyjuk üresen. A reviewed sorban a nulla darabszám azt is jelentheti, hogy az ellenőrzés még el sem kezdődött. A hiány értelmezése előtt ellenőrizzük a pending és a truncated mezőt, a fényképet és az észlelés fizikai méretkorlátait. Ha nincs bejegyzés, a képletenkénti táblázat csak a fejlécet tartalmazza.

## 22. Ökológiai következtetés és validálási terv

A borítás a vetületi területfoglalást, az élsűrűség a határhosszt, az elágazási intenzitás az úthosszra jutó csatlakozásokat méri. Eltérő élőhelyi kérdésekre adnak választ. Az epifitonok előfordulásával való összefüggés vizsgálatára például hasonló borítás mellett hasonlítsuk össze a kis és nagy élsűrűségű mintákat. Az élőlényeket függetlenül mérjük fel. Egyetlen indexből sem következik önmagában az élőhely minősége, a biodiverzitás, a nedvesség vagy a kéreg kora.

A hangolás előtt különítsük el a beállításhoz és az ellenőrzéshez használt fákat. Független megfigyelők írott módszer szerint rajzolják körbe a referenciaterületeket. Osztályonként számoljuk meg a helyes pozitív (TP), téves pozitív (FP) és téves negatív (FN) pixeleket. A metszet és unió hányadosa TP/(TP + FP + FN). A Dice-együttható 2TP/(2TP + FP + FN). A nulla nevezőket külön jelöljük. Közöljük az osztálytévesztéseket, határeltéréseket, hossz- és elágazási hibákat. Az azonos terület elfedheti az eltolódott hálózatot.

Több megfigyelővel ismételjük meg a referenciaskálák kijelölését és a szegmentálást. A választott eljárás körül külön változtassuk a léptéket és az egyes fizikai küszöböket, majd ellenőrizzük a kombinációkat. Táblázatban közöljük a mérőszámok és a mintázati osztály változását. A bizonytalanságot fánként értékeljük, például a fák valamennyi kvadrátjának együttes újramintázásával. Az összefüggő pixelek és a szabályos távolságonként vett szélességminták nem független biológiai ismétlések.

Az egyedi képleteket legalább két megfigyelő egymástól függetlenül jelölje meg reprezentatív fényképeken. Árnyékos, zuzmós, sebhelyes és hámló kérget is vizsgáljunk. Előre rögzítsük, hogyan párosítunk egy találatot egyetlen referenciaképlettel. Az egyező pár TP, a pár nélküli javaslat FP, a kimaradt referenciaképlet FN. A helyes találatok aránya TP/(TP + FP), a felismert referenciaképleteké TP/(TP + FN). Közöljük a darabszám torzítását, a körvonalak átfedését, az irányítatlan tengelyek kisebbik szögét, valamint a típusok és alakok tévesztési mátrixát. A nyers javaslatokat és az ellenőrzött eredményeket külön értékeljük.

A sávokhoz tartozást függetlenül berajzolt sorokkal ellenőrizzük. Futtassuk ugyanazt a keresést véletlenszerű elhelyezés mellett is, azonos sűrűséggel, kerettel, képletméretekkel és kizárási távolságokkal. Sokféle helyzetet és dőlést vizsgálva véletlenül is találhatunk látszólagos sorokat. Egyetlen szemből készített felvétel alapján nem igazolható, hogy egy sáv körbeéri a törzset. A lenticellák összetéveszthetők a hegekkel, a dudorok magassága pedig a képből nem mérhető. Az azonosítást és a felszíni kiemelkedéseket a terepen ellenőrizzük.

## 23. Szoftverfelépítés és reprodukálhatóság

Az új repedéselemzéseknél a Segmentation_Version értéke 1.0-r2. Az alkalmazás verziója továbbra is 1.0. Az OpenCV véletlenszám-generátorának kezdőértéke minden képnél 0. Mindkét k-közép eljárás figyeli az ismétlésszámot és a középpontok elmozdulását. Az irányonkénti morfológiai zárások az eredeti színmaszkból indulnak ki. Így az egyik irányban kialakult kapcsolat nem terjed tovább másik irányban. A komponensek statisztikáit a WebAssembly memóriájának növekedésekor is megőrzi a program. A korábbi maszkok betöltéskor megtartják a forrásuk verziójelét. Az újraosztályozás módosíthatja az eredményt, ezért őrizzük meg az eredeti munkameneteket, és az összehasonlított mintákat egységes módszerváltozattal dolgozzuk fel.

Betöltéskor a program ellenőrzi a kalibrálást, a maszkok méretét és az osztályok lefedettségét, a repedésazonosítók egyediségét és a csomópontok összesítését. A hiányzó gerincmaszk a repedés- és oldalmaszk egyesítésének komplementereként visszaállítható. Bekapcsolt oldalelemzésnél az oldalmaszk hiánya nem oldható fel egyértelműen. Az ellentmondásos geometria hiányos eredményhez vezethet. A program kizárja az eltérő mértékegységekben egymásnak ellentmondó mélységadatokat. A régebbi munkamenetekből újrarajzolt vonalak képpontonként eltérhetnek az eredetitől.

A bemeneti kép legfeljebb 25 millió, az elemzett vagy rektifikált kép 13 millió képpontos lehet. A hosszabb oldal felső határa 16 384 képpont, a léptéké 4096 képpont/cm, az elemzés szerkezeti eleméé 511 képpont, a szélességi minták száma legfeljebb egymillió. A rektifikálás egyszerre legfeljebb 256 képsorhoz készít leképezést, a felbontás változatlan marad. A .bark fájl legfeljebb 128 MiB, kicsomagolva 192 MiB lehet, ebből a JSON legfeljebb 32 MiB. A kötegelt ZIP-mentés a körülbelül 64 MiB-os határt elérő kép után szünetel. A rendelkezésre álló memória eszközönként eltér.

A betöltést és a felhasználói műveleteket a src/main.js irányítja. A src/state/AppState.js tárolja az aktuális munkaképet, nézetet és elemzést. A src/image/ImageLoader.js a böngésző dekódolását, TIFF- és BMP-segédprogramokat, HEIC/HEIF esetén igény szerint betöltött heic-to dekódert használ. Ellenőrizzük a tájolást, színt és léptéket. A tároló fájlválasztója a demo/for_analysis.png fájlt és a test_images mappa _overlay végű képeit rektifikált, 10 cm széles mintának tekinti. Az automatikus kalibrálás az elérési úthoz kötődik, azonos nevű helyi fájlokra nem vonatkozik. A nyers felvételekhez referenciaskála szükséges. A bemutató az eredeti munkamenettől elkülönítve fut.

Az OpenCV.js külön Web Worker szálon fut. A js/v53/analysis.js ellenőrzi a léptéket és a geometriát, majd meghívja a js/pipeline/analysis_v50.js kódját. A pixelosztályozás a src/algorithms/segmentation.js és ridgeSideClassify.js fájlokban, a repedésfenekek, gerinctetők és csomópontok kezelése a js/algorithms könyvtárban található. A hossz szerint súlyozott méréseket a js/v53/network.js, a terepi adatokat a js/v53/depth.js kezeli. A js/v53/result.js az elemzéskori állapotból állítja össze a közös eredménysort. A csúszka utólagos módosítása nem írja át a kész eredményhez használt beállítást.

A mintázatelemzés moduljai a src/pattern könyvtárban találhatók. A képen a detection.worker.js külön szálon futtatja a keresést. A detect.js és a detectorShape.js állítja elő a javaslatokat. A model.js ellenőrzi a geometriát és tárolja a döntéseket. A geometry.js az egyedi méréseket, a metrics.js a kereten belüli összesítéseket számítja. A results.js újra felhasználja az eredményeket, amíg az adatok, a képméretek és a kalibrálás változatlanok. A két mintázati táblát a csv.js készíti. A session.json választható pattern_analysis és pattern_layers mezői a képletek adatait és a rétegek beállításait őrzik. Megnyitáskor a program ellenőrzi a mentett körvonalakat, és újraszámítja a statisztikát.

A src/io/session.js a session.json, image.png, valamint az elérhető maszkok és geometria felhasználásával .bark ZIP-fájlt készít. Régebbi, kompatibilis munkamenet megnyitásakor a tárolt geometriát a jelenlegi definíciók szerint újramérheti. Az eredeti fotót és archívumot külön őrizzük meg, és mindkét verziót jegyezzük fel. A PNG a rétegbeállításokat szemlélteti. A CSV önmagában nem elegendő a szegmentálás visszaállításához. A böngésző helyben dolgozik. A hibajelentés mailto hivatkozással megnyitja a levelezőprogramot. A hivatkozásban nincs munkamenetadat. A .bark fájlt a felhasználó töltheti le és csatolhatja a levélhez.

A megismételhető építéshez Node 24, npm ci és npm run dev szükséges. Futtassuk az npm test és az npm run build parancsot. A statikus oldalt a Vite készíti. Rögzítsük a Git-verziót, a függőségek zárolási fájlját, a böngészőt, a bemeneti képméretet és a vonalkeresés módosított beállításait. Algoritmusmódosítás előtt hasonlítsuk össze a tests/v53 rögzített geometriáit és CSV-mintáit. Ellenőrizzük a maszkok felosztását, az egységeket, a hiányzó értékeket, az átfedő mélységeket, a kilépéseket és a visszatöltést. A regressziós tesztek a tesztmintákon ellenőrzik a következetességet. A terepi pontosság megítéléséhez független megfigyelések szükségesek.

## 24. Közlés és módszertani források

A programra az idézés gombbal elérhető formában hivatkozzunk. Közöljük a kódverziót, a felvételi eljárást, a léptéket, a kivágást, a tónust, a küszöböket, az oldalelemzést, a kizárásokat, a független fák számát és a mélységmérések lefedettségét. A mintázatelemzésnél adjuk meg a patternVersion értékét, a keresett típust, a kontrasztot, a hossztartományt, az érzékenységet, a dőlést, a margót, a példák használatát, a darabszámkorlátokat, az ellenőrzés módját, a teljes és a bizonytalan képletek számát és a felhasznált összesítést. Jelezzük az alapértékektől való eltérést. Az alábbi források a módszertani alapokat ismertetik. Az alkalmazás saját küszöbeit és döntési szabályait a szoftver határozza meg.

CIE (2018). Colorimetry, 4th edition. CIE 015:2018.

Clark, P. J. & Evans, F. C. (1954). Distance to nearest neighbor as a measure of spatial relationships in populations. Ecology 35, 445–453. doi:10.2307/1931034.

Donnelly, K. (1978). Simulations to determine the variance and edge-effect of total nearest-neighbour distance. In I. Hodder (ed.), Simulation Studies in Archaeology. Cambridge University Press.

Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. Numerische Mathematik 1, 269–271. doi:10.1007/BF01386390.

Douglas, D. H. & Peucker, T. K. (1973). Algorithms for the reduction of the number of points required to represent a digitized line or its caricature. The Canadian Cartographer 10, 112–122. doi:10.3138/FM57-6770-U75U-7727.

Fisher, N. I. (1993). Statistical Analysis of Circular Data. Cambridge University Press.

OpenCV 4.x. Image processing and core array operations. https://docs.opencv.org/4.x/
