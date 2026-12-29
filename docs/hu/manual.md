# Bark Microquadrat Analyzer 1.0 · Felhasználói kézikönyv

A mikrokvadrát a kéreg egy kis, ismert méretű mintaterülete. A 4/a. Barázdaelemzés részben a barázdákat, a kiemelkedő ormókat és a lejtős oldalakat térképezheti fel. A 4/b. Mintázatelemzés részben az egyes képleteket, például a paraszemölcsöket és a dudorokat számolhatja meg és mérheti meg. A két elemzés ugyanazt a képet és léptéket használja. Külön is elvégezheti őket, az eredményeket pedig közös .bark fájlba mentheti.

Melyik kéregjelleget vizsgálja?

![4/a · Sűrűn, mélyen barázdált](../figures/deep.png)
![4/a · Cserepes](../figures/tessellated.png)
![4/b · Ripacsos](../figures/diamond.png)
![4/b · Dudoros](../figures/knobby.png)
![4/a + 4/b · Kombinált](../figures/combined.png)

A rajzok a szerzői jelkulcsból származnak (Jelkulcs v05). Összefüggő barázdáknál kezdje a 4/a, különálló felszíni képleteknél a 4/b lépéssel. Kombinált kérgen először a 4/a, utána a 4/b elemzést végezze el. A három bemutatóban saját képének módosítása nélkül gyakorolhat.

## 1. Próbálja ki egy példán

Induláskor olvassa el az adatkezelési és hivatkozási tájékoztatót. Az Elfogadom gombbal megnyílik a munkafelület. Az Elfogadom és elindítom a bemutatót gombbal bemutatót választhat. A Mégse gomb visszalép. Az adatok felhasználásakor idézze a szoftvert a hivatkozás gombbal elérhető formában.

A bemutató elindításához válassza a felső sáv lejátszás ikonját. A három bemutató mindegyike saját kéregfotóval, külön munkafelületen fut. Telefonon kövesse a mozgó kört, és húzza jobbra a képet a Lépések lap eléréséhez. A Lépések megnyitása gombra is koppinthat. Kövesse a kiemelt vezérlőket és a felső sáv útmutatását. A × gombbal feldolgozás közben is bármikor visszatérhet a saját munkájához.

Telefonon a Rektifikáció és a Barázdaelemzés bemutatóban használja a célzónyilat. Kapcsolja be a nyíl ikonnal. Tartsa az ujját a kívánt pont alatt. Csúsztassa addig, amíg a nyíl hegyénél lévő kis kör a célpontra kerül, majd emelje fel. A rektifikáció során a nagy világító kör mutatja, hová tegye az ujját, a kis kör pedig a nyomtatott osztásjelet jelöli. A barázdaelemzésnél célozzon egy színes foltra, majd a méréshez emelje fel az ujját. Amikor a bemutató kéri, koppintson újra a nyíl ikonra a közvetlen érintéshez.

A Rektifikáció a demo/for_rectification.jpg képet nyitja meg. Keresse meg a referenciaskálákat a két széles, vízszintes kék sávon. A nézet szabad helyet hagy a végpontok mellett. A felső skálán balról jobbra haladva jelölje ki a kiemelt pontokat 0, 50 és 100 mm-nél. Fejezze be a kijelölést, majd szerkessze az osztásjeleket.

Nagyítsa ki a képet, és ellenőrizze, hogy a nyomtatott skála minden milliméteres osztásánál pontosan egy jel van-e. Mindkét skálán 101 jelnek kell lennie, a 0-s és a 100-as végpontot is beleértve. A Mm-jelek betöltése gombbal visszaállíthatja az ellenőrzött jeleket, amelyeket továbbra is szerkeszthet.

A bemutatóban piros × jelzi a felesleges osztásjelet, zöld + pedig a hiányzó jel helyét. Számítógépen jobb kattintással törölheti a felesleges jelet, bal kattintással pótolhatja a hiányzót. Telefonon két ujjal nagyíthat. Az Osztásjelek módosítása alatt válassza a Hozzáadás vagy a Törlés gombot, majd célozzon a nyíllal a megfelelő szimbólumra. Ellenőrizze a jelek helyét, majd fejezze be a szerkesztést.

Válassza a Lépték kalibrálása gombot. Jelölje ki a 40-es jelet 4 cm-nél, majd az 50-es jelet 5 cm-nél. A két jel között 10 osztásköz van, mindegyik 1 mm hosszú. Erősítse meg az 1 cm-es teljes távolságot. A kép közepén általában kisebb az objektív torzítása. Ismételje meg a lépéseket az alsó skálán is, szintén balról jobbra haladva. Válassza a Kép rektifikálása, majd a Vágás margók alapján gombot. A javasolt margókkal mindkét kék sávot levághatja.

A bemutató JPEG-képén a skálákról eltávolítottuk a beszállító négy feliratát. Mind a négy felirat a méréshez használt osztásjeleken és a vizsgált kéregfelületen kívül volt.

