# Bark Microquadrat Analyzer · Módszerek és értelmezés · 1.0

Az 1–3. fejezet a két elemzés közös mintavételi és kalibrálási alapjait ismerteti. A 4–16. fejezet a 4/a. Barázdaelemzésben vizsgált hálózatot, a 17–21. fejezet a 4/b. Mintázatelemzésben vizsgált egyedi képleteket tárgyalja. Mindkét eljárás használhatja ugyanazt a fényképet és léptéket. A számpéldák a számításokat szemléltetik. A biológiai értelmezéshez és a pontosság megítéléséhez független megfigyelések szükségesek.

## 1. Mintavételi egység és vizsgálati terv

Egy megfigyelés a rektifikálás és vágás után kapott téglalap alakú munkakép. A barázdaelemzésben minden képpont barázdához, ormóhoz vagy oldalhoz tartozik. A program a barázdát az optikai kontraszt és a geometria alapján határolja le. Az ormó kiemelkedő kérget jelöl. Az oldal az ormó és a barázdaalj közötti feltételezett lejtő, ha az elkülönítése be van kapcsolva. A szín önmagában nem igazolja a magasságkülönbséget.

A fényképezés előtt rögzítse a fák kiválasztását, a kvadrátok helyét és a kizárási feltételeket. A törzs tengelye legyen függőleges. Egységesítse a mintavételi magasságot, kitettséget, megvilágítást, élességet, tárgytávolságot és nedvességi állapotot. Rögzítse a fa és a kvadrát azonosítóját, a fajt, kerületet, mellmagassági átmérőt (DBH), kéregvastagságot és dátumot. A metaadat tájolása a kitettség. A képen mért szögek a képtengelyekhez viszonyítanak, így a kép forgatása megváltoztatja az értelmezésüket.

Több termőhelyen több fát mintázzon. Az egy fán elhelyezett kvadrátok fejlődéstörténete és környezete közös. Alkalmazzon hierarchikus elemzést, vagy összesítsen a független mintavételi egységek szintjén. Az egy négyzetméterre vetített sűrűség is a megfigyelt kvadrátot jellemzi. Kis ablakokban hosszú vonalak csonkolódnak, zárt foltok megnyílhatnak. Hasonló ablakméreteket használjon.

## 2. Térbeli referencia és osztásjelek

A koordináták a bal felső saroktól jobbra és lefelé nőnek. A rektifikált síkon mindkét irányban azonos léptéket feltételezünk. A képernyő felbontása és a nagyítás nem módosítja a kalibrálást.

$$
p=\frac{W}{B},\qquad A=\frac{WH}{p^2}
$$

W és H a szélesség és magasság képpontban, B a valódi szélesség cm-ben, p az egy cm-re jutó képpontok száma, A a vetületi terület cm²-ben.

A két skálát azonos irányban rajzolja be. A szürkeszintet közel képpontonként bilineárisan mintavételezzük. A simításhoz a jelet a széleken nullákkal egészítjük ki.

$$
u_i=255-g_i,\quad z_i=\frac{u_{i-1}+2u_i+u_{i+1}}4
$$

i a skála menti minta sorszáma, g a szürkeszint, u a sötétség, z a simított sötétség. A sötét osztásjelek csúcsokat adnak.

Az s érzékenységnél (alapérték 70) a küszöb min(z) + 0,85(1 − s/100) max(1, max(z) − min(z)). A belső csúcs legyen nagyobb a küszöbnél és a bal szomszédnál, a jobb szomszédnál pedig legalább akkora. A max(2, floor(n/450)) mintánál közelebbi csúcsok közül az erősebb marad, ahol n a profil hossza. Nagyobb érzékenységnél gyengébb jelek és több háttérrészlet is bekerül.

$$
T=z_{\min}+0.85(1-s/100)\max(1,z_{\max}-z_{\min})
$$

T a csúcsok küszöbe, s az érzékenység, a két z érték a simított jel minimuma és maximuma.

## 3. Kalibrálás, rektifikálás és vágás

A kalibrálás előtt ellenőrizze az osztásjeleket. Két skálánál a kezdőpont és az osztásköz legyen azonos. Törölje az ismétlődő jeleket és pótolja a hiányzókat. Egy kimaradt osztás minden további koordinátát eltol.

$$
\Delta=\frac{d}{|j-i|},\qquad x_k=k\Delta
$$

i és j két eltérő osztásjel száma, d a távolságuk cm-ben. Δ egy osztás hossza cm-ben. A k jel távolsága a nullától xₖ cm.

A rektifikációs bemutató a demo/for_rectification.jpg kép két 10 cm-es skáláját használja. A skálákról eltávolítottuk a beszállító négy feliratát. Mind a négy felirat a méréshez használt osztásjeleken és a vizsgált kéregfelületen kívül volt. Mindkét skálán kövesse a kiemelt pontokat. A Osztásjelek betöltése gombbal visszaállíthatja az ellenőrzött, szerkeszthető jeleket. Minden milliméterre egy jel jut. A két végponttal együtt skálánként 101 jel van, 0-tól 100-ig számozva.

Kalibráláshoz jelölje ki a 40-es (4 cm) és az 50-es (5 cm) jelet. Az 1 cm-es szakaszon 50 − 40 = 10 osztásköz van, így Δ = 1 cm / 10 = 0,1 cm = 1 mm. Az utolsó jel távolsága a kezdőponttól 100 × 0,1 cm = 10 cm.

A középső részen általában kisebb az objektív széltorzítása. Rövid alapszakaszon viszont a kijelölési hiba relatív hatása nagyobb lehet. A kiválasztott pár a fizikai lépésközt adja meg. A térbeli leképezést az összes megtartott jel alakítja, ezért a hibás szélső pontot a középső pár nem javítja ki. A program nem becsül objektívmodellt.

### Két referenciaskála

Mindkét referenciaskálán az egymás utáni jelek képpontban mért távolságainak összegét elosztjuk a centiméterben mért terjedelemmel. A két lépték átlaga p. A közös vízszintes tartomány és p szorzatának kerekített értéke a kimenet szélessége. A közös tartomány két végén az azonos centiméterértékekhez tartozó pontok között mérjük meg a két skála egyenes vonalú távolságát. A két távolság kerekített átlaga adja a magasságot képpontban. A hosszabb skála túlnyúló szakasza nem növeli a magasságot.

$$
p=\frac{1}{2}\left(\frac{L_t}{B_t}+\frac{L_b}{B_b}\right)
$$

L az osztásjelek közötti képponttávolságok összege, B a skálahossz cm-ben. A t a felső, a b az alsó skálát jelöli. Az átlagos p mértékegysége képpont/cm.

Minden közös c helyen a két szomszédos jel között interpoláljuk a felső T(c) és alsó B(c) pont koordinátáit. A 0 és 1 közötti v relatív sormagasságban a forráskép (1 − v)T(c) + vB(c) pontjából köbös interpolációval mintázunk. Ez kiegyenesíti a két mérce közötti sávot. A takart részek és a helyi domborzat nem nyerhetők vissza. Az m mm-es margó kerekítés előtt mp/10 képpont. Vágáskor p megmarad, A változik. Osztályozás előtt távolítsa el a keretet.

### Egy referenciaskála

A törzs görbületét követő, vízszintes, hajlékony skála szükséges. Csak a megjelölt szél helyzete ismert. A program egyenlő fizikai távolságokban lineáris interpolációval kiegyenesíti ezt a szélt, majd a fenti köbös interpolációval párhuzamos sávokat mintáz.

$$
p=\frac{\mathrm{round}(L)}{B},\qquad S(c,d)=T(c)+d\,\mathbf{n}
$$

L a kijelölt vonal hossza képpontban, B a kalibrált szakasz hossza cm-ben, p a kimeneti kép centiméterenkénti képpontszáma. T(c) a skála mentén c cm-nél interpolált pont a forrásképen. Az n egységvektor a két végpontot összekötő egyenesre merőleges és a választott oldal felé mutat. S(c,d) a skálától d képpontra lévő forráspont. A mintavétel a jelölt széltől egy képpontra kezdődik, és a képbe mindenütt beleférő legnagyobb közös mélységig tart. Az átfedés elkerülésére a jeleknek a két végpont által meghatározott irányban előre kell haladniuk.

A közelítés mindkét irányban ugyanazt a p értéket használja. A skála mentén javítja az osztások távolságát, de a szemközti szél helyzete, a nagyítás keresztirányú változása és a térbeli görbület nem becsülhető. A lépték szisztematikus hibája a hosszban első, a területben második hatványon jelentkezik. A sűrűség a becsült területtel fordítottan arányos. A minták összevonásánál ezt vegye figyelembe. Egy skálánál a Bark fájl rectification.singleScale mezője tárolja a választott oldalt, a CSV Rectification mezője pedig single_scale_ előtaggal jelzi azt.

## 4. A barázdák tónus szerinti osztályozása

A böngésző színes képpontokra bontja a fotót. Az OpenCV a BGR képet 8 bites Lab térbe alakítja. Az L világosság 0–255 közötti, az a és b színcsatorna semleges értéke közel 128. Az alábbi állandók e kódolt értékekre és a 8 bites vörös, zöld, kék R, G és B csatornákra vonatkoznak. Átskálázás nélkül nem alkalmazhatók közvetlenül a CIE L*a*b* értékeire.

Sötét. Kilenc képpont átmérőjű bilaterális szűrő simítja a Lab képet, 75-ös szín- és térbeli szigmával. Az erős éleknél kevésbé keveri a két oldalt. A négycsoportos k-közép eljárás minden x képpontvektort a négyzetes euklideszi távolság szerinti legközelebbi μ középponthoz rendel. A célfüggvény Σᵢ ‖xᵢ − μ(osztályᵢ)‖². Az OpenCV k-means++ inicializálással tíz kísérletet végez, legfeljebb tíz iterációval vagy 1-es középpont-elmozdulási tűréssel. A legkisebb átlagos L értékű csoport szolgáltatja a jelölteket.

Vörösesbarna. Az általános eljárásban a kezdőpont kijelöléséhez négy feltételnek egyszerre kell teljesülnie. R > 1,10G, G > B, R > 50 és a > 132. Ezek a relatív vörösséget, a meleg színeket és a minimális világosságot vizsgálják. Vörös zuzmó, elszíneződés és színhiba is megfelelhet.

Vegyes. Ha az alább ismertetett hosszanti vizsgálat feltételei nem teljesülnek, az általános eljárással kapott sötét és vörösesbarna jelöltek képpontonkénti uniójából indulunk ki. A meleg színű ormótető is teljesítheti a színfeltételeket, különösen a keret szélén, árnyékban. Az 1.0-r7 változat az összefüggő területek mérése előtt minden jelöltnél ellenőrzi a környezetéhez képest kisebb világosságot vagy az erős vörös színt.

$$
C\leq \max(0.45\bar{G},\,0.77B_G)
\quad\lor\quad
\bigl(W=1\ \land\ R-G\geq\max(18,\,0.30G)\bigr)
$$

C a zöld csatorna átlaga egy 0,6 × 0,6 mm-es ablakban. Ḡ a teljes kép zöld csatornájának átlaga. B_G a zöld csatorna átlaga az ugyanide központosított, szélesebb, 12 × 4 mm-es ablakban. A szélességet a törzsre keresztben mérjük. R és G a képpont vörös és zöld értéke a 0–255 skálán. W a már összekötött vörösesbarna maszkban 1, azon kívül 0. A bal oldali feltétel a környezetüknél sötétebb részeket és a nagyon sötét barázdaközepeket fogadja el. A jobb oldali feltétel az erősen vörös jelölteket világosabb felszínen is megtartja. A két feltétel közül elég egynek teljesülnie.

Az ablakok méretét képpontra váltjuk, a legközelebbi egészre kerekítjük, a páros értéket eggyel növeljük. A méret 1 és 511 képpont közé esik. Az átlagolás tükrözött képszélekkel és 8 bites kerekítéssel történik. Az elfogadott jelölteken 1,5 mm-es függőleges morfológiai zárással hidaljuk át a rövid megszakításokat. A visszakapott pontokat csak az eredeti unión belül tartjuk meg, ha C legfeljebb B_G 82%-a. Az átfedő képpont egyszer számít. Ezt követi a szokásos területi szűrés és simítás.

A kétféle ablakméret segít elkülöníteni a csertölgy mintaképének felső és középső, barnás ormóit a köztük húzódó sötétebb barázdáktól. A szűrés függőlegesen álló törzset feltételez. A halvány barázdák megszakadhatnak, és sötét elszíneződések is megmaradhatnak. A küszöböket a csertölgy képeinek figyelembevételével alakítottuk ki. A besorolás pontosságának becslése függetlenül körülhatárolt mintákat igényel.

Világos. Az egyidejű feltételek L > 110, b > 130, 128 ≤ a ≤ 148 és R ≥ G > B. Ez meleg, világos színeket keres. Fényfolt vagy világos, szabaddá vált faanyag is téves találat lehet. A csoportok összehasonlítása előtt jellemző fák ismert barázdáin válasszon tónust.