A Barázdaelemzés bemutatóban a demo/for_analysis.png képen mérheti meg a barázdákat. Ez egy 10 cm széles, rektifikált minta. A sötét és vörösesbarna barázdák miatt válassza a Vegyes tónust. Tekintse át a három csúszkát, és hagyja meg az alapértékeket. Az oldalelemzés maradjon kikapcsolva. Indítsa el az elemzést. Jelenítse meg a csomópontokat, vizsgáljon meg egy színes foltot, majd hasonlítsa össze a teljes minta statisztikájával.

A Mintázatelemzés bemutató a demo/for_pattern_analysis.jpg nevű, 10 cm széles, rektifikált fényképet nyitja meg. Keresse meg a törzsön keresztben futó, hosszú, sötét képleteket. Nyissa meg a 4/b. Mintázatelemzés részt, és válassza a Mintázatelemzés indítása gombot. Nézze meg, hogy a sárga körvonalak a képletek mindkét végéig elérnek-e, és mindegyikük csak egy képletet fog-e közre. Az Ellenőrzés gombbal kipróbálhatja egy találat javítását. A Kész gombbal folytassa. Az Eredmények gombbal kihagyhatja az ellenőrzést. A Statisztika részben hasonlítsa össze a darabszámot, a sűrűséget és a borítást.

Mindhárom bemutató végén láthatók az exportálási lehetőségek és az ingyenes mintaképek hivatkozása a GitHub test_images mappájához.

A GitHub példái között egy mentett eredményt is kipróbálhat.

A Kép betöltése részben válassza a Tesztképek betöltése gombot. A test_images mappából lépjen a szülőmappába, majd nyissa meg a tests / v53 / geometry.bark fájlt. A példában már van lépték, színes réteg és mélységadat. Válassza a szaggatott körvonalú folt ikonját. Mozgassa a mutatót a színes sávokon, majd kattintson az egyikre a méreteiért. Az Esc billentyűvel léphet ki.

Saját méréshez olyan fényképet használjon, amelyen nincsenek hozzáadott körvonalak vagy színes jelölések. Másik fájl megnyitása előtt mentse munkáját.

## 2. Kép vagy munkamenet megnyitása

Telefonon válassza a Lépések → Kép betöltése → Fénykép készítése lehetőséget. Engedélyezze a kamera használatát. Az alkalmazás a hátlapi kamera élőképét kéri, a mikrofont nem használja. A kéreg és mindkét referenciaskála férjen a képbe. Koppintson a Felvétel készítése gombra, majd ellenőrizze az osztásjelek élességét. Az Új felvétel gombbal megismételheti a fényképezést. A Kép használata gomb a készüléken, előre megadott szélesség nélkül nyitja meg a képet. A × gombbal az eddigi munkája megőrzésével léphet ki.

Ha androidos telefonon a Chrome letiltotta az élőképet, koppintson a címsorban a webhely beállításaira, és ellenőrizze az Engedélyek → Kamera beállítást. Az Android Beállítások → Alkalmazások → Chrome → Engedélyek → Kamera menüpontját is ellenőrizze. Engedélyezze a hozzáférést, majd koppintson az Újrapróbálás gombra. Ha nincs élőkép, válassza a Telefon kamerája gombot. A készüléktől függően a kamera vagy a fájlválasztó nyílik meg. Külön is készíthet fényképet, majd a Kép betöltése gombbal kiválaszthatja a galériából.

Elemzés előtt kalibrálja az új felvételt a Rektifikáció részben. A program legfeljebb 25 megapixeles képet nyit meg, és legfeljebb 13 megapixeles képet elemez. Túl nagy kép esetén válassza a kamera normál felbontását, vagy vágja körbe a képet úgy, hogy mindkét skála megmaradjon.

Két referenciaskálát tartalmazó terepi felvételhez kattintson a Kép betöltése gombra, vagy húzza a fájlt a vászonra. Ha a fénykép már rektifikált, vagyis a perspektivikus torzítást már javították, válassza a Rektifikált kép betöltése lehetőséget. Adja meg a teljes kép valós szélességét centiméterben. Ha a két széle között 10 cm a távolság, írjon be 10-et. A referenciaskálás lépés kimarad.

A .bark munkamenet megnyitásakor visszakapja a mentett képet, a léptéket és az eredményeket. A fájlt a vászonra is húzhatja.

A Tesztképek betöltése gomb a GitHub test_images mappáját nyitja meg. A fájlnév vége jelzi a kezdőlépést. A sorrend terepi képek (_rectification), 4/a (_fissure), 4/b (_pattern), kombinált kéreg (_fissure+pattern). A rektifikált képek szélessége 10 cm. A mérőkeretes képet, így a 46 cm-es Quercus pubescens példáját is, először rektifikálja. Az elemzést Ön indítja el.

A Prunus avium képe keresztirányú, a Populus alba képe rombusz alakú képleteket mutat. A Tilia tomentosa és a Fagus sylvatica képén sűrűn álló apró képleteket talál. A Ginkgo biloba mintán próbálja ki a Világos tónust. A mentett munkamenetek megőrzik a léptéküket. Helyi rektifikált képhez adja meg a tényleges szélességet.