Hosszanti sávok a Vörösesbarna és a Vegyes tónusnál. Az 1.0-r7 változat az általános eljárás előtt ellenőrzi, hogy a függőlegesen álló törzsön vannak-e összefüggő, meleg árnyalatú barázdák. A rövid keresztirányú paraszemölcs színe hasonlíthat a barázda színére, az árnyékos oldal pedig sötétebb lehet a barázdaaljnál. Ezért a szín mellett a hosszirányú folytonosságot is vizsgáljuk. A képpontok legalább 2,5%-án a vörös értéknek több mint 26 egységgel kell meghaladnia a zöldet. Ellenkező esetben az általános eljárás következik.

Világos a háttér, ha a képpontok több mint 22%-án a zöld érték 175 felett van és a vörös és kék érték abszolút eltérése kisebb 22-nél. Egyébként okkerszínű sávokat feltételezünk, ha a zöld és a kék átlagos különbsége 18 felett van, és a vörös a képpontok több mint 5%-án 26-nál nagyobb értékkel haladja meg a zöldet.

Világos és általános háttéren a vörös és zöld különbségét használjuk. Okkerszínnél a vörös és kék különbségéhez hozzáadjuk a vörös és zöld különbségének 0,45-szörösét. A jel kétszereséhez 64-et adunk, majd 0–255 közé korlátozzuk. Az átlagolás páratlan méretű ablakának szélessége az 1 mm és a választott magméret közül a nagyobb, magassága 3,2 mm, okkernél 4,5 mm. Az átlag küszöbe világos háttéren 106, általános háttéren 100, okkernél 150. A küszöb feletti értékek adják a meleg színű foltokat.

Minden helyen összevetjük a besorolást a 3 mm-rel jobbra és a 3 mm-rel lejjebb lévő képpontéval. A távolságot a legközelebbi egész képpontra kerekítjük, legalább egyre. Csak azokat a helyeket értékeljük, ahol mindkét szomszéd megvan. A meleg színű foltok aránya 2–70% legyen. Keresztirányban a helyek több mint 2,5%-án változzon a besorolás, és a változások gyakorisága haladja meg a hosszirányú gyakoriság 1,3-szeresét. Ha valamelyik feltétel nem teljesül vagy nincs értékelhető hely, az általános eljárás következik. Egyébként a tengelyirányú zárás hossza 3,5 mm, okkernél 2 mm.

A Vegyes tónus emellett különálló sötét barázdákat is keres. A zöld csatornát 0,6 × 6 mm-es ablakban átlagoljuk. Akkor jelölünk ki egy helyet, ha az átlag 80 alatti, mindkét irányban 2 mm-re legalább 30 egységgel világosabb, és a közrefogott 4 mm-es szakaszon nincs meleg színű barázda. Így a vöröses barázdák sötét oldalai elkülöníthetők. A széles vagy gyenge kontrasztú sötét barázdák kimaradhatnak.

Hosszanti sávok esetén az oldalelemzés a zöld csatornát 1,3 × 2,4 mm-es ablakban átlagolja. Az oldalakon az átlag világos kérgen legfeljebb 151, egyébként 115. A 21 mm² alatti szigeteket eltávolítjuk, a simítás 2 mm. A barázdák elsőbbséget kapnak az oldalakkal szemben. A maradék az ormó. Az 5. és 7. fejezet az általános eljárást ismerteti. A világos tónusú barázdáknál 4 mm-es tengelyirányú zárás köti össze a megszakadó sávokat.

### Helyi megvilágítás hosszanti, meleg színű sávok esetén

A világos és az okkerszínű csoporton kívül az 1.0-r7 módszer a zöld csatorna 16 × 6 mm-es ablakban vett átlagából becsüli a helyi megvilágítást. A hosszabb méret a törzsre keresztirányú. Oldalelemzéskor a program ezt a helyi átlagot összeveti a teljes képen számított 1,3 × 2,4 mm-es átlagok 90. percentilisével. A kisebb ablak átlaga akkor jelölhet oldalt, ha a két viszonyítási érték közül a nagyobbik 80%-ánál kisebb, és legfeljebb 115. A széles oldal a teljes helyi ablakot kitöltheti. A percentilis ilyenkor a távolabbi, világos ormótetőket is figyelembe veszi, néhány csillogó pont azonban alig befolyásolja. Egyenetlen megvilágításnál így is előfordulhat téves besorolás. Alig látható oldalaknál kapcsolja ki az oldalelemzést.

Vegyes tónusnál a rövid vagy ferde barázdák felismeréséhez a program a 0,6 × 0,6 mm-es ablakot is vizsgálja. Az átlag legyen 80 intenzitásegységnél és a helyi háttér 50%-ánál is kisebb. A Vörösesbarna tónusnál ez a lépés kimarad. Az oldalak felismerése a hosszanti barázdák jelöltjeit nem módosítja.

### Halvány vagy nagy kiterjedésű világos sávok

Ha a Világos tónus színmaszkja a tengelyirányú zárás után a kép kevesebb mint 1%-át vagy több mint 80%-át fedi, a program összehasonlítja a zöld csatorna átlagát egy 0,45 × 1,8 és egy 6 × 1,8 mm-es ablakban. A kisebb ablak átlaga közel üres maszknál több mint 10, nagy fedésnél több mint 20 egységgel haladja meg a tágabb ablakét. Az új jelöltek csak akkor váltják fel az eredetieket, ha megfelelnek a fenti, 3 mm-es hosszirányú vizsgálatnak. Ezután a szokásos területi és hosszúsági szűrés következik. A világos pikkelyek és a fénylő ormók is alkothatnak sávokat, ezért a képleteket ellenőrizni kell.

A korábbi, hat fényképre alapozott beállításnál néhány ormópont valójában sötét oldalra esett. A két osztály egyezéséből az oldalfelismerés pontossága nem ítélhető meg. Az új vizuális ellenőrzés egy képen különíti el az oldalakat. A többi képen a barázdán kívüli felszínt együtt kezeljük. Ezeket a példákat a fejlesztés során használtuk, így az általános pontosság becslésére nem alkalmasak.

Az eredeti színküszöbök kialakításához a Betula pendula, Ulmus pumila és Broussonetia papyrifera mintáit használtuk. A saját képek és a tömbösített elemzés során is ugyanazok a feltételek érvényesek. A fájlnév nem vesz részt az osztályozásban. Fajok összehasonlítása előtt ellenőrizze a pontosságot más, kézzel körülhatárolt mintákon. Figyeljen a tájolásra, a fehéregyensúlyra és az árnyékokra. Korábbi munkamenet megnyitásakor a mentett maszkok és a módszer verziója megmarad. A kombinált kéreg régi tónusbeállítása Vörösesbarna néven jelenik meg. Új elemzéskor a jelenlegi szabályok érvényesek.

## 5. Szélső árnyékolás és irányított összekötés

A sötét csatorna számításakor W ≥ 16 esetén a világosság körülbelül negyed felbontású képén becsüljük az árnyékolást. A Gauss-simítás szórása vízszintesen 0,4 cm, függőlegesen 0,6 cm, a kicsinyített rácson legalább 0,5 képpont. A középső fél simított hátterének mediánja M, nyers értékeinek 70. percentilise I. Nem pozitív referencia esetén nincs korrekció.

Oldalanként a szélső nyolcad 70. percentilisét függőlegesen simítjuk. Ennek I-vel osztott értéke és a szélső háttér M-mel osztott értéke közül a nagyobbat vesszük. A szélső 15%-on teljes a súly, 30%-ig lineárisan nullára csökken. Az erősítést a kép felbontására interpoláljuk.

$$
a_s=\operatorname{clip}_{0,1}\left(\frac{0.9-q}{0.1}\right)
$$

q a szegély relatív világossága. Az s oldal aₛ súlya 0 és 1 közé esik. A clip erre a tartományra korlátozza az értéket.

$$
g=1+a_s t\left[\operatorname{clip}_{1,2.6}\left(\frac{0.9M}{\max(1,b_0)}\right)-1\right]
$$

g az erősítés, aₛ az oldal súlya, t a közép felé csökkenő tényező, M a referencia világossága, b₀ a helyi háttér. A hányados korlátja 1 és 2,6.

Ahol g > 1, a sötét jelölt kiesik, ha a szűrt L és g szorzata meghaladja a 0,55M és a két legsötétebb L középpont átlagának nagyobbikát. A cél a szélső árnyékok csökkentése. Valódi széles, sötét barázda is elveszhet a szélen. Ellenőrizze az eredeti képet.

A vörösesbarna és világos kezdőpontok hézagait vízszintes, függőleges és két átlós vonalelemmel zárjuk. A zárás tágítás, majd erózió. A négy egymástól független zárás eredményét egyesítjük a kezdőpontokkal. A tengelyirányú méret 0,15p, az átlós rácsméret 0,15p/√2, egészre kerekítve és szükség esetén a következő páratlan számra növelve, legalább három. A széleken a legközelebbi képpont ismétlődik.

Legyen h = max(5, 0,30p) képpont. Az összekötött, nyolcszomszédos komponenshez legalább max(10, floor(h/2)) pont kell. Megfelel, ha a tengelyirányú befoglaló téglalap hosszabb oldala eléri a √2h értéket. Ellenkező esetben az átlónak el kell érnie h-t, és a legkisebb területű forgatott téglalap hosszabb oldala egy képponttal növelve legalább h legyen. Ez a felhasználói területszűrés előtt eltávolítja az apró színfoltokat.

## 6. Térbeli szűrés és felbontás

A dilatáció az alakzatot a strukturáló elem által lefedett szomszédságra terjeszti ki. Az erózió azokat a helyeket tartja meg, amelyek teljes szomszédsága az alakzatba esik. A zárás keskeny hézagokat hidal át. A nyitás (erózió, majd dilatáció) keskeny nyúlványokat távolít el. A sötét maszk zárását nyitás követi. Az elliptikus elem átmérője a Kernel_cm × p szorzat kerekített értéke, amelyet legalább 3 pixelre és páratlan számra növelünk.

Nyolcszomszédságot használunk, az átlós érintkezést is figyelembe vesszük. A Min_Area_cm2 alapján a kis foltokat eltávolítjuk, az apró lyukakat kitöltjük. A bináris maszk simításához körülbelül 0,15 cm-es, legalább 3 képpontos, páratlan Gauss-magot használunk. A 127 feletti értékeket tartjuk meg. A Min_Line_Length_cm mindkét osztályra vonatkozik.

$$
a_0=A_{\min}p^2,\quad m=\max(6,\operatorname{round}(L_{\min}p))
$$

Aₘᵢₙ és Lₘᵢₙ a választott legkisebb terület és hossz cm²-ben és cm-ben. p képpont/cm mellett a₀ képpontszám, m képpontban mért hossz.

A bemutató alapértékeivel (0,05 cm, 0,15 cm² és 0,05 cm) p = 100 esetén ezek rendre 5, 1500 és 6 pixelt jelentenek. A fizikai küszöb kisebb is lehet a pixelben előírt alsó korlátnál. Hasonló eredeti felbontású képeket hasonlítsunk össze. A kis kép felnagyítása nem tár fel finom barázdákat. A nagyobb kernel összekötheti a közeli barázdákat, de el is tüntetheti a keskenyeket, ezért a darabszám változása nem feltétlenül monoton.

## 7. Az ormók és az oldalak elkülönítése

Alapbeállításban minden barázdán kívüli pixel ormó. A nulla oldalterület ekkor azt jelzi, hogy az oldalak elkülönítése elmaradt. Bekapcsolt oldalelemzéskor a többi pixelt világosság, helyi kontraszt és távolság alapján választjuk szét. Egy x jellemzőre N(x), állandó értéknél nulla. Ha van árnyékkorrekciós térkép, az L világosság és a simított G szürkeárnyalat szorzója 1 + 1,2(g − 1), a felső korlát 255.

$$
N(x)=\frac{x-\min x}{\max x-\min x}
$$

x egy csatorna értéke. Az N függvény a csatornát a [0,1] tartományba képezi, állandó csatornára nullát ad.

A CLAHE helyi hisztogramkiegyenlítés 8 × 8 mezős rácson, 2-es kontrasztkorláttal működik. G a fenti kétoldali szűrést használja. D a barázdáktól mért közelítő euklideszi távolság (OpenCV L2, 5 pixeles maszk). B az L területi átlagolással negyedméretre kicsinyített, majd lineáris interpolációval felnagyított változata. A helyi σ ablaka a 0,12p egészrésze alapján képzett, legalább 5 pixeles páratlan ablak.

$$
\sigma=\sqrt{\max(0,\overline{L^2}-\bar L^2)}
$$

L a képpont világossága. A felülvonás helyi átlagot jelöl. σ a helyi szórás. A nullás alsó korlát a kerekítési hibák ellen véd.