A demo mappában a for_analysis.png és a for_pattern_analysis.jpg is 10 cm széles, rektifikált kép. A for_rectification.jpg képet mindkét mérőskálával kalibrálja.

A helyi képek a böngészőben maradnak. A GitHub megnyitásakor a program lekéri a fájllistát és letölti a kiválasztott fájlt. Ha a lista nem érhető el, a kiadáshoz mellékelt példák közül választhat.

Használható formátumok a PNG, JPEG, JFIF, TIFF, BMP, GIF, WebP, AVIF, HEIC és HEIF. Állóképpel dolgozzon. Többoldalas TIFF esetén az első oldal nyílik meg. Ha egy telefonos kép nem nyílik meg, mentse az eredetit teljes méretű PNG-ként. Ellenőrizze a kép tájolását.

## 3. Tájékozódás a képernyőn

Telefonon balra lapozva a Lépések → Kép → Eredmények sorrendben haladhat. Jobbra lapozva visszaléphet az előző lapra. A Lépések lapon betöltött fénykép a Kép lapon nyílik meg. Ha a teljes képen jobbra húzza az ujját, visszatér a Lépések lapra a beállításokhoz és az elemzéshez. Balra húzva az Eredmények lapra jut, ahol a rétegeket, a statisztikát és az exportálási lehetőségeket találja. Nagyítás vagy aktív eszköz mellett az alsó gombokkal váltson. A felső sávban a három pont alatt találja a súgót, a műszaki részleteket, a hibabejelentést, az információkat és a hivatkozást.

A Lépések lapról balra húzva az ujját a Kép lapra jut. A beállított érték akkor is megmarad, ha a mozdulatot egy csúszkán kezdi. A csúszkákon függőlegesen is görgethet.

Az osztásjelek észlelési érzékenységének vagy az elemzés beállításainak módosításához koppintson a csúszka kívánt pontjára. Ha jobbra kezdi húzni a csúszkát, utána mindkét irányban finomíthatja az értéket. Ha rögtön balra szeretné húzni, előbb tartsa az ujját egy pillanatig a csúszka gombján.

Az alsó sávban mindhárom lapon látható az állapot és a feldolgozás előrehaladása. A Kép lapon a fénykép alatt görgethet a Nézet és rétegek, illetve a Rendszer és feldolgozás részhez. Mindkét panel nyitva marad munka közben. Az alsó sáv gombjaival közvetlenül elérheti őket. Újabb koppintással visszatérhet a képeszközökhöz. A telefon elfordításakor a vezérlők a kép mellé kerülnek.

A célzónyíl kezdetben ki van kapcsolva. A fényképre koppintva közvetlenül kijelölhet egy pontot, a nagyított képet egy ujjal mozgathatja. Pontosabb célzáshoz koppintson a foltvizsgáló és a lejátszás ikonja közötti nyílra. A gomb világosra vált. Érintse meg a képet a célpont alatt. A hosszú nyíl hegyén lévő kis kör jóval a hüvelykujja fölött jelenik meg. Csúsztassa az ujját addig, amíg a kör a célpontra kerül. Az ujja felemelésekor a program egyszer végrehajtja a műveletet. Ha mégsem szeretné kijelölni a pontot, felemelés előtt érintse meg a képet egy másik ujjával is. A nyíl ikonjára újra koppintva kikapcsolhatja a célzónyilat.

Az alsó szél eléréséhez a képen kezdje a mozdulatot, majd csúsztassa az ujját a kép alá. A narancssárga nyíl érvénytelen pontot jelez. Ilyenkor igazítsa a nyilat, mielőtt felemeli az ujját. A Törlés kiválasztásakor a nyíl pirosra vált.

Két ujját széthúzva nagyíthat, összecsippentve kicsinyíthet. Bekapcsolt nyíllal két ujját együtt csúsztatva mozgathatja a képet. A Teljes kép gombbal visszaállíthatja a nézetet. Kivágás vagy a Terület nagyítása használatakor jelölje ki az első, majd a szemközti sarkot. Bekapcsolt nyíllal mindkét saroknál külön célozzon, majd emelje fel az ujját. Kikapcsolt nyíllal téglalapot is húzhat.

A koordináták, a mélységadat vagy a csomópont leolvasásához célozzon a pontra, majd emelje fel az ujját. Másik pontra koppintva eltüntetheti a kijelzett adatot. A mélységadat eltávolításához válassza a Mérés törlése gombot, majd erősítse meg a törlést. A foltvizsgálóban a nyíl mozgatásával kiemelhet egy foltot, az ujja felemelésével pedig megjelenítheti a méreteit. A Kész gombbal léphet ki.

A referenciaskála rajzolásakor sorban jelölje ki a pontokat. A végén válassza a Kijelölés kész gombot. Az Osztásjelek módosítása panelen látható az észlelt jelek száma. Nagyítással jobban elkülönítheti a jeleket. A Hozzáadás gombbal a skála megfelelő pontjára, a Törlés gombbal a felesleges jelre mutasson. Törléskor az ujja felemelése előtt ellenőrizze a kis kör helyét és a jel sorszámát. A kiválasztott művelet aktív marad. Koppintson a Kész, majd a Lépték kalibrálása gombra, és jelöljön ki két különböző jelet.