$$
S=\frac{N(L)+N(L_c)+N(G)+1.5N(D)+N(B)+1-N(\sigma)}{7.5}
$$

S az ormó pontszáma, N a csatornánkénti skálázás. L a világosság, Lc a CLAHE-val javított érték, G a simított szürkeszint, D a barázda távolsága, B a háttér, σ a helyi szórás.

A világos, sima és barázdáktól távoli pixelek többnyire nagy értéket kapnak. A program 7,5-tel oszt, bár a súlyok összege 6,5. Ez a klaszterezéshez használt skálázás. Az értékből nem olvasható ki osztálytagsági valószínűség. Két k-közép centrumot illesztünk a korábbi iterációs beállításokkal. A középpontjukat elérő vagy meghaladó érték ormót jelöl. Ha az ormók átlagos L értéke kisebb az oldalakénál, a címkéket felcseréljük.

Az ormómaszk tisztítási küszöbe 2a₀. A zárás és nyitás 0,30p alapján méretezett páratlan elliptikus elemmel történik. Az ormóknál legalább max(⌊3a₀⌋, 50), az oldalaknál max(⌊2a₀⌋, 30) pixel maradási feltétel. A kimaradó pixelek a legközelebbi osztályba kerülnek, egyezéskor az ormóhoz. A barázdák 3 × 3-as elliptikus peremén a szomszédos ormópixelek oldallá válnak. A vékony oldalsáv így a határszabály következménye is lehet.

## 8. Határkijelölés és területmegőrzés

Az elszigetelt oldalfoltok határérintkezéseit megvizsgáljuk. Ha az egyik szomszédos osztály legalább négy, a másik négynél kevesebb érintkezési pixellel van jelen, a folt beolvadhat az elsőbe. Az árnyékos széleken külön feltétel korlátozza a barázdához sorolást. A megváltozott barázdák fenékvonalát újra kellhet számítani.

Az 1.0-r7 módszer a vonalak mérése előtt befejezi a területi tisztítást és az oldalak kijelölését. A végleges maszk összefüggő részeit újra azonosítja, a szétvált foltokat és a keskeny ágakat is vizsgálja. A területi vagy hosszúsági feltételt nem teljesítő foltot visszasorolja az ormókhoz. A darabszám, a mélység helye, a réteg és a CSV ugyanarra az újramért hálózatra vonatkozik.

Korábbi munkamenetekben a vonalvezetést újabb határsimítás követhette. Betöltéskor a mért vonalak és mélységkapcsolatok megmaradnak. A változatokat egy másolaton végzett új elemzéssel hasonlítsa össze.

## 9. A barázdaaljak és ormótetők meghatározása

A barázdaalj és az ormótető a megfelelő folt belsejében futó töröttvonal. A vonal a képen látható helyzetet becsüli. A színes fényképből önmagában nem határozható meg a tényleges legmélyebb vagy legmagasabb pont. Mindkét osztályra ugyanazt az eljárást alkalmazzuk. A max(12, m) pixelnél kisebb jelölteket elvetjük. A pixellista közepe tájáról indulva megkeressük a folton belül legtávolabbi elérhető pixelt, majd onnan megismételjük a keresést. A két bejárás a folton belüli legrövidebb utak közül a leghosszabbat, a geodetikus átmérőt közelíti. Az m-nél rövidebb kiterjedés nem megfelelő.

A Dijkstra-algoritmus a maszkon belüli összköltséget minimalizálja. Egy lépés költsége a végponti költségek átlagának és a lépéshossznak a szorzata. A lépés oldalirányban egy, átlósan gyök kettő képpont. A kis alapköltség széles ormón is a középvonal felé terel. Az elágazások és nyitott végek eltolhatják a vonalat.

$$
u(r)=(r+0.5)^{-2},\qquad c(r)=0.00005+\frac{u(r)}{\max u}
$$

r a háttértől mért távolság képpontban, u a négyzetes távolsággal fordítottan változó büntetés, c a haladási költség. A határhoz közelítve nő a költség.

A kép szélétől 4 pixelen belül az érintkezési szakasz lehet kilépés vagy a kerettel párhuzamos lefutás. A befelé mért mélység mediánjának legalább 2,5-szeresét elérő kiterjedés keretkövetésre utal. Az elkülönülő kilépések megfelelő távolság esetén végpontokat rögzíthetnek. A kilépési beállítások között 0,30 cm-es minimum és legfeljebb 12 keretág szerepel. A keretnél az út megfigyelése megszakad, a barázda a mintán kívül folytatódhat.

A mintegy 40 000 képpontos keresőrácson legfeljebb nyolc további ágat keresünk. Az ághosszból levonjuk a csatlakozás sugarát. A maradék érje el a nyolc képpontot, a legkisebb hossz felét és az ágszélesség 1,65-szörösét. A szélesség itt a háttértől mért távolság mediánjának kétszerese. Az egyszerűsítéskor a foltból kilépő rövidítést elvetjük.

A koordinátákat három menetben, legfeljebb hét ponton simítjuk, a végpontokat megőrizve, a maszkot ellenőrizve. A Douglas–Peucker egyszerűsítés tűrése az úthossz 1,5%-a, legalább 1 és legfeljebb 3 pixel. A max(3, m/5) pixelnél hosszabb szakaszok maradnak meg. Az egyszerűsítés kissé módosítja az ívhosszt és az elágazások mért helyét.

## 10. Terület, darabszám, hossz és foltvizsgálat

Kerekítés előtt a területek összege A, a százalékoké 100. Rögzített maszkon p megduplázása felezi a hosszakat és negyedeli a területeket. Új szegmentáláskor a megváltozott p magát a maszkot is módosíthatja.

$$
A_j=\frac{n_j}{p^2},\qquad C_j=100\frac{n_j}{WH}
$$

j a barázda, ormó vagy oldal osztálya. nⱼ a képpontjainak száma, p képpont/cm, W és H a kép méretei képpontban. Aⱼ a terület cm²-ben, Cⱼ a százalékos borítás.

Az F barázdaszám a különböző mért barázdaazonosítók száma. A határok módosítása után egy összefüggő folt több mért utat is tartalmazhat. A zárt ormó nyolcszomszédság szerint összefüggő ormófolt, amely egyetlen pixellel sem érinti a keretet. Mindkét N darabszámra a négyzetméterenkénti sűrűség 10 000 N/A. Például 100 cm²-en három zárt ormó 300 darab/m² értéket ad. Az átszámítás nem pótolja a kereten kívüli szomszédokat.

$$
D=\frac{10\,000N}{A}
$$

N a mért barázdák vagy a zárt ormófoltok száma, A a mikrokvadrát területe cm²-ben. D az egy m²-re vetített darabszám.

Külön mérjük a barázdaaljak és az ormótetők hosszát. Az egyik ág végét nem kötjük össze a másik elejével. Ha F > 0, az átlagos barázdahossz L/F. Egy elágazó barázda teljes hossza kis végponttávolság mellett is nagy lehet.

$$
L=\frac{1}{p}\sum_i\sqrt{(\Delta x_i)^2+(\Delta y_i)^2}
$$

Δxᵢ és Δyᵢ az i lépés két képpontkoordinátájának változása. A távolságok összegét a p képpont/cm értékkel osztva kapjuk az L hosszt cm-ben.

A foltvizsgáló a mutató alatti nyolcszomszédos komponenst emeli ki. Összeolvadt barázdánál a legközelebbi megfelelő barázdaalj alapján keresi a mérési rekordot, szükség esetén a súlypontot használja. Ormónál a vonalak folton belüli részeit és a belső csúcspontokon mért kétszeres háttértávolság átlagát veszi, p-vel osztva. Oldalnál a pixelközéppontokat befoglaló legkisebb területű téglalap hosszabb és rövidebb oldalát méri. Egyetlen pixel vagy egyenes folt esetén a szélesség nulla is lehet. A helyi szélesség jelentése tehát osztályonként eltér.

## 11. Szélességeloszlás és barázdaszegély-sűrűség

Minden l cm pozitív hosszúságú barázdavonalat ⌈l/0,025⌉ egyenlő szakaszra osztunk. A felezőpontokban bilineárisan mintavételezzük a végleges barázdamaszk D távolságtranszformáltját. A szélesség a helyi beírt kör átmérőjét közelíti. A súly a képviselt ℓᵢ hossz cm-ben. Csak véges pozitív szélességek számítanak. A középtől eltérő út alulbecslést, egy kereszteződés túlbecslést okozhat.

$$
n=\left\lceil\frac{l}{0.025}\right\rceil,\quad \ell_i=\frac{l}{n},\quad w_i=\frac{2D_i}{p}
$$

l a vonal hossza cm-ben, n az intervallumok száma, ℓᵢ az i minta által képviselt hossz, Dᵢ a határ távolsága képpontban, p képpont/cm. wᵢ a helyi szélesség becslése cm-ben.

Az érvényes szélességeket a hozzájuk tartozó hosszsúlyokkal együtt rendezzük. A halmozott középhelyek között interpolálunk, azokon túl a szélső értékeket használjuk. A hosszabb barázdák súlya nagyobb.

$$
T=\sum_i\ell_i,\quad \mu=\frac{\sum_i\ell_i w_i}{T},\quad \sigma=\sqrt{\frac{\sum_i\ell_i(w_i-\mu)^2}{T}}
$$

ℓᵢ az i minta wᵢ szélességét a képviselt hosszal súlyozza. T az érvényes hossz, μ a súlyozott átlag, σ a sokasági szórás. Mindegyik cm-ben értendő.

$$
q_i=\frac{\sum_{j\le i}\ell_j-\ell_i/2}{T}
$$

A mintákat szélesség szerint rendezzük. qᵢ az i minta középhelye a halmozott hosszban, ℓⱼ az egyes hosszúságok, T az összegük. A P90 értékéhez 0,9-nél interpolálunk.

A kerülethez U a barázda és a többi pixel közötti vízszintes és függőleges váltások száma a képen belül. Minden 2 × 2-es blokkban egyet adunk C-hez, ha csak az egyik sorban van váltás, sakktáblamintánál kettőt, egyébként nullát. A P/A élsűrűség a vetületi területre jutó határhossz. A külső keret nem számít. Egy kanyargós, keskeny barázda kis borítás mellett is nagy élsűrűséget adhat.

$$
P=\frac{U-(1-1/\sqrt{2})C}{p},\qquad D_e=\frac{P}{A}
$$

U a rácsátmenetek száma, C a sarokesemények száma, p képpont/cm, A a terület cm²-ben. P a belső határ hossza cm-ben, Dₑ a szegélysűrűség cm⁻¹-ben.

## 12. A barázdák irányeloszlása és a hálózat osztályozása

Minden s mintavételi felezőpontnál az azonos vonalon lévő s − 0,05 és s + 0,05 cm helyek között húrt képezünk, a vonal végén levágva. Az elhanyagolható hosszú húrok kimaradnak. Legyen θᵢ a kép vízszintesétől mérve. A bejárás megfordítása a tengelyt nem változtatja meg. A Vertical_Orientation_Ratio_pct a függőlegestől legfeljebb 45°-ra eső érvényes hossz százaléka, 180°-onként ismétlődő irányokkal.

$$
\theta_i=\operatorname{atan2}(\Delta y_i,\Delta x_i),\quad V_{\%}=100\frac{\sum_{i\in J}\ell_i}{\sum_i\ell_i}
$$

θᵢ a Δxᵢ és Δyᵢ elmozdulású húr szöge. J a függőlegestől legfeljebb 45°-ra eső irányok halmaza. ℓᵢ a képviselt hossz, V% a függőleges részarány.

Az ismétlődő irányokat a második és negyedik szögharmonikus segítségével hasonlítjuk össze.

$$
C_k=\frac{\sum_i\ell_i\cos(k\theta_i)}{\sum_i\ell_i},\quad S_k=\frac{\sum_i\ell_i\sin(k\theta_i)}{\sum_i\ell_i}
$$

θᵢ a helyi irány radiánban, ℓᵢ a hossz szerinti súly, k értéke 2 vagy 4. Cₖ és Sₖ a súlyozott koszinuszos és szinuszos összetevő.

$$
R_k=\sqrt{C_k^2+S_k^2},\qquad \phi_k=\frac{\operatorname{atan2}(S_k,C_k)}{k}
$$

Cₖ és Sₖ a fenti összetevők. Rₖ a koncentráció 0 és 1 között, φₖ a tengely szöge radiánban. A k = 2 az ellentétes, a k = 4 a merőleges irányokat is egyesíti.

A Fissure_Orientation_Vector_deg szórást közöl. Kis érték párhuzamosságra utal. Legfeljebb 10⁻¹² koncentrációnál nincs érték, egytől 10⁻¹⁴-nél kisebb eltérésnél nulla az eredmény. Gyenge rendezettségnél a szórás meghaladhatja a 90°-ot.

$$
\sigma_\theta=\frac{180}{2\pi}\sqrt{-2\ln R_2}
$$