A szakaszok a fejlécükre kattintva nyithatók és csukhatók. A Rendszer és feldolgozás rész mutatja az állapotot, a következő lépést, az utolsó eseményt és a mutató helyét. Kalibrálás után az X jobbra, az Y lefelé nő a bal felső saroktól, centiméterben. Lépték nélkül és a képen kívül kötőjelek látszanak. Sikertelen induláskor próbálja újra.

Ha nincs kiválasztott eszköz, a bal egérgombbal húzhatja a képet. A középső gombbal is mozgathatja. Húzza a görgetősáv csúszkáját, vagy kattintson mellé egy oldalnyi elmozduláshoz. A görgő a mutató körül nagyít és kicsinyít. A két nagyító és a + és − billentyű a képnézet közepén vált egy fokozatot. A Z lenyomása után húzzon téglalapot egy részlet nagyításához. Az R a teljes képet mutatja, az Esc megszakítja az aktuális műveletet. Gépelés után előbb kattintson a vászonra.

## 4. Terepi kép rektifikálása

A Rektifikáció részben válassza a Felső skála kijelölése gombot. A referenciaskála mentén egymás után kattintva kövesse az ívét is. Jobb kattintással fejezze be. Ellenőrizze, hogy a számozott pontok az osztásjeleken vannak-e. Szükség esetén állítsa az érzékenységet, törölje az aktív referenciaskálát és rajzolja újra.

Éles telefonos felvételen a program a milliméteres beosztást is felismerheti. A jelek melletti számok a sorrendet mutatják. Két szomszédos jel között mindenütt ugyanakkora valós távolság legyen. Ha centiméterenként szeretne jelet, ott húzza a vonalat, ahová már csak a hosszú osztásjelek érnek. Ha még mindig túl sok a jel, koppintással csökkentse az érzékenységet, majd rajzolja újra a vonalat. Kalibrálás előtt mindkét skálán ellenőrizze, hogy nincs-e hiányzó vagy felesleges jel.

Az osztásjelek szerkesztésekor bal kattintással pótolhatja a hiányzó pontot, jobb kattintással törölheti a hibásat. Fejezze be a szerkesztést. A kalibráláshoz kattintson két különböző osztásjelre, majd adja meg távolságukat centiméterben. A számozás 0-tól indul. A középső 4 és 5 cm-es jel között 1 cm a távolság. Ugyanabban az irányban haladva ismételje meg a lépéseket az Alsó skála kijelölése gombbal. Mindkét kalibrálás után válassza a Kép rektifikálása gombot. Ellenőrizze a zöld keret beosztását.

Már javított képen a képszélességet külön is megadhatja. A lépték utólagos módosítása jóváhagyás után törli az eredményeket. Előtte mentsen munkamenetet.

## 5. Kivágás és mintaadatok

A Vágás részben rajzoljon téglalapot a megtartandó kéreg köré, vagy adja meg a felső és alsó margót milliméterben, majd alkalmazza a vágást. Ha mindkét margó nulla, a kép változatlan marad. A vágás törli a mérési eredményeket és a referenciaskálákat. A legutóbbi vágás visszavonásával a kép, a skálák, az elemzés és a mélységadatok is visszaállnak. Ha később folytatná a skálák szerkesztését, mentsen .bark fájlt. Hagyja ki a referenciaskálákat, feliratokat és a hátteret. A vágást a mérés előtt végezze el, mert a kép módosítása törli az eredményeket.

A Metaadatok hozzáadása gombbal adja meg a minta azonosítóját, a fajt, a törzskerületet, a mellmagassági átmérőt (DBH), a kéregvastagságot, a tájolást és a megjegyzéseket. Kövesse a mezők mértékegységeit. Régebbi munkamenetnél ellenőrizze a tájolást.

Összehasonlítható terepi minták

Válasszon egészséges, sérülésmentes fákat és száraz, árnyékos, epifitonoktól lehetőleg mentes kéregfelületet. A keret simuljon a törzsre, a fényképezőgépet tartsa a felülettel szemben. Mindig azonos területet fényképezzen, például mellmagasságban 10 × 10 cm-t az északi és a déli oldalon. A két képhez azonos faazonosítót és eltérő égtájat adjon meg. Jegyezze fel az átmérőt, a fényképezés magasságát és a termőhelyi viszonyokat. A két felvétel egyetlen fát képvisel.

Barázdált kéregnél a mérőeszköz talpa az ormótetőkön feküdjön. Mérje meg a barázdák mélységét milliméterben, balról jobbra, először a felső, majd az alsó szélen. A két számsort égtájanként külön jegyezze fel. A 4/a lépésben minden adatot a kék vonal megfelelő pontjához rendeljen. A kéregvastagság külön mérés, a metaadatok közé kerül. Bizonytalan mérésnél ismételje meg a mérést vagy hagyja ki az adatot. Fényképről a mélység önmagában nem állapítható meg.

## 6. A barázdák és az ormók mérése