R₂ a kétszeres szögek koncentrációja, ln a természetes logaritmus, π a körállandó. σθ a szögszórás fokban. Nulla közeli koncentrációnál az irány bizonytalan.

Hosszanti (Longitudinal) a mintázat, ha R₂ ≥ 0,55 és abs(φ₂) ≥ 60°. Mozaikos (Tessellated), ha R₂ < 0,55, R₄ ≥ 0,45 és abs(φ₄) ≤ 22,5°. A többi érvényes eset szabálytalan (Irregular). Érvényes irány hiányában a mezők üresek. Egyforma vízszintes és függőleges hossz mellett R₂ ≈ 0, R₄ = 1, a függőleges arány 50%, a mintázat mozaikos. A párhuzamos vízszintes barázdák a szögfeltétel miatt szabálytalannak számítanak. A geometriai szabályok a kép tengelyeihez igazodnak, fajonkénti tanítás nélkül.

## 13. V- és X-index és elágazási intenzitás

Minden foltot és osztályt külön vizsgálunk. A szakaszvégpont legközelebbi vetületét keressük egy másik vonalon, a = max(5, 0,08p) pixelen belül. A vetület egyenes vonalú távolsága a fogadó vonal mindkét végétől legyen nagyobb a-nál. Ez különíti el a vonal belsejéhez csatlakozó ágat az egyszerű végponti folytatástól.

A max(a, 0,10p) pixelen belüli kapcsolatokat láncszerűen csoportosítjuk. A csoportot a súlypont képviseli. Minden különböző, sorrendtől független vonalpár egy egység. Legfeljebb 0,50p pixelre eső, akár egybeeső egységeket párosítunk. A jelölteket távolság, majd azonosító szerint rendezzük. Sorban elfogadjuk azokat a párokat, amelyek mindkét tagja szabad. Egy elfogadott pár egy X-et, a fennmaradó egységek alapbeállításban egy-egy V-t adnak.

Legyen Lⱼ az osztály barázdaaljainak vagy ormótetőinek teljes hossza. Ha Lⱼ > 0, az elágazási intenzitás (V + 2X)/Lⱼ egység/cm. Ha V a párosított egységeket is tartalmazza, akkor V/Lⱼ az eredmény. Az összesített indexek az ormók és barázdák darabszámainak összegei. A négyzetméterenkénti érték darabszám × 10 000/A. Hat centiméteren három egységből egy párral V = 1, X = 1, az intenzitás 0,5 egység/cm. X párosított csatlakozást jelöl, tényleges kereszteződés nélkül is létrejöhet.

$$
I_j=\frac{V_j+2X_j}{L_j}
$$

A j osztályban Vⱼ a páratlan csatlakozások, Xⱼ a párok száma, Lⱼ az összes vonalhossz cm-ben. Iⱼ az egy cm-re jutó elágazási intenzitás. Ha V a párokat is tartalmazza, a számláló csak V.

## 14. Terepi mélység, átfedés és barázdatérfogat

A mélységet külön meg kell mérni. A megfelelő helyet a barázdaaljtól 35 képernyőpixelen belül jelöljük ki. Nagyítással pontosíthatunk. A legközelebbi szakaszra merőlegesen vetítünk, szükség esetén a végpontra korlátozva a vetületet. A beírt milliméterértéket tízzel osztva kapjuk a d mélységet cm-ben. Az s vetületi ívhossz körül [s − 1, s + 1] cm tartományt rendelünk hozzá, az ág végén levágva. A mérés hatóköre nem lép át másik ágra.

Hibás mélység, hiányzó szakasz, nulla szélesség vagy eltérő végpont kizárhat egy mérést. Az intervallum tűrése egy képpont. A kizárásokat az Excluded_Depths_Count rögzíti. Az ismétlések azonos súlyúak. Szórást legalább két érvényes mélység esetén közlünk.

$$
\bar d=\frac{1}{n}\sum_i d_i,\qquad \sigma_d=\sqrt{\frac{\sum_i(d_i-\bar d)^2}{n}}
$$

n az érvényes mérések száma, dᵢ az egyes mélységek cm-ben. A felülvonás az átlagot jelzi, σᴅ a sokasági szórás cm-ben.

A Depth_Width_Ratio az egyes dᵢ/wᵢ hányadosok mediánja, a vetületnél mért szélességgel. Nagyon kis szélességeknél szélsőséges arányok keletkezhetnek. Ellenőrizzük a mérési pontot és a léptéket.

$$
R_{dw}=\operatorname{median}_i\left(\frac{d_i}{w_i}\right)
$$

dᵢ a mért mélység, wᵢ az i vetítési pont helyi szélessége azonos egységben. R a dimenzió nélküli mélység–szélesség arány.

Az integráláshoz barázdaazonosító és szakasz szerint csoportosítunk. A rendezett intervallumhatároknál felosztjuk a vonalat, ahol az aktív mérések halmaza változik. Minden lefedett ℓ hosszú részen külön átlagoljuk az aktív mélységeket, szélességeket és a két oldal szélességét. Az M mért hossz a lefedett részek összege, az átfedést egyszer számítva. Ha L > 0, a lefedettség 100M/L. Az 1–3 és 2–4 cm közötti tartományok például 3 cm-t fednek le. Csak a középső centiméteren szerepel mindkét mérés.

$$
M=\sum_i\ell_i,\quad C_d=100\frac{M}{L}
$$

ℓᵢ az átfedésmentes mért szakaszok hossza cm-ben, M az összegük, L az összes barázdaalj hossza. Cᴅ a mélységmérés százalékos lefedettsége.

Háromszög alakú keresztmetszetet feltételezünk, az egyes lefedett szakaszok átlagos szélességét és mélységét használjuk. A nem mért részek térfogatát nem becsüljük. Terepi mélységadat nélkül nincs térfogatérték. Összehasonlítás előtt ellenőrizze a lefedettséget.

$$
V=\frac12\sum_i\ell_iw_id_i,\qquad D_V=\frac{V}{A}
$$

Az i szakasz hossza ℓᵢ, átlagos szélessége wᵢ, átlagos mélysége dᵢ cm-ben. V a becsült térfogat cm³-ben, Dᵥ az A vetületi területegységre jutó térfogat.

## 15. Oldalfelszín és érdesség

Legyen S a teljes vetületi oldalterület. Minden vetületből mindkét normális mentén félpixeles lépésekkel haladunk. A barázdából kilépve összefüggő oldalsávon át ormóig jutunk. A síkbeli b szélességet cm-ben fejezzük ki. Ha ilyen sáv nem mérhető, S/(2L) a helyettesítő érték, a kétoldali modell átlagos szélessége. A Side_Width_Fallback_Count a helyettesített irányok száma. Egy mélységhez akár két helyettesítés is tartozhat.

$$
b=\frac{S}{2L}
$$

b az egy oldalra becsült helyettesítő szélesség cm-ben, S az oldalak vetületi területe cm²-ben, L az összes barázda hossza cm-ben. A két oldal egyenlő részt kap.

A mért szakaszokon egyenes oldalakat és helyileg állandó mélységet feltételezünk. Mindkét arányhoz érvényes mélység és pozitív oldalvetület szükséges. A Ratio_3D_vs_2D az oldalakra, a Rugosity_Index az egész mikrokvadrátra vonatkozik.

$$
E=\sum_i\ell_i\sum_{j=1}^2\left(\sqrt{b_{ij}^2+d_i^2}-b_{ij}\right)
$$

ℓᵢ az i mért szakasz hossza, dᵢ az átlagmélysége, bᵢⱼ a j oldal vetületi szélessége cm-ben. E a becsült többletfelszín cm²-ben.

$$
S_{3D}=S+E,\quad R_s=\frac{S+E}{S},\quad RI = 1+\frac{E}{A}
$$

S az oldalak vetülete, E a többlet, A a mikrokvadrát teljes vetülete. S₃ᴅ a becsült oldalfelszín, Rₛ csak az oldalak arányszáma. RI az egész mikrokvadrát érdességi indexe.

Példa. Legyen A = 100 cm², S = 20 cm² és L = 20 cm. Egy 4 mm-es mérés 2 cm hosszt képvisel, w = 0,2 cm, b₁ = b₂ = 0,3 cm. Ekkor d = 0,4 cm, d/w = 2, a lefedettség 10%, V = 0,08 cm³, V/A = 0,0008 cm³/cm². Mindkét lejtő 0,5 cm hosszú. E = 2 × (0,2 + 0,2) = 0,8 cm². A becsült oldalfelszín 20,8 cm², az oldalak aránya 1,04 és RI = 1,008.

A méretlen felszín a becslésben sík marad. Az ívelt lejtők, aláhajlások, finom érdesség, vízvisszatartás és a belső üregek tényleges geometriája nem állapítható meg. Az RI és a térfogat mellett közöljük a lefedettséget és a helyettesítések számát. A geometriai feltevések ellenőrzéséhez térbeli szkennelés vagy független profilmérés szükséges.

## 16. A barázdaelemzés eredményei és minőségi jelzései

Korábbi Bark fájlokban előfordulhat az 1.0-r8-channels kísérleti módszerazonosító. Az alábbi küszöbértékek csak ezekre a korábbi eredményekre vonatkoznak. Az új elemzések az 1.0-r7 változatot használják. Az egy vonalba eső szakaszok között legfeljebb 1,25 mm-es, maximum 24 képpontos rést hidal át. Minden közbenső képpont zöld értéke legalább 10 egységgel és 12%-kal kisebb legyen a sötétebb szélénél. Ha a Világos előzetes maszkja a kép több mint felét fedi, a vörös és kék csatorna tartós különbsége jelöli ki a sárgásbarna sávokat. A Vegyes maszk 30% feletti borításánál csak a helyi zöld átlagnál legalább 15%-kal sötétebb részek maradnak. Az oldalak elemzésénél a simított zöld érték 90. percentilise a viszonyítási alap. Ennek 88%-a alatt oldal, legalább 96%-ánál ormó a besorolás. A barázdapontok megmaradnak. Ezek kísérleti küszöbértékek.

Az Analysis_Status mezőben az ok mérhető hálózatot jelez. A zero_detected értékelhető eredmény megmaradt barázda nélkül. A teljes ablak ormó, a barázdaszám és a barázdahossz nulla, a barázdát igénylő mennyiségek, például az átlagos szélesség vagy az irány üresek. Biológiai hiány megállapítása előtt ellenőrizzük a tónusválasztást, az élességet és a szűrés hatását.

A low_contrast jelzés oka három pixelnél kisebb képméret valamelyik irányban, vagy mindhárom RGB-csatornán hat intenzitásfokozatnál kisebb terjedelem. A mask_saturated teljesen barázdaként azonosított képet jelez. Az incomplete hiányos vagy ellentmondásos geometriát, a not_run befejezett mérés hiányát jelöli. Érvénytelen állapotnál őrizzük meg az azonosítókat és a beállításokat, hagyjuk ki a mérési mezőket, és ismétlés előtt keressük meg az okot. A hiányzó értékeket a statisztikai feldolgozásban is őrizzük meg.

Az Analyzer_Version a program kiadását jelöli (1.0). A Segmentation_Version a maszkok eredeti verzióját őrzi meg, amely betöltött munkamenetnél eltérhet. A Min_Line_Length_cm a barázdaaljakra és az ormótetőkre egyaránt vonatkozik. A barázdaelemzés 67 oszlopos CSV-fájljának elején a metaadatok, a forrásnév, a lépték, a terület, az állapot, az elemzési és szegmentálási verzió, a tónus, az oldalelemzés és a három fizikai küszöb szerepel. Ha a Sample_ID hiányzik, az alapfájlnév kerül a helyére. Az ID a kiterjesztés nélküli név. Az Image_Name a kiterjesztést is megőrzi. Mappák között is egyedi azonosítókat használjunk. A többi mezőt a 10–15. fejezet határozza meg. A mértékegységet az utótag jelzi. Az export legfeljebb 12 értékes jegyet őriz meg. A kijelzés kerekítése nem határozza meg a mérés pontosságát.

## 17. Mintázatelemzés és számlálókeret

A 4/b. Mintázatelemzés a kéreg felszínén elkülöníthető képleteket vizsgálja. A léptéket a rektifikált, kalibrált munkakép adja. Az alapértelmezett Mikrokvadrát önállóan is elemezhető. A Csak az ormók beállításhoz ugyanennek a munkaképnek a 4/a. lépésben elkészített osztályozása szükséges. A keresés ekkor csak az ormónak minősített képpontokra terjed ki. A barázdamélység mérése nem befolyásolja az eredményt. Ha csak a középpontot jelöljük meg, egy helyet rögzítünk. Körberajzoláskor a képlet vetületét határoljuk le, és a helyét a terület súlypontja adja. Ugyanahhoz a képlethez külön rögzíthető a típus (paraszemölcs, dudor, egyéb vagy ismeretlen), az alak és az ellenőrzés eredménye. Az értelmezéskor is különítsük el őket.

A felső és a bal oldali határ a kerethez tartozik, az alsó és a jobb oldali határ kimarad. A margót a sűrűségi eredmények megismerése előtt válasszuk meg. A kereten kívül is fotózzunk le annyi kérget, hogy a szélső képletek körvonala követhető legyen.

$$
q=\frac p{10},\qquad F=\left(\frac Wq-2m\right)\left(\frac Hq-2m\right)
$$

p és q az egy cm-re és mm-re jutó képpontok száma. W és H a képméretek képpontban, m az oldalankénti margó mm-ben. F a keret területe mm²-ben.

Legyen N a keretbe eső középpontok száma. A terület cm²-ben F/100, a 100 cm²-re jutó darabszám 10 000N/F. Például egy 100 × 80 mm-es fotón 5 mm margó mellett a keret 90 × 70 mm-es, területe 63 cm². Ha 21 középpont esik bele, 100 cm²-re 33,3 képlet jut. Az egyes típusok sűrűségét ugyanígy számítjuk. A margó megváltoztatása az értékelt képletek körét és a viszonyítási területet egyaránt érinti.

$$
D_{100}=\frac{10\,000 N}{F},\qquad D_{\mathrm{m}^2}=100D_{100}
$$

N az F mm²-es területen belüli középpontok száma. D₁₀₀ a 100 cm²-re, Dₘ² az egy m²-re vetített darabszám.

A csak ponttal jelölt képlet a darabszám és a távolságok mérésében részt vehet, de a területe ismeretlen. A kereten kívüli középpontú képlet keretbe nyúló része is hozzájárulhat a borításhoz. A körberajzolt területeket a keret határán levágjuk. A borítás százalékban az így kapott területek uniójának és F-nek a hányadosa szorozva százzal. Az átfedések egyszer számítanak. A teljes mikrokvadrát esetén a sokszögek uniójának területét vízszintes sávonként számítjuk. A sávhatárokat a csúcsok magassága, az élek metszéspontjai és a kerettel való metszéspontok adják. Egy sávon belül a fedett szélesség lineárisan változik, így a sáv közepén mért értéket a sáv magasságával szorozzuk, majd összegezünk. Ha a számításhoz 12 milliónál többször kellene aktív élt vizsgálni, a borítás üresen marad.

$$
C=100\frac{\left|\Omega\cap\bigcup_i P_i\right|}{|\Omega|}
$$

Ω a mintaterület, Pᵢ az egyes körvonalak belseje, a függőleges vonalak területet jelölnek. Az unió az átfedést egyszer számítja. C a százalékos borítás.

Üres mintában a borítás nulla. Ha minden képletnek csak a középpontját jelöltük meg, a borítás nem ismert. Vegyes felmérésnél a százalék csak a körberajzolt képletek vetületére vonatkozik. A számlálókereten átnyúló körvonal még lehet teljes. Ha azonban eléri a fénykép tényleges szélét, a képlet csonka lehet. A beszámított képletek közül ezeket szélsőként tartjuk nyilván, az alakok összesítésében az Egyéb kategóriába kerülnek. A méret és az irány összesítéséhez csak a kép szélétől elkülönülő, beszámított körvonalakat használjuk.

Korlátozott mintavételnél a számlálókeret és a 4/a lépésben kijelölt osztály metszetét használjuk. A képpont közepének a keretbe kell esnie. A középpont koordinátáit lefelé kerekítjük az osztály meghatározásához. 100 képpont/cm mellett 400 000 képpont 40 cm²-t képvisel. Tizenkét középpont sűrűsége így 30/100 cm². A borítás, a csonka körvonalak és a téglalapot igénylő mutatók szabályai az ormókra és a barázdákra egyaránt érvényesek.

$$
A_s=\frac{n_s}{p^2},\qquad D_{100}=\frac{100N}{A_s}
$$

nₛ a margón belüli kiválasztott ormó- vagy barázdaképpontok száma. p képpont/cm, Aₛ a terület cm²-ben, N a beszámított középpontok száma, D₁₀₀ a 100 cm²-re vetített sűrűség.

Az ormófelszíni borítás számításakor az ormóra eső középpontú képletek vetületének unióját a kép rácsán értékeljük. A margón kívülről benyúló részek is számítanak. A kereten belüli, fedett ormóképpontok középpontjainak számát R-rel osztjuk és százzal szorozzuk. A lyukak, a barázdák és az oldalfalnak minősített képpontok sem a számlálóban, sem a nevezőben nem szerepelnek. A csak ponttal jelölt képletekhez nem rendelünk vetületet. Csonkának tekintjük a körvonalat, ha eléri a kép szélét, kizárt képpontot fed le, vagy olyan ormóképpontot fed le, amelynek közös éle van egy kizárt képponttal. Ha a középpont megfelel a feltételeknek, a képlet beleszámít a darabszámba, de a csonka körvonal nem vesz részt az alak, a méret és az irány értékelésében. Különösen összetett körvonalaknál 40 millió csúcs- és képpontvizsgálat után a program a borítást üresen hagyja és a körvonalakat csonkának tekinti.

Az ormókra kapott eredmények a 4/a. lépésben végzett osztályozástól függenek. Kikapcsolt oldalfalelemzésnél a barázdák közti teljes felszín ormónak számít. Ökológiai összehasonlítás előtt ellenőrizzük a maszkot. A barázdának minősített sötét paraszemölcsök kimaradnak, keskeny ormókon pedig kevés teljes körvonal maradhat. Használjunk összehasonlítható szegmentálási beállításokat és margót. A 4/a. lépés újrafuttatása érvényteleníti a korábbi ormófelmérést. A mentett munkamenet megőrzi a választott területet és az eredeti maszkot.

## 18. Képletek keresése, példák és ellenőrzés

Mindkét tónus keresésekor a sötét csoportok mellett a világos foltokat is keressük. A szín szerinti csoportosítás mindkét világossági keresést megtartja. A keresztirányú jelölteknél a rövid tengely mentén mindkét oldal kontrasztját ellenőrizzük. Erős kontrasztnál a középpont és a két oldal közül a hozzá közelebbi világosságú oldal különbségének 52%-ánál határoljuk le az összefüggő magot. A töredezett vagy erősen eltolt magot elvetjük. A rombuszkeresés a helyi és tágabb ablak átlagát és a tömörséget vizsgálja. A valódi körvonalat az általános alakosztályozó értékeli. Dudoroknál a két tónus együttes keresése a térben elkülönülő fényes és árnyékos részeket is vizsgálja. A kiemelkedés anatómiai típusa ebből nem állapítható meg.

A Szalag és a Kéregpikkely felismerése a helyi kontraszton alapul. Az ablakméret a rövidebb képoldaltól függ. A szalag nyúltsága legalább három, hossza a képmagasság legalább 14%-a, iránya a törzs tengelyéhez közeli. A pikkelyek között megmaradhat a környezettel ellentétes kontrasztú keskeny határ. A négyszomszédsággal összefüggő foltok határát legfeljebb 128 csúcsú sokszögre egyszerűsítjük. A típusválasztás nem fizikai hosszkorlát alapján történik.

Az iránnyal rendelkező szalagok látható szélessége a vetületi terület és a hosszú tengely menti kiterjedés hányadosa. A számtani átlagba a részleges szalagokat is bevonjuk. Az irány a kétszerezett szögekhez tartozó egységvektorok átlagának félszöge, a korrigált keresztirányhoz viszonyítva, 180° szerint. Közel nulla eredő esetén az irány határozatlan. A borítás a látható körvonalak egyesített területéből adódik.

Az automatikus keresés a munkakép felbontásán fut. Alapbeállításként minden képlettípust keresünk, a környezetüknél világosabb és sötétebb részleteket is. A hossztartomány 0,8–80 mm, az s érzékenység 50 az 1–100 skálán. A törzs dőlése és a margó kezdetben nulla. A hossz a körvonal két főtengelyre vett vetülete közül a hosszabb. A hosszkorlátokat q-val szorozva képpontokra váltjuk. Az alsó határ legalább két képpont, a felső legfeljebb a képátló.

Két további képlettípus kombinált elemzéskor is kereshető. Csak a kiválasztott osztály képpontjait vizsgáljuk. A keresztirányú paraszemölcsöknél alaphelyzetben mindkét előjelet külön vizsgáljuk. A 0,22 és 2,4 mm sugarú ablakot hasonlítjuk össze. A hossz legalább 2,4 mm, a nyúltság legalább 1,5, az irány a keresztiránytól legfeljebb 30°-kal térhet el. Ez kiszűri a vékony hosszanti hasadásokat. Rövid hézagokat csak akkor hidalunk át, ha az összekötő út a vizsgált felszínen marad.

A vörösesbarna paraszemölcsöknél a vörös és zöld különbségéhez a vörös és kék különbségének 0,24-szeresét adjuk. A finom átlagból levonunk 22-t. Ennek és a két átlag különbsége 1,6-szeresének a kisebbikét vesszük. A színkontraszt független a világos vagy sötét beállítástól. A küszöb az érzékenységgel lineárisan csökken. 50-es értéknél keresztirányú képletre 14, meleg színűre 12. A szélesség 0,32–5,5 mm, a nyúltság legfeljebb 18, a konvex burok kitöltöttsége legalább 0,37. Az 1,8-nál nyúltabb meleg színű képlet is legyen keresztirányú. A szín és az alak az ellenőrzést segíti. A küszöbök fajonkénti független validálása még hiányzik.

Ha a teljes mikrokvadrátban keresünk keresztirányú paraszemölcsöket a Sötét képletek beállítással, a program az egyenletes háttéren megjelenő széles, sötét foltokat is vizsgálja. Szabályos rácson, 0,22 mm sugarú ablakokban vett átlagokat mintáz. Legalább 100 mintánál kiszámítja a medián és a 10. percentilis különbségét. Ha ez legalább 60 egység és legalább háromszorosa a 90. percentilis és a medián különbségének, a 0,4 mm sugarú ablakok átlagát a mediánhoz viszonyítja. Az 50-es érzékenységnél megkövetelt csökkenés a medián és a 10. percentilis különbségének kétharmada. Ezt a küszöböt az 1,5 és a százzal osztott érzékenység különbségével szorozzuk. Ekkor a szélesség legfeljebb 9 mm, az összefüggő terület legfeljebb 250 mm² lehet. A program külön tartja az elkülönülő foltokat. Az összeérő képletek így is egybeolvadhatnak. Az ormókra vagy barázdákra szűkített keresés a helyi szabályt követi.

A helyi átlagokat a világosság egész értékeinek összegtáblájából számítjuk.

$$
Y=\left\lfloor\frac{77R+150G+29B+128}{256}\right\rfloor
$$

R, G és B a vörös, zöld és kék érték. Y az egész világossági érték, a fél lépés hozzáadása után lefelé kerekítve.

Automatikus módszerválasztás. A módszert a képpontok és a lépték határozzák meg. A mellékelt mintázati példák egyikét kiválasztva egy 10 cm széles, rektifikált kép töltődik be, és megnyílik a 4/b. panel. A keresést a felhasználó indítja. A módszer kiválasztását a fájlnév nem befolyásolja. Legalább 3 képpont/mm felbontásnál, ha nem kizárólag világos képleteket vagy dudorokat keresünk, a program max(1, floor(√(WH/18000))) képpont lépésközű rácson mintát vesz. Ha a látható mintapontok legalább 3,5%-a legalább 8 világossági egységgel eltér a 3 × 3-as környezet átlagától, a program megkísérli a textúra szerinti csoportosítást. Egyébként helyi kontrasztot használ. Az ablakok négyzetesek, sugarukat egész képpontra kerekítjük és a képhatáron levágjuk. Legyen r = max(0, (s − 50)/50).

A mintázatkeresés kihagyja azokat a képpontokat, amelyek alfaértéke 128-nál kisebb. Ha a képen átlátszó részek vannak, vagy csak az ormókat, illetve csak a barázdákat vizsgáljuk, egy második összegtábla számolja a kiválasztott terület látható képpontjait. A helyi átlaghoz a felhasználható csatornaértékek összegét az ablakon belüli megfelelő képpontok számával osztjuk. Ez a korlátozás vonatkozik a textúra mintavételére, a kontrasztok összehasonlítására, a színes és árnyékos felületek arányára, a foltok növesztésére és a példák illesztésére is. A keresés a margó alkalmazása előtt a kiválasztott felület egészén fut, így a kerethatár környezete is figyelembe vehető. Sávok részleteit csak akkor egyesítjük, ha a középpontjaikat összekötő szakasz mintapontjai a kiválasztott felület látható képpontjaira esnek.

Az átlátszóság nem módosítja a sűrűség kiszámításához használt geometriai területet. A mérés előtt vágja le az átlátszó képszéleket.