A 4/a. Barázdaelemzés részben válassza ki a barázdák tónusát. A lehetőségek a Sötét, Vörösesbarna, Vegyes és Világos. A Vegyes egyszerre keresi a sötét és vörösesbarna barázdákat. Induljon az alapértékekkel. A nagyobb szerkezeti kernel elsimítja a kis sötét részleteket. A minimális barázdaterület növelésével az apró foltokat, a minimális vonalhossz növelésével a barázdaaljak és ormótetők rövid vonalait szűrheti ki. Ha valódi részletek vesznek el, csökkentse a küszöböt.

A kéreg értelmezése

Zoltán és Korda (2025) hat fő kéregtípust különít el a közép-európai fásszárúaknál. A pöndörödő kéreg leváló részei felkunkorodnak. A szalagos kéreg hosszú sávokban függ a törzsön. A sima kéregen apró paraszemölcsök vagy növekedési rajzolatok is lehetnek. A dudoros kéreg kiemelkedései fásak. A ripacsos kéreg rombusz alakú, gyakran függőlegesen felnyíló paraszemölcseinek átmérője eléri az 1 cm-t. A felhasadozó kérgekhez tartoznak a pikkelyes, lemezes és barázdált formák. A 4/b elemzésben kapott rombusz alak önmagában nem igazolja a ripacsos kéregtípust.

![Kéregtípusok léptékkel és törzsátmérővel. Zoltán és Korda (2025), 2. ábra, CC BY 4.0.](../figures/bark-types.jpg)

A hosszan kiemelkedő felület az ormó. Mély keresztbarázdák az ormókat cserepekre tagolhatják. A kiemelkedés és a barázda között lejtős oldal húzódik. Az ormótetőt és a barázdaaljat vonal jelzi a képen. A ferdén kereszteződő barázdák hálózata még nem feltétlenül cserepes kéreg. A cikk terepi szabálya szerint a 2 cm-t meghaladó átlagos távolság ritka, a 2 cm-nél magasabb ormó mély barázdáltságot jelez. Ezeket a terepen ellenőrizze. Az automatikus irányosztály egyetlen mikrokvadrátra vonatkozik.

![Cserepek, hosszanti ormók, oldalak és barázdák. Zoltán és Korda (2025), 6. ábra, CC BY 4.0.](../figures/terminology.png)

Az oldalak elemzésével elkülönítheti az oldalakat az ormóktól és becsülheti a felszínt. Indítsa el az elemzést. Újabb futtatás előtt mentsen, mert az új eredmények felváltják a korábbi méréseket. A csúszkák módosítása a következő futtatáskor érvényesül. A statisztika és az eredményfájlok a befejezett elemzés beállításait mutatják.

Vesse össze a színeket a kéreggel. Ha nincs találat, ellenőrizze a tónust és a kivágást. Gyenge kontraszt, az egész képet kitöltő barázdamaszk vagy hiányos eredmény esetén ellenőrizze a felvételt, a megvilágítást és a léptéket. Az N/A és az üres cella hiányzó értéket jelöl. Ezt különítse el a nullától.

## 7. Foltok vizsgálata és a terepi mélységadatok felvétele

A Nézet és rétegek részben kapcsolhatók a piros barázdák, zöld ormók, rózsaszín oldalak, kék barázdaaljak és narancssárga ormótetők. A vonalak a foltok becsült közepét követik. A mélységet a fán kell megmérni. Az összes réteget együtt is megjelenítheti vagy elrejtheti. Kapcsolja be a V / X szakaszokat az elágazások és kereszteződések megtekintéséhez. Az azonosításhoz vigye a mutatót egy csomópont közelébe.

A Folt-vizsgálóval a mutató alatti összefüggő folt és a hozzá tartozó barázdaalj vagy ormótető kiemelkedik. Kattintással láthatja a típust, sorszámot, területet, szélességet és hosszt. Az oldalak méretei a foltot legszorosabban befoglaló téglalapra vonatkoznak. A mutató elmozdításakor a kiemelés eltűnik. Kilépéshez kattintson ismét az ikonra vagy nyomja meg az Esc billentyűt.

Először a fán mérje meg a barázda mélységét. Jelenítse meg a kék barázdaaljakat. Válassza a Barázdamélység hozzáadása gombot, kattintson a megfelelő kék vonal közelébe, és írja be a mért mélységet milliméterben. Ismételje meg a többi mérési helyen. A megjelölt szakaszok láthatók maradnak. A mélységet a szakasz fölé vitt mutatóval olvashatja le. Hibás adat törléséhez kattintson jobb gombbal a jelölésre és válassza a törlést. Az Esc billentyűvel fejezheti be.

A barázdaelemzés statisztikájában a mintaadatok és a beállítások után a barázdák, ormók, mélységadatok, oldalfelületek és ökológiai mutatók következnek. Összehasonlítás előtt ellenőrizze a megmért hosszt és a kizárt adatok számát. A többletfelület becsléséhez oldalakra és mélységadatokra is szükség van.

## 8. A kéreg felszínén látható képletek számlálása és mérése