Ismétlődő színfoltok (warm). A próbát mindkét előjel engedélyezésekor végezzük. A K érték 0,25 mm sugarú ablakban vett átlagából kivonjuk a 2 mm sugarú ablak átlagát. Így a környezetnél vörösebb apró foltok emelkednek ki. Ha a kép 4,5–22%-án a különbség eléri a 14-et, a legalább 10,5 − 2r értékű képpontokat nyolcszomszédság alapján összekapcsoljuk. A P csúcsérték legyen legalább 14 − 3r, a terület 0,55–50 mm², a hossz 1,2–16 mm, a szélesség legalább 0,4 mm, a hossz és szélesség aránya legfeljebb 10. Legalább 12 megfelelő összefüggő folt esetén ezt a módszert használjuk.

$$
K=1.8(R-G)+0.4(R-B)-0.03(0.30R+0.59G+0.11B)
$$

R, G és B a vörös, zöld és kék csatorna. K a vörös többletét emeli ki a zöldhöz és kékhez képest kis világosságkorrekcióval.

$$
s𝑤=0.45+\min(0.30,P/100)+0.10U+\min(0.10,T/250)
$$

A meleg színfolt pontszáma s𝑤. P a helyi színkontraszt csúcsa, U a konvex burok kitöltött hányada, T a világosság szórása.

Textúra szerinti csoportok (groups). Ha a színfeltétel nem teljesül, sötétnek jelöljük azokat a képpontokat, amelyek a 6 mm sugarú helyi átlagnál legalább annak 39%-ával sötétebbek. A megkövetelt különbséget 27 és 45 egység közé korlátozzuk. Ha a kép 1–17%-a sötét, meghatározzuk a sötét képpontok helyi arányát 0,76 mm, de legalább két képpont sugarú ablakban. Összekapcsoljuk azokat a pontokat, ahol az arány legalább 0,225. A P csúcsérték legyen legalább 0,36 − 0,09r, a terület 1–1200 mm², a hossz legalább 1,6 mm, a szélesség 0,75–16 mm. A helyi arány folton belüli M átlagával a pontszám 0,24 + 0,48M + 0,22P + 0,14U. Legalább három nagy folt szükséges (hossz ≥ 4 mm és T ≥ 14), amelyek az összes jelölt legalább 30%-át adják. Egyébként a helyi kontraszt szerinti keresés következik.

$$
s_g=0.24+0.48a+0.22P+0.14U
$$

Texturált képletnél sɡ a pontszám, a és P a helyi sötét hányad átlaga és maximuma, U a konvex burok kitöltött hányada.

Hosszú keresztirányú képletek (strips). A keresés során a nagy foltok közül sávjelölt az, amely legalább 10 mm hosszú, hosszúságának és szélességének aránya legalább 1,6, iránya pedig 30°-nál kisebb szöget zár be a keresztiránnyal. Ha a nagy foltok legalább fele ilyen és legalább három sáv hossza eléri a 18 mm-t, tengelyaránya pedig a 3-at, csak a sávokat tartjuk meg. Két részletet konvex burokkal egyesítünk, ha a szögkülönbség szinuszának abszolút értéke 0,30 alatti, a merőleges eltolódás a kisebb szélesség 0,65-szorosánál kisebb és a végek távolsága a kisebb szélesség −0,50 és +0,68-szorosa közé esik. A kezdő részlet pontszáma marad érvényben. Ha nincs elég sáv, az eredeti csoportok maradnak meg, és 4 mm hossz alatt 0,11-et levonunk a pontszámból. Ha a nagy foltok legalább 45%-ának tengelyaránya legalább 1,45 és a keresztiránytól 30°-nál kevésbé térnek el, a többi irány pontszámát 0,16-tal csökkentjük, a keresztirányú képletekre pedig paraszemölcsöt javaslunk. A 19. szakaszban ismertetett összesítés ennél szigorúbb szöghatárokat használ.

Mindhárom csoportosítási módszernél legalább öt képpont és U ≥ 0,44 szükséges. A szélső érzékelési határt érintő konvex körvonalakat a kép széléig meghosszabbítjuk. A fenti keresztirányú szabály mellett legalább 1,45 tengelyarány vagy legfeljebb 0,67 kitöltöttség esetén paraszemölcsöt javaslunk. Egyébként a típus ismeretlen. A hossz szerinti szűrés megelőzi a példák, a típus és a pontszám szerinti szűrést. A példák összevetésekor a kontraszt az átlagos színkülönbség vagy 100M. Közeli foltok egybeolvadhatnak, a zuzmók, kéreglemezek vagy árnyékok téves találatokat adhatnak. A szabályok kidolgozásához a tároló mintáit használtuk. A pontosságot függetlenül jelölt fényképeken kell ellenőrizni.

Helyi kontraszt (contrast). A keresési tartományt egymást követő [a,b] részekre bontjuk. Két négyzetes ablakot vizsgálunk, amelyek sugara floor(a/12), illetve ceil(0,8b) képpont. A széleken csak a képre eső részt használjuk. A kisebb ablak átlagából kivonjuk a nagyobbét. A D különbség alapján a világos képpontok feltétele D ≥ 20 − 0,16s, a sötéteké D ≤ −(20 − 0,16s). A nagyobb érzékenység a kontraszt és a pontszám küszöbét is csökkenti.

$$
b=\min(3a,L_{\max}),\qquad t=20-0.16s
$$

a és b az adott mérettartomány alsó és felső határa képpontban, Lₘₐₓ a legnagyobb hossz képpontban. Az s érzékenység határozza meg a t világosságküszöböt.

Az azonos előjelű képpontokat nyolcszomszédság alapján kapcsoljuk össze. Kiesnek a kép két szélső sorába vagy oszlopába nyúló foltok. Legalább max(5, a²/24) képpont kell, és a foltnak ki kell töltenie a tengelyekkel párhuzamos befoglaló téglalap legalább 20%-át. A téglalap átlója legalább a, hosszabb oldala legfeljebb 1,42b legyen. A téglalap közepén a választott előjelű kontrasztnak el kell érnie a helyi küszöb felét. Ha a belső ablak sugara pozitív, leválasztjuk a halvány peremet. A határ a külső átlagtól a belső felé számított különbség 40%-ánál van. Legalább öt képpont maradjon.

A megmaradt képpontok sarkait körülvevő konvex burokból legfeljebb 128 csúcsot tartunk meg. A jelöltet az L hosszának megfelelő mérettartományban vizsgáljuk. Kiesik, ha a B szélesség két képpontnál kisebb, L/B > 8, vagy a folt képpontszáma és a sokszög területének U aránya 0,63 alatti. Az U kiszámításakor a megmaradt képpontok számát osztjuk a konvex burok területével. A hányados felső határa egy. Az exportált konvexitási arányt a végleges körvonalból számítjuk.

A középpontot 16 egyenletes szögközű környezeti mintával hasonlítjuk össze egy 0,73L + 1 és 0,73B + 1 képpont féltengelyű ellipszisen. Minden mintánál floor(B/8) sugarú négyzetben átlagolunk. A mintapont essen a képre, és az alfaértéke legyen legalább 128. Sötét képletnél megfordítjuk a kontraszt előjelét. Legalább tíz külső minta legyen érvényes, legalább 69%-uknál érje el az előjeles különbség az 5-öt, és a C átlagkontraszt is legalább 5 legyen. A feltételt teljesítő minták aránya f, az előjeles kontrasztok teljes sokaságra számított szórása σ.

A nyúlt tengelyirányú barázdákat kisebb súllyal büntetjük, ha a téglalapkitöltés legfeljebb 0,64. Ekkor a súly 0,15, egyébként 0,30.

$$
I=g\left(\frac{1-U}{0.37}\right),\quad J=(1-|\cos\theta|)g\left(\frac{e-2}{3}\right)
$$

g a [0,1] tartományra korlátoz. U a burok kitöltöttsége, e a nyúltság, θ a keresztiránytól mért szög. I a hézagok, J a hosszú tengelyirányú barázdák büntetése.

$$
s_0=g\left(\frac{0.56 C}{C+\sigma+1.5T+8}+0.23g(C/35)+0.21f-0.30I-wJ\right)
$$

s₀ a kezdőpontszám, g a [0,1] tartományra korlátoz, C és σ a peremkontraszt átlaga és szórása, T a belső világosság szórása, f az elfogadott peremminták hányada, I és J a fenti büntetések, w a tengelyirányú büntetés súlya.

A helyi kontraszton alapuló eljárás előzetesen paraszemölcsöt javasol, ha e ≥ 1,8 vagy a befoglaló téglalap kitöltöttsége legfeljebb 0,64. Dudort javasol, ha e ≤ 1,45 és a kitöltöttség legalább 0,68, de 0,90 alatti. A többi típus kezdetben ismeretlen. Az összes képlet keresésekor minden típus megmaradhat. Paraszemölcs vagy dudor keresésekor a javasolt típus szerint szűrünk. Az egyéb képlet választása az egyéb címkét rendeli a jelöltekhez. A külső megjelenésen alapuló besorolás anatómiai igazolásához független megfigyelés szükséges.

A keresés kihagyja az ellenőrzött helyekre eső új jelölteket. Az ellenőrzött példák használatakor minden elfogadott és elutasított képlethez a legmagasabb pontszámú közeli jelölt szolgál összehasonlítási alapként. Ilyen jelölt híján a kontrasztfeltételeknek megfelelő körvonal önmagában is használható, egy középponthoz azonban kell közeli találat.

Új kereséskor az elfogadott kézi középpont az eredeti pontot tartalmazó körvonalat kaphat. A főmérethez viszonyítva legközelebbi területi súlypontot választjuk, a főméret 40%-áig. A pár egyedi, a kézi azonosító megmarad. Pár nélkül a pont továbbra is számít. A példák kapcsolója külön szabályozza a pontszám módosítását.

Ellentétes előjelnél a hasonlóság nulla. Ismert elfogadott típust akkor veszünk át, ha a legerősebb pozitív egyezés eléri a 0,55-öt és felülmúlja a legerősebb negatívat.

$$
d=2\ln^2\frac{L_i}{L_j}+3\ln^2\frac{e_i}{e_j}+\left(\frac{\Delta Y}{48}\right)^2+\left(\frac{\Delta C}{55}\right)^2+\left(\frac{\Delta f}{0.18}\right)^2
$$

d az i jelölt és a j példa eltérése. L a hossz, e a nyúltság, ΔY a világosság, ΔC a kontraszt, Δf a téglalapkitöltés különbsége. ln a természetes logaritmus.

$$
s'=g(s_0+0.24u-0.50v)\geq 0.85-0.0045s
$$

s₀ a kezdőpontszám, u és v a legnagyobb exp(−d) hasonlóság az elfogadott és elutasított példákhoz. g a [0,1] tartományra korlátoz. Az s′ értéknek el kell érnie az s érzékenységhez tartozó küszöböt.

A megmaradt jelölteket csökkenő pontszám szerint vizsgáljuk. Két jelölt közül csak az egyik marad meg, ha az egyik középpontja a másik főtengelyeivel párhuzamos téglalapba esik. A téglalap a középponttól mindkét irányban az adott teljes tengelyhossz 0,52-szereséig terjed. Ez kiszűri a több mérettartományban észlelt ismétlődéseket, de összeérő képletek is kimaradhatnak. A téves találatok mellett a hiányokat is ellenőrizzük. Új kereséskor az ellenőrzött képletek megmaradnak, a függőben lévő javaslatok lecserélődnek. A program nem tanul más munkamenetek adataiból.

A konvex burokból kimaradó bemélyedéseket kézzel rajzolhatjuk meg. Az érvényes körvonal 3–128 csúcsú, önmagát nem metsző sokszög, amelynek területe legalább egy négyzetpixel. A szétválasztás a két kijelölt ponton átmenő egyenessel történik. Két érvényes résznek kell keletkeznie. Az összevonás konvex burkot képez, így a részek közti hézagot is kitöltheti. Mindkét művelet eredményét ellenőrizzük, szükség esetén rajzoljuk újra. Egy mintában az elutasított találatokkal együtt legfeljebb 1000 bejegyzés lehet. Ha egy csoportosítási módszer 4000-nél több megfelelő foltot talál, a következő módszerre térünk át. A helyi kontraszt szerinti keresésben a memóriaigény korlátozására 8000 ideiglenes jelölt összegyűlésekor a keresés a legmagasabb pontszámú 4000-et tartja meg, majd folytatódik. A csonkolt találati lista hiányos felmérést jelent.

## 19. Vetületi alak és irány

A zárt körvonalat kitöltött sokszögként mérjük. Egyetlen pont csak a darabszámot és a térbeli elrendezést befolyásolja.

$$
c_i=x_i y_{i+1}-x_{i+1}y_i,\quad a=\frac{|\sum_i c_i|}{2q^2}
$$

xᵢ és yᵢ a csúcs koordinátái képpontban, cᵢ a következő csúccsal képzett előjeles keresztszorzat, q képpont/mm, a a sokszög területe mm²-ben. A zárópont az első csúcs.

$$
\bar x=\frac{\sum_i(x_i+x_{i+1})c_i}{3\sum_i c_i},\quad \bar y=\frac{\sum_i(y_i+y_{i+1})c_i}{3\sum_i c_i}
$$