Töltsön be egy ismert szélességű rektifikált képet. Nyissa meg a 4/b. Mintázatelemzés részt, hagyja a Vizsgálati terület mezőt a Mikrokvadrát értéken, és indítsa el a mintázatelemzést. Ehhez nem kell elvégeznie a 4/a lépést, és nem szükséges előre példákat jelölnie.

Kombinált kéregnél a korábbi mintázat a barázdák kialakulása után is látható. A cikk ide sorolja a kettős kérget is, amikor a törzs töve és felsőbb része eltér. A két zónát külön fényképezze. A fiatalabb kéreg mintázata gyakran az ormón marad meg. A keresési területet a tényleges felszín alapján válassza ki.

![Időskori kérgek. A D és E példa kombinált kérget mutat. Zoltán és Korda (2025), 5. ábra, CC BY 4.0.](../figures/mature-bark.jpg)

Töltsön be egy kombinált mintát és futtassa a 4/a elemzést. Hasonlítsa össze a piros barázdákat, a rózsaszín oldalakat és a zöld ormókat a fotóval. Válassza a Tovább a 4/b lépésre gombot. A minta alapján javasolt terület és képlettípus az indítás előtt módosítható.

A Betula pendula és az Ulmus pumila képén próbálja ki a Vörösesbarna (kombinált kéreg) tónust az oldalak elemzésével. A nyíren ellenőrizze, hogy a sötétszürke oldalak a felső szélen is elkülönülnek-e a fehér felülettől. Válassza a Csak az ormók területet, és keressen keresztirányú paraszemölcsöket. A szilen figyeljen a paraszemölcsökre emlékeztető vékony hosszanti hasadásokra.

A Broussonetia papyrifera képén ugyanezt a tónust próbálja ki az oldalak elemzése nélkül. Válassza a Csak a barázdák és a Vörösesbarna paraszemölcsök beállítást. Így ellenőrizhető az a feltevés, hogy ezen a képen a képletek a barázdált részekre esnek. A tanulmány ennél a fajnál mintázott sima kérget is leír. Minden egyed besorolását külön ellenőrizze.

A Vizsgált terület réteggel ellenőrizze a mintaterületet. Csak a kiválasztott osztályba és a margón belülre eső középpontok számítanak. A borításhoz a körvonalak területének ide eső részét vesszük figyelembe. A csonka körvonalak kimaradnak az alakátlagokból. A sűrűség a kiválasztott területre vonatkozik. Összehasonlításhoz jegyezze fel a választást. Területváltás előtt mentsen külön .bark fájlt.

A program ismétlődő színfoltokat, mintázott felületű képleteket, hosszú keresztirányú képleteket vagy helyi fényességkülönbségeket keres. Az alkalmazott módszert a Statisztika részben találja. Hasonlítsa össze a sárga körvonalakat a kéreggel, különösen az összeérő képleteknél és a kép szélein. Az automatikus eredmények azonnal megtekinthetők és menthetők. Telefonon az Eredmények lapon találja a statisztikát.

A darabszámba azok a képletek kerülnek be, amelyek középpontja a számlálókereten belül van. A sűrűség az egységnyi területre, például 100 cm²-re jutó darabszám. A borítás megmutatja, hogy a keret területének hány százalékát fedik le a körberajzolt képletek. A kép szélén levágott képlet beleszámíthat a darabszámba, látható része pedig a borításba. A méret és az alak összesítésében csak teljes körvonalak szerepelnek. A keresztirányú képlet a törzsre merőlegesen, a tengelyirányú a törzs mentén, a ferde pedig e két irány között helyezkedik el.

A Nézet és rétegek az aktuális elemzés rétegeit mutatja. Ha mindkét elemzés elkészült, itt válthat a 4/a és a 4/b nézet között. Az észlelt és a hozzáadott képletek, a sorszámok és az elvetett képletek külön kapcsolhatók. A Vizsgált terület megmutatja a mintavétel határait. A láthatóság nem befolyásolja a mérést. Egyetlen fényképből nem állapítható meg, hogy egy sor körbeéri-e a törzset.

## 9. A mintázatok ellenőrzése és javítása

A sárga körvonalak az észlelt képleteket jelölik. Ezeket a program automatikusan beszámítja, de az Ellenőrzés során módosíthatja őket. Minták összehasonlítása előtt keressen kimaradt képleteket és tévesen megjelölt árnyékokat. Döntse el, hogyan számolja az összeérő párokat, és minden mintán ugyanazt a szabályt kövesse. Ha a program eléri az 1000 képletes korlátot, a sűrűség értékelése előtt szűkítse a keresést, vagy vágja körbe a mintát.

A keresés után válassza az Ellenőrzés gombot. A foltvizsgáló is bekapcsol. Vigye a mutatót egy képlet fölé vagy érintse meg a képletet a sorszám, az alak és a méret megtekintéséhez. Az eszköztár foltvizsgáló ikonjával ellenőrzés közben ki- és bekapcsolhatja a mérési feliratot. Ha mindkét elemzés elkészült, a képleteken kívüli pontra kattintva az ottani barázdát, ormót vagy oldalfelületet is megvizsgálhatja.