A felülvonás a területi súlypontot jelöli képpontban. xᵢ és yᵢ a csúcsok koordinátái, cᵢ az előjeles keresztszorzat. Egy egyenes él további pontjai nem mozdítják el a súlypontot.

$$
P=\frac{\sum_i\sqrt{\Delta x_i^2+\Delta y_i^2}}{q}
$$

P a zárt kerület mm-ben, Δxᵢ és Δyᵢ az él elmozdulásai képpontban, q képpont/mm.

A terület kovarianciamátrixából kapott főirány szöge ½atan2(2cov(x,y), var(x) − var(y)). Ha a sajátértékek különbsége legfeljebb az összegük 10⁻⁹-szerese, az irány határozatlan. Ilyenkor az alak illesztéséhez a súlyponttól legtávolabbi csúcsok egyikét használjuk viszonyítási pontként. A csúcsokat a választott tengelyre és a rá merőlegesre vetítjük. Mindkét vetület legnagyobb és legkisebb értékének különbségét q-val osztjuk. A hosszabb szakasz az L hossz, a rövidebb a B szélesség milliméterben. A megnyúltság L/B, a befoglaló téglalap kitöltöttsége a/(LB), a köralakúság 4πa/P², a konvexitási arány a osztva a konvex burok területével. A körvonal finom egyenetlenségei növelik P-t és csökkenthetik a köralakúságot. Hasonló képfelbontást és rajzolási részletességet használjunk.

$$
\alpha=\frac12\operatorname{atan2}(2\sigma_{xy},\sigma_x^2-\sigma_y^2)
$$

α a főtengely szöge. σₓᵧ a terület szerinti kovariancia, σₓ² és σᵧ² a kitöltött sokszög koordinátáinak varianciái. Az atan2 megőrzi a síknegyedet.

$$
e=\frac LB,\quad f=\frac{a}{LB},\quad C=\frac{4\pi a}{P^2},\quad U=\frac a{a_h}
$$

L a hossz, B a szélesség, a a terület, P a kerület, aₕ a konvex burok területe. e a nyúltság, f a téglalapkitöltés, C a köralakúság, U a tömörség. π a körállandó.

Egy 8 × 3 mm-es ellipszis és egy ugyanekkora átlójú rombusz megnyúltsága egyaránt 2,67. Az ideális ellipszis a téglalap π/4 részét tölti ki, területe 6π ≈ 18,85 mm². A rombusz a téglalap felét foglalja el, területe 12 mm². A megnyúltság önmagában nem különíti el őket.

Az automatikus alakbesoroláshoz a főtengelyekhez igazított téglalap középpontját az origóba helyezzük, és mindkét oldalt két egység hosszúra skálázzuk. Az átalakított körvonalat az ellipszis x² + y² ≤ 1 és a rombusz |x| + |y| ≤ 1 tartományával hasonlítjuk össze. Mindkét illeszkedési érték a metszet és az unió területének hányadosa. Három képpontnál kisebb szélességnél a besorolás Egyéb. Ha a konvexitási arány 0,78 alatti, az alak szabálytalan. Ha az illeszkedések különbsége 0,06-nál kisebb, legfeljebb 0,67 kitöltöttség esetén a lekerekített csúcsú rombuszt is vizsgáljuk. A rombusz mindkét átlóját 10%-kal növeljük. Csak akkor adunk rombusz besorolást, ha az így kapott érték legalább 0,82 és több mint 0,02-dal meghaladja az ellipszisét. A többi szoros esetben a besorolás Egyéb. Egyébként a jobb illeszkedésű rombuszhoz legalább 0,76, az ellipszishez legalább 0,82 kell. Utóbbi L/B < 1,2 esetén kerek. Ha a jobb illeszkedés sem éri el a küszöböt, az alak szabálytalan. A küszöbök az eljárás részei. Őrizzük meg a bizonytalan alakokat, és dokumentáljuk a kézi felülbírálást.

$$
\operatorname{IoU}(P,T)=\frac{|P\cap T|}{|P\cup T|}
$$

P a normált sokszög, T az ellipszis vagy rombusz sablonja. Az IoU a közös és az egyesített terület hányadosa. Teljes egyezéskor egy.

A méretek és alakmutatók átlagában minden teljes, beszámított körvonal azonos súlyú. A kézzel megadott alak elsőbbséget élvez. A rombuszok arányát és a diverzitást csak az ismert alakok között számítjuk. Az Egyéb részarányát az összes képletre vetítve közöljük. Ismert alak nélkül egyik mutató sem számítható.

$$
p_j=\frac{n_j}{K},\quad H=-\sum_{j:p_j>0} p_j\ln p_j
$$

nⱼ a j osztály ismert alakjainak száma, K az összes ismert alak száma, pⱼ a részarányuk. H a Shannon-diverzitás natban, ln a természetes logaritmus. Az Egyéb kimarad K-ból.

A törzs α dőlésszögét a képen a függőlegestől az óramutató járásával egyezően adjuk meg. A törzs keresztiránya ugyanennyire tér el a kép vízszintesétől. A hosszabb vetület képhez viszonyított, azonos irányban mért szögéből kivonjuk α-t, majd az eredményt a [0°,180°) tartományra hozzuk. Ez adja θ-t. A csak középponttal jelölt, határozatlan főirányú, három képpontnál keskenyebb vagy L/B < 1,2 arányú képleteket kihagyjuk az irányok összesítéséből. A 0°-tól vagy 180°-tól legfeljebb 20°-kal eltérő irány keresztirányú, a 90°-tól legfeljebb 20°-kal eltérő tengelyirányú, a többi ferde. A minta égtáji kitettsége ettől független adat.

Az értékelhető alakok egyenlő súlyúak. A keresztirány értéke +1, a tengelyirányé −1. Azonos számú egymásra merőleges képletnél gyenge, párhuzamos ferde képleteknél erős a rendezettség akkor is, ha az egyensúly nulla.

$$
C=\frac1n\sum_i\cos(2\theta_i),\quad S=\frac1n\sum_i\sin(2\theta_i),\quad R=\sqrt{C^2+S^2}
$$

n az értékelhető képletek száma, θᵢ a keresztirányhoz viszonyított szögük. C a kereszt- és tengelyirány egyensúlya, S a szinuszos összetevő, R a rendezettség. A 12. rész szögszórásképletében R kerül R₂ helyére.

## 20. Legközelebbi szomszédok és keresztirányú sávok

A Donnelly-féle korrekció és a keresztirányú sávok modellje téglalap alakú mintaterületet feltételez. Az ormók közötti hézagok és az elkülönülő foltok miatt ez a feltétel nem teljesül, ezért a csak ormókra vonatkozó eredményekből az aggregációs hányados és a sávok statisztikái kimaradnak.

Legalább két beszámított középpontnál a legközelebbi szomszéd várható átlagos távolságát teljes térbeli véletlenszerűség mellett Donnelly határkorrekciójával becsüljük.

$$
r_0=\frac12\sqrt{\frac FN}+\left(0.0514+\frac{0.041}{\sqrt N}\right)\frac{P_f}{N}
$$

r₀ a véletlen pontok várható átlagos távolsága mm-ben. N a középpontok száma, F a téglalap területe mm²-ben, P𝑓 a kerülete mm-ben.

$$
R_{\rm NN}=\frac{\sum_i \min_{j\ne i} \|x_i-x_j\|}{N r_0}
$$

xᵢ és xⱼ két külön rekord középpontjának helye mm-ben. A minimum a legközelebbi távolság. N a darabszám, r₀ a véletlen elrendezés várható értéke, Rₙₙ az aggregációs arány.

Az egynél kisebb hányados ehhez a viszonyítási alaphoz képest csoportosulásra, az egynél nagyobb szabályosabb térközökre utal. Leíró mutatóról van szó. A kis elemszám, a véges méretű képletek közötti kizárás, az ismételten megjelölt középpontok, az eltérő észlelhetőség és a törzs menti fokozatos változások mind befolyásolják. Térbeli hipotézis vizsgálatához hasonló geometriájú és méretkorlátú független szimulációkat használjunk.

A sávok a középpontok elrendeződését írják le. A keresztirányban megnyúlt képletek elszórtan is állhatnak, és függőleges rombuszok is alkothatnak keresztirányú sorokat. A keresztirányhoz képest három szögben (0°, −4°, +4°) vizsgálunk párhuzamos sávokat. A keret sávokra merőleges vetületének hossza D mm. A sávszélesség w = min(3 mm, 0,10D), μ = Nw/D, a szükséges legkisebb csoportlétszám pedig max(3, ceil(μ + 2√μ)). Ez keresési szabály, nem tartozik hozzá szignifikanciaszint.

$$
w=\min(3,0.10D),\quad \mu=Nw/D,\quad k=\max(3,\lceil\mu+2\sqrt\mu\rceil)
$$

D a keret sávra merőleges kiterjedése, w a sáv szélessége mm-ben, N az összes pont száma, μ a sávban várható darabszám, k a csoport legkisebb létszáma.

A középpontokat a sávokra merőleges koordinátájuk szerint rendezzük. Minden ponttól indulva összegyűjtjük a w távolságon belüli következő pontokat. A sáv középvonala a két szélső merőleges koordináta között félúton fut. A pontok középvonalra vetített terjedelme érje el a vonal kereten belüli hosszának legalább 30%-át. Előnyben részesítjük a nagyobb létszámú, egyezéskor a keskenyebb csoportokat. Egy pont csak egy sávhoz tartozhat, a középvonalak távolsága legalább w. A legtöbb pontot sávokba rendező irányt választjuk, döntetlennél azt, amelynél kisebb a csoportok merőleges terjedelmének összege.

A sávokba eső középpontok százalékos aránya a besorolt pontok számának százszorosa osztva N-nel. A folytonosság méréséhez a képletek körvonalát a középvonalra vetítjük, a vetületeket a látható szakaszra korlátozzuk, és uniójuk hosszát elosztjuk a szakasz hosszával. A sávok százalékos értékeit átlagoljuk. Ha nincs sáv, vagy bármelyik sávtag körvonala hiányzik, a folytonosság nem ismert. Különálló képletek vetülete is lehet folytonos. A felvétel a törzsnek csak egy helyi részletét mutatja.

$$
M=100\frac{n_b}{N},\quad C=\frac{100}{b}\sum_{i=1}^{b}\frac{u_i}{L_i}
$$

M a sávhoz tartozás százaléka, nᵦ a sávban lévő pontok száma, N az összes pont. C a folytonosság átlagos százaléka b sávban. uᵢ a lefedett szakaszok egyesített hossza, Lᵢ a látható hossz.

Vegyünk egy 100 × 100 mm-es kvadrátot függőleges törzsön. Helyezzünk el három vízszintes sorban négy-négy, egyenként 16 mm hosszú és 5 mm széles, függőlegesen megnyúlt rombuszt. A szomszédos középpontok távolsága egy soron belül 25 mm, a sorok között 30 mm legyen. Mind a 12 középpont sávba esik, a rombuszok mégis csak a sorok látható hosszának 20%-át fedik le. Az irányegyensúly −1. A képletek egyenként tengelyirányúak, a sorok viszont keresztirányúak.

## 21. A mintázatelemzés adatai és eredménytáblái

A CSV-export mintánként egy adatsort készít. A közös metaadatok mellett az elvégzett barázda- vagy mintázatelemzés eredményeit, illetve mindkettőt tartalmazza. Az Image_Area_cm2 a teljes kép területe. A Pattern_area a mintavételi módot, a Pattern_areaCm2 a sűrűség és a borítás számításához ténylegesen használt területet adja meg. Rögzítsük a számlálókeret margóját, ormók vizsgálatakor pedig a 4/a osztályozás beállításait is.

A Pattern_count a statisztikai panellel egyezően az elfogadott és a még ellenőrizetlen, keretbe eső középpontok száma. A Pattern_reviewed_count csak az elfogadottakat számítja. Ez a különbség a többi páros mutatóra is érvényes. Az elutasított képletek egyik becslésbe sem számítanak bele. A Pattern_accepted, Pattern_pending és Pattern_rejected mező az összes bejegyzést tartalmazza, a margón belül és kívül is. Teljes ellenőrzés után a két becslés egyezik. A minták összehasonlításakor következetesen ugyanazt a mezőcsoportot használjuk.

Az egyedi bejegyzések, körvonalak, javítások és döntések megőrzéséhez mentsük a munkamenetet Bark fájlba. A körvonal nélküli ponthoz nem tartozik mért terület, kerület, tengelyhossz vagy irány. A hiányzó mérőszámok helye üres marad a CSV-ben. A nulla elfogadott képlet azt is jelentheti, hogy az ellenőrzés még el sem kezdődött. A hiány értelmezése előtt ellenőrizzük a Pattern_pending és a Pattern_truncated mezőt, a fényképet és az észlelés fizikai méretkorlátait.

## 22. Ökológiai következtetés és validálási terv