A keresés után a felső sáv Foltvizsgáló ikonjával közvetlenül is megnyithatja az ellenőrzést.

Az Elfogadás hatására a valódi találat türkiz színűre vált. Az Elvetés kizárja a téves találatot. A Következő gombbal továbbléphet. A Mindet elfogadja gomb megerősítés után minden függőben lévő találatot elfogad. Előtte nézze át a teljes képet. A Kész gombbal zárhatja le az ellenőrzést.

A képlet típusát és alakját külön ellenőrizze. A rombusz például a körvonalat írja le. Annak eldöntéséhez, hogy a képlet paraszemölcs-e, szükség lehet terepi ellenőrzésre. A szemből készített fényképen a dudor vetülete látszik, magassága ebből nem állapítható meg.

A Körvonal szerkesztése vagy törlés részben az Újrarajzolás gombbal javíthatja a pontatlan körvonalat. Ha egy körvonal két képletet fog közre, válassza a Szétvágás gombot, és két ponttal jelölje ki a köztük húzódó választóvonalat. Az Egyesítés gomb után jelölje ki a második képletet is. Ellenőrizze az új körvonalat, mert az a két rész közötti területet is magában foglalja.

Az Ellenőrzés során a Középpont eszközzel egy érintéssel rögzítheti a kimaradt képlet helyét és beleszámíthatja a darabszámba. Ha a méretét és az alakját is mérné, válassza a Körberajzolás gombot. Jelöljön ki sorban legalább három pontot a határ mentén, majd válassza a Körvonal lezárása gombot. A kettős számlálás elkerülésére képletenként egy eszközt használjon. Akkor is hozzáadhat képletet, ha a keresés nem talált egyet sem.

Új kereséskor a felvett középpont megtartja azonosítóját és a Hozzáadott képletek között marad. Ha a kereső megfelelő körvonalat talál körülötte, a pont annak területi súlypontjába kerül. Egyébként méret nélküli megfigyelés marad. Saját körvonalat az újrarajzolással adhat meg.

A Speciális beállítások részt csak akkor nyissa meg, ha változtatni szeretne a keresésen vagy a mérésen.

Az Érzékenység alapértéke 50. Halvány képleteknél próbálja növelni, ha pedig a keresés árnyékokat is megjelöl, csökkentse. A Vizsgált képlet és a Kontraszt mezővel a képletek típusa és világossága szerint szűkítheti a keresést. Az alapértelmezett hossztartomány 0,8–80 mm. Ha apró vagy hosszú képletek maradnak ki, ellenőrizze ezeket a határokat.

A Törzs dőlése adja meg az irányok és a sorok mérésének viszonyítási alapját. Függőleges törzsnél hagyja 0°-on. Ha a törzs teteje 10°-kal jobbra dől, írjon be 10-et. Ugyanekkora balra dőlésnél −10-et adjon meg. A metaadatok között megadott égtáj azt jelzi, a fa melyik oldaláról készült a felvétel.

A Számlálókeret margója alaphelyzetben 0 mm, így a teljes kép számít. Az 5 mm-es margó mind a négy széltől 5 mm-rel beljebb helyezi a keretet. Egy 10 × 10 cm-es képen így 9 × 9 cm-es terület marad. A sűrűség erre a kisebb területre vonatkozik. A dőlés vagy a margó módosításával a mérések azonnal frissülnek.

Az Ellenőrzött példák használata lehetőség bekapcsolásával a program ugyanazon kép újabb keresésekor előnyben részesíti az elfogadott képletekhez hasonlókat, és ritkábban javasol az elvetettekhez hasonlókat. Ellenőrzött példák nélkül a kapcsoló nem befolyásolja az eredményt. A keresés beállításainak módosítása után indítsa újra a mintázatelemzést. Az új javaslatok a függőben lévő találatokat váltják fel. Az elfogadott és elvetett bejegyzések megmaradnak.

Az elvetett találat ellenpéldaként megmarad. A Nézet és rétegek részben az Elvetve bekapcsolásával ismét megtekintheti. A Törlés eltávolítja a bejegyzést, a Visszavonás az előző módosítást vonja vissza. A Mintázatok törlése eltávolítja a mintázatelemzés adatait, a barázdaelemzés eredményei megmaradnak. Törlés vagy új módszer kipróbálása előtt mentse el a munkamenetet.

## 10. Mentés és újrakezdés

A .bark munkamenet megőrzi a képet, a léptéket, a beállításokat és mindkét elemzés eredményeit, így az osztályok térképét, a képletek körvonalait és az ellenőrzés során hozott döntéseket is. Megnyitáskor a program ezekből újraszámítja a mintázat mutatóit. A korábbi, mintázati összesítést még nem tartalmazó munkamenetek is megnyithatók. Az eredeti fényképet külön őrizze meg. A vászon PNG-ként mentése az aktuális nézetet, keretet és bekapcsolt rétegeket rögzíti.

A CSV exportálása mintánként egy sort ment. A 4/a után a barázdaelemzés, a 4/b után a mintázatelemzés oszlopait tartalmazza. Ha mindkettőt elvégezte, mindkét eredmény ugyanabba a sorba kerül. A rétegek láthatósága nem módosítja az exportot. A CSV összefűzése az összeillő fájlokat egyesíti, és üresen hagyja a hiányzó mezőket.

A mintázat oszlopai közé tartozik a vizsgált terület, a keresés beállításai, a darabszám, a borítás és az alak szerinti eloszlás. A Pattern_count az elfogadott és függőben lévő, a Pattern_reviewed_count csak az elfogadott képleteket számolja a kereten belül. Az egyedi körvonalak és döntések megőrzéséhez mentse a .bark munkamenetet. Az üres mező különbözik a mért nullától.

A kép törlése kiüríti a munkaterületet. Törlés, képcsere vagy a lap bezárása előtt mentsen.

## 11. Több kép tömbösített elemzése

Azonos valós szélességű, már rektifikált képeket használjon. A fájlnevek kiterjesztés nélkül is legyenek egyediek. Nyissa meg a mappát tömbösített elemzéshez, vagy jelöljön ki több képet. Írja be a közös szélességet, ellenőrizze az előnézetet, majd válasszon a Tömbösített elemzés lehetőségei közül.

A 4/a. Barázdaelemzés minden képen a kiválasztott barázdatónust, küszöbértékeket és az oldalelemzés beállítását használja.

A 4/b. Mintázatelemzés minden képen a mikrokvadrát képleteit keresi. Indítás előtt igény szerint módosíthatja a Speciális beállításokat. Ehhez az elemzéshez nem kell barázdatónust választani.

A 4/a + 4/b mód minden fényképen először elvégzi az osztályozást. A Mikrokvadrát, Csak az ormók vagy Csak a barázdák közül választhat. Az eredmény mindig az adott kép maszkját használja. Ha a margón belül üres a kiválasztott terület, a kép a nem mentett fájlok közé kerül, a feldolgozás folytatódik. Az eltérő tónust vagy képlettípust igénylő képeket külön csoportban elemezze.

A beállítások alatt válassza a Tömbösített elemzés indítása gombot. Minden képhez egy .bark munkamenet és egyetlen adatsort tartalmazó CSV készül. A képletek ellenőrzéséhez vagy módosításához nyissa meg a kép .bark fájlját, és válassza az Ellenőrzés lehetőséget. Az egyik képen hozott döntések nem befolyásolják más képek elemzését. Az egyedi vágást a tömbösített elemzés előtt végezze el, a mintaadatokat pedig a mentett munkamenetekben adja meg.

Ha a böngésző engedi a mappa használatát, a képek mellé kerül a .bark és a CSV fájl. Meglévő fájlpároknál dönthet a kihagyásról vagy az újrafeldolgozásról. A .bark.pending fájl megszakadt mentést jelez. A hiányos fájlpár felülírása előtt ellenőrizze a meglévő eredményeket. Fájlkijelölés esetén mentsen el minden letöltött ZIP-fájlt. Nagy kötegnél a program a letöltések között szünetet tart. A szünetben az elkészült eredményeket is letöltheti. Leállításkor az aktuális kép még elkészül. Folytatáskor az aktuális beállítások vonatkoznak a hátralévő képekre. Mentésig ne zárja be a lapot. Nézze át az összesítés figyelmeztetéseit és a sikertelen fájlokat.

## 12. Nyelv, súgó és kapcsolat

Magyar nyelvű böngészőben az alkalmazás magyarul indul. Az EN és HU gombbal válthat nyelvet. A Súgó ezt a kézikönyvet, a könyv ikon a műszaki leírást nyitja meg. A menüből fejezetet választhat. A lejátszás ikon vezetett bemutatót indít. Az Információ a verziót, a szerzőt és az elérhetőséget mutatja. A hivatkozás gombbal kimásolhatja a szoftver adatait. Bezáráshoz használja a Bezárás gombot, az Esc billentyűt vagy kattintson az ablakon kívülre.

A tanulmány 115 közép-európai fásszárú taxon vesszőjének, fiatal és érett kérgének bélyegeit ismerteti. Határozókulcsai a megfigyelt bélyegeket kombinálják. Az alkalmazás egy fénykép kiválasztott jellegeit méri. Fajhatározás előtt ellenőrizze a fejlődési állapotot, a termőhelyet és a további terepi bélyegeket. A cikk ábráinak licence https://creativecommons.org/licenses/by/4.0/

Zoltán, L. & Korda, M. (2025). A Novel System for the Characterization of Bark Macroscopic Morphology for Central European Woody Species. Forests 16(10), 1586. https://doi.org/10.3390/f16101586

Zoltán L., Szarvas G. (2027): Bark microquadrat analyzer 1.0.

A felső sáv bogár ikonjával megnyithatja az alapértelmezett levelezőprogramot. Írja le, milyen lépések után mit tapasztalt. Ha van megnyitott kép, az elemzőben válassza a .bark letöltése gombot, majd csatolja a fájlt a levélhez. A fájl tartalmazza a képet, a méréseket, a metaadatokat és a megjegyzéseket. Küldés előtt ellenőrizze őket. Melléklet nélkül is elküldheti a hibajelentést.