A borítás a vetületi területfoglalást, az élsűrűség a határhosszt, az elágazási intenzitás az úthosszra jutó csatlakozásokat méri. Eltérő élőhelyi kérdésekre adnak választ. Az epifitonok előfordulásával való összefüggés vizsgálatára például hasonló borítás mellett hasonlítsuk össze a kis és nagy élsűrűségű mintákat. Az élőlényeket függetlenül mérjük fel. Egyetlen indexből sem következik önmagában az élőhely minősége, a biodiverzitás, a nedvesség vagy a kéreg kora.

A hangolás előtt különítsük el a beállításhoz és az ellenőrzéshez használt fákat. Független megfigyelők írott módszer szerint rajzolják körbe a referenciaterületeket. Osztályonként számoljuk meg a helyes pozitív (TP), téves pozitív (FP) és téves negatív (FN) pixeleket. A nulla nevezőket külön jelöljük. Közöljük az osztálytévesztéseket, határeltéréseket, hossz- és elágazási hibákat. Az azonos terület elfedheti az eltolódott hálózatot.

$$
\operatorname{IoU}=\frac{TP}{TP+FP+FN},\quad\operatorname{Dice}=\frac{2TP}{2TP+FP+FN}
$$

TP a helyesen kijelölt, FP a tévesen bevont, FN a kihagyott képpontok száma független referencia alapján. Nem üres referencia esetén teljes egyezéskor mindkét mutató 1.

Több megfigyelővel ismételjük meg a referenciaskálák kijelölését és a szegmentálást. A választott eljárás körül külön változtassuk a léptéket és az egyes fizikai küszöböket, majd ellenőrizzük a kombinációkat. Táblázatban közöljük a mérőszámok és a mintázati osztály változását. A bizonytalanságot fánként értékeljük, például a fák valamennyi kvadrátjának együttes újramintázásával. Az összefüggő pixelek és a szabályos távolságonként vett szélességminták nem független biológiai ismétlések.

Az egyedi képleteket legalább két megfigyelő egymástól függetlenül jelölje meg reprezentatív fényképeken. Árnyékos, zuzmós, sebhelyes és hámló kérget is vizsgáljunk. Előre rögzítsük, hogyan párosítunk egy találatot egyetlen referenciaképlettel. Az egyező pár TP, a pár nélküli javaslat FP, a kimaradt referenciaképlet FN. Közöljük a darabszám torzítását, a körvonalak átfedését, az irányítatlan tengelyek kisebbik szögét, valamint a típusok és alakok tévesztési mátrixát. A nyers javaslatokat és az ellenőrzött eredményeket külön értékeljük.

$$
\mathrm{Precision}=\frac{TP}{TP+FP},\qquad \mathrm{Recall}=\frac{TP}{TP+FN}
$$

TP a párosított képletek, FP a pár nélküli találatok, FN a kihagyott referenciaképletek száma. A precizitás a találatok helyességét, az érzékenység a referencia lefedését mutatja.

A sávokhoz tartozást függetlenül berajzolt sorokkal ellenőrizzük. Futtassuk ugyanazt a keresést véletlenszerű elhelyezés mellett is, azonos sűrűséggel, kerettel, képletméretekkel és kizárási távolságokkal. Sokféle helyzetet és dőlést vizsgálva véletlenül is találhatunk látszólagos sorokat. Egyetlen szemből készített felvétel alapján nem igazolható, hogy egy sáv körbeéri a törzset. A paraszemölcsök összetéveszthetők a hegekkel, a dudorok magassága pedig a képből nem mérhető. Az azonosítást és a felszíni kiemelkedéseket a terepen ellenőrizzük.

## 23. Szoftverfelépítés és reprodukálhatóság

Az alapbeállítás szerinti barázdaelemzéseknél a Segmentation_Version értéke 1.0-r7. Az alkalmazás verziója továbbra is 1.0. Az OpenCV véletlenszám-generátorának kezdőértéke minden képnél 0. Mindkét k-közép eljárás figyeli az ismétlésszámot és a középpontok elmozdulását. Az irányonkénti morfológiai zárások az eredeti színmaszkból indulnak ki. Így az egyik irányban kialakult kapcsolat nem terjed tovább másik irányban. A komponensek statisztikáit a WebAssembly memóriájának növekedésekor is megőrzi a program. A korábbi maszkok betöltéskor megtartják a forrásuk verziójelét. Az újraosztályozás módosíthatja az eredményt, ezért őrizzük meg az eredeti munkameneteket, és az összehasonlított mintákat egységes módszerváltozattal dolgozzuk fel.

Betöltéskor a program ellenőrzi a kalibrálást, a maszkok méretét és az osztályok lefedettségét, a barázdaazonosítók egyediségét és a csomópontok összesítését. A hiányzó ormómaszk a barázda- és oldalmaszk egyesítésének komplementereként visszaállítható. Bekapcsolt oldalelemzésnél az oldalmaszk hiánya nem oldható fel egyértelműen. Az ellentmondásos geometria hiányos eredményhez vezethet. A program kizárja az eltérő mértékegységekben egymásnak ellentmondó mélységadatokat. A régebbi munkamenetekből újrarajzolt vonalak képpontonként eltérhetnek az eredetitől.

A bemeneti kép legfeljebb 25 millió, az elemzett vagy rektifikált kép 13 millió képpontos lehet. A hosszabb oldal felső határa 16 384 képpont, a léptéké 4096 képpont/cm, az elemzés szerkezeti eleméé 511 képpont, a szélességi minták száma legfeljebb egymillió. A rektifikálás egyszerre legfeljebb 256 képsorhoz készít leképezést, a felbontás változatlan marad. A Bark fájl legfeljebb 128 MiB, kicsomagolva 192 MiB lehet, ebből a JSON legfeljebb 32 MiB. A rendelkezésre álló memória eszközönként eltér.

A betöltést és a felhasználói műveleteket a src/main.js irányítja. A src/state/AppState.js tárolja az aktuális munkaképet, nézetet és elemzést. A src/image/ImageLoader.js a böngésző dekódolását, TIFF- és BMP-segédprogramokat, HEIC/HEIF esetén igény szerint betöltött heic-to dekódert használ. Ellenőrizzük a tájolást, színt és léptéket. A mintaválasztó csak a test_images mappából közvetlenül az alkalmazáshoz csomagolt fájlokat mutatja. A _rectification végződés kalibrálandó terepi fényképet jelöl. A többi mintakép és a két elemzési bemutató képe 10 cm széles. A mentett munkamenetek megőrzik a léptéküket. Az automatikus kalibrálás azonos nevű helyi fájlokra nem vonatkozik. A bemutató az eredeti munkamenettől elkülönítve fut.

Az OpenCV.js külön Web Worker szálon fut. A js/v53/analysis.js ellenőrzi a léptéket és a geometriát, majd meghívja a js/pipeline/analysis_v50.js kódját. A pixelosztályozás a src/algorithms/segmentation.js és ridgeSideClassify.js fájlokban, a barázdaaljak, ormótetők és csomópontok kezelése a js/algorithms könyvtárban található. A hossz szerint súlyozott méréseket a js/v53/network.js, a terepi adatokat a js/v53/depth.js kezeli. A js/v53/result.js az elemzéskori állapotból állítja össze a közös eredménysort. A csúszka utólagos módosítása nem írja át a kész eredményhez használt beállítást.

A mintázatelemzés moduljai a src/pattern könyvtárban találhatók. A képen a detection.worker.js külön szálon futtatja a keresést. A detect.js és a detectorShape.js állítja elő a javaslatokat. A model.js ellenőrzi a geometriát és tárolja a döntéseket. A geometry.js az egyedi méréseket, a metrics.js a kereten belüli összesítéseket számítja. A results.js újra felhasználja az eredményeket, amíg az adatok, a képméretek és a kalibrálás változatlanok. A két mintázati táblát a csv.js készíti. A session.json választható pattern_analysis és pattern_layers mezői a képletek adatait és a rétegek beállításait őrzik. Megnyitáskor a program ellenőrzi a mentett körvonalakat, és újraszámítja a statisztikát.

A src/io/session.js a session.json, image.png, valamint az elérhető maszkok és geometria felhasználásával ZIP formátumú Bark fájlt készít. Régebbi, kompatibilis munkamenet megnyitásakor a tárolt geometriát a jelenlegi definíciók szerint újramérheti. Az eredeti fotót és archívumot külön őrizzük meg, és mindkét verziót jegyezzük fel. A PNG a rétegbeállításokat szemlélteti. A CSV önmagában nem elegendő a szegmentálás visszaállításához. A böngésző helyben dolgozik. A hibajelentés mailto hivatkozással megnyitja a levelezőprogramot. A hivatkozásban nincs munkamenetadat. A Bark fájlt a felhasználó töltheti le és csatolhatja a levélhez.

A session.json fájlban a pattern_analysis mező tárolja a képletek geometriáját, eredetét, a beállításokat és a döntéseket. Az opcionális pattern_summary mező a CSV Pattern_ kezdetű mutatóit őrzi meg a megjelenítéshez használt kerekítés előtt. Betöltéskor a mérések alapja a geometria, a lépték és a mentett ormómaszk. Így a régebbi, összesítés nélküli fájlok is újramérhetők, és egy elavult összesítés nem írhat felül egy javítást.

A tömbösített feldolgozás sorban halad a képeken. Közös fizikai szélesség esetén a program képenként számítja a léptéket a képpontok számából. A munkamenetek és az egyedileg kalibrált képek megtartják saját léptéküket. A lépték nélküli képek kimaradnak. Kombinált elemzéskor a két tömbösített elemzés külön fut. A 4/b az adott kép 4/a maszkját használja, ha a vizsgálat az ormókra vagy a barázdákra korlátozódik. Sikertelen keresés esetén a 4/a eredménye megmarad. Minden keresés üres képletlistával indul, a korábbi képek példái nélkül. Ormókra korlátozott vizsgálatnál a hiányzó vagy üres ormómaszk hibát jelent. Ha van vizsgálható terület, de nincs észlelt képlet, a darabszám érvényes értéke nulla.

A megismételhető építéshez Node 24, npm ci és npm run dev szükséges. Futtassuk az npm test és az npm run build parancsot. A statikus oldalt a Vite készíti. Rögzítsük a Git-verziót, a függőségek zárolási fájlját, a böngészőt, a bemeneti képméretet és a vonalkeresés módosított beállításait. Algoritmusmódosítás előtt hasonlítsuk össze a tests/v53 rögzített geometriáit és CSV-mintáit. Ellenőrizzük a maszkok felosztását, az egységeket, a hiányzó értékeket, az átfedő mélységeket, a kilépéseket és a visszatöltést. A regressziós tesztek a tesztmintákon ellenőrzik a következetességet. A terepi pontosság megítéléséhez független megfigyelések szükségesek.

## 24. Közlés és módszertani források

A programra az idézés gombbal elérhető formában hivatkozzunk. Közöljük a kódverziót, a felvételi eljárást, a léptéket, a kivágást, a tónust, a küszöböket, az oldalelemzést, a kizárásokat, a független fák számát és a mélységmérések lefedettségét. A mintázatelemzésnél adjuk meg a patternVersion értékét, a keresett típust, a kontrasztot, a hossztartományt, az érzékenységet, a dőlést, a margót, a példák használatát, a darabszámkorlátokat, az ellenőrzés módját, a teljes és a bizonytalan képletek számát és a felhasznált összesítést. Jelezzük az alapértékektől való eltérést. Az alábbi források a módszertani alapokat ismertetik. Az alkalmazás saját küszöbeit és döntési szabályait a szoftver határozza meg.

Zoltán L., Batári B., Szarvas G., Korda M. (2027): Bark Microquadrat Analyzer 1.0.

Zoltán, L. & Korda, M. (2025). A Novel System for the Characterization of Bark Macroscopic Morphology for Central European Woody Species. Forests 16(10), 1586. https://doi.org/10.3390/f16101586

CIE (2018). Colorimetry, 4th edition. CIE 015:2018.

Clark, P. J. & Evans, F. C. (1954). Distance to nearest neighbor as a measure of spatial relationships in populations. Ecology 35, 445–453. doi:10.2307/1931034.

Donnelly, K. (1978). Simulations to determine the variance and edge-effect of total nearest-neighbour distance. In I. Hodder (ed.), Simulation Studies in Archaeology. Cambridge University Press.

Dijkstra, E. W. (1959). A note on two problems in connexion with graphs. Numerische Mathematik 1, 269–271. doi:10.1007/BF01386390.

Douglas, D. H. & Peucker, T. K. (1973). Algorithms for the reduction of the number of points required to represent a digitized line or its caricature. The Canadian Cartographer 10, 112–122. doi:10.3138/FM57-6770-U75U-7727.

Fisher, N. I. (1993). Statistical Analysis of Circular Data. Cambridge University Press.

OpenCV 4.x. Image processing and core array operations. https://docs.opencv.org/4.x/
