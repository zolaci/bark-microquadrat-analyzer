# Bark Microquadrat Analyzer · Felhasználói kézikönyv

A mikro­kvadrát a kéreg egy kisméretű, ismert méretű mintaterülete. A fényképen elkülöníthetők a repedések, a kiemelkedő gerincek és a lejtős oldalak. A mélységtől függő mutatókhoz a fán végzett mérések is szükségesek.

## 1. Próbálja ki egy példán

Válassza a felső sáv lejátszás ikonját. Mindkét bemutató külön mintaképpel indul. Kövesse a kiemelt vezérlőket és a felső sáv útmutatását. A × gombbal feldolgozás közben is bármikor visszatérhet a saját munkájához.

A Rektifikáció terepi felvétellel indul. Kövesse a világító köröket mindkét vonalzón balról jobbra. Fejezze be a rajzolást, hasonlítsa össze a felismert jeleket a mércével, majd alkalmazza az ellenőrzött jeleket. Kalibráljon a 0 és 10 cm-es jel között. Egyenesítse ki a képet, majd a javasolt margók levágásával távolítsa el a vonalzókat.

Az Elemzés 10 cm széles, rektifikált mintával indul. Válassza a sötét tónust, kapcsolja be az oldalak elemzését és indítsa el a feldolgozást. Jelenítse meg a csomópontokat, vizsgáljon meg egy színes foltot, majd hasonlítsa össze a méreteit a teljes minta statisztikájával.

A GitHub példái között egy mentett eredményt is kipróbálhat.

A Kép betöltése részben válassza a Megnyitás a GitHubról gombot. A test_images mappából lépjen a szülőmappába, majd nyissa meg a tests / v53 / geometry.bark fájlt. A példában már van lépték, színes réteg és mélységadat. Válassza a szaggatott körvonalú folt ikonját. Mozgassa a mutatót a színes sávokon, majd kattintson az egyikre a méreteiért. Az Esc billentyűvel léphet ki.

Saját méréshez olyan fényképet használjon, amelyen nincsenek hozzáadott körvonalak vagy színes jelölések. Másik fájl megnyitása előtt mentse munkáját.

## 2. Kép vagy munkamenet megnyitása

Két vonalzót tartalmazó terepi felvételhez kattintson a Kép betöltése gombra, vagy húzza a fájlt a vászonra. Ha a fénykép már rektifikált, vagyis a perspektivikus torzítást már javították, válassza a Rektifikált kép betöltése lehetőséget. Adja meg a teljes kép valós szélességét centiméterben. Ha a két széle között 10 cm a távolság, írjon be 10-et. A vonalzós lépés kimarad.

A .bark munkamenet megnyitásakor visszakapja a munkaképet és a mentett eredményeket. A fájlt a vászonra is húzhatja. A GitHubról a main ág mappái érhetők el. A test_images mappában és almappáiban a kiterjesztés előtt _overlay végződésű képek rektifikált, 10 cm széles mintaként nyílnak meg. A többi felvételen a keret is látszik, ezek lépték nélkül nyílnak meg. Más mappában ismert szélességű, javított fénykép kiválasztása előtt jelölje be a rektifikált kép lehetőségét. A mentett munkamenet a saját léptékével nyílik meg.

A helyi képek a böngészőben maradnak. A GitHub megnyitásakor a program lekéri a fájllistát és letölti a kiválasztott fájlt. Ha a lista nem érhető el, a kiadáshoz mellékelt példák közül választhat.

Használható formátumok a PNG, JPEG, JFIF, TIFF, BMP, GIF, WebP, AVIF, HEIC és HEIF. Állóképpel dolgozzon. Többoldalas TIFF esetén az első oldal nyílik meg. Ha egy telefonos kép nem nyílik meg, mentse az eredetit teljes méretű PNG-ként. Ellenőrizze a kép tájolását.

## 3. Tájékozódás a képernyőn

Telefonon a Lépések lapon töltheti be a képet, módosíthatja a beállításokat, indíthatja el a méréseket és az elemzést. A Kép lapon látható a fénykép, az Eredmények lapon pedig a feldolgozás állapota, a rétegek, az export és a statisztika. A lapok között az alsó gombokkal válthat. A szélesebb nézethez fordítsa el a telefont.

Két ujjal nagyíthat vagy kicsinyíthet, egy ujjal mozgathatja a képet. Vágáskor és a Terület nagyítása eszközzel húzással jelölje ki a téglalapot. A Teljes kép gombbal visszaállíthatja a nézetet. Koppintson egy pontra a koordináták, egy csomópontra a címke vagy egy mérésre a mélység megjelenítéséhez. Az adat elrejtéséhez koppintson máshová, törléséhez válassza a Mérés törlése gombot. A foltvizsgálóban koppintson egy foltra a kiemeléshez és a méretek megtekintéséhez.

Kattintás helyett koppintson a képernyőre. A vonalzó rajzolását a Vonalzó kész gombbal fejezze be. Szerkesztéskor a vonalzóra koppintva új pontot vehet fel. A Ponttörlés bekapcsolása után koppintson a törlendő pontokra. Az eszközt a Kész vagy a Mégse gombbal zárhatja be.

A szakaszok a fejlécükre kattintva nyithatók és csukhatók. A Rendszer és feldolgozás rész mutatja az állapotot, a következő lépést, az utolsó eseményt és a mutató helyét. Kalibrálás után az X jobbra, az Y lefelé nő a bal felső saroktól, centiméterben. Lépték nélkül és a képen kívül kötőjelek látszanak. Sikertelen induláskor próbálja újra.

Ha nincs kiválasztott eszköz, a bal egérgombbal húzhatja a képet. A középső gombbal is mozgathatja. Húzza a görgetősáv csúszkáját, vagy kattintson mellé egy oldalnyi elmozduláshoz. A görgő a mutató körül nagyít és kicsinyít. A két nagyító és a + és − billentyű a képnézet közepén vált egy fokozatot. A Z lenyomása után húzzon téglalapot egy részlet nagyításához. Az R a teljes képet mutatja, az Esc megszakítja az aktuális műveletet. Gépelés után előbb kattintson a vászonra.

## 4. Terepi kép rektifikálása

A Rektifikáció részben kezdje a felső vonalzóval. A vonalzó mentén egymás után kattintva kövesse az ívét is. Jobb kattintással fejezze be. Ellenőrizze, hogy a számozott pontok az osztásjeleken vannak-e. Szükség esetén állítsa az érzékenységet, törölje az aktív vonalzót és rajzolja újra.

Az osztásjelek szerkesztésekor bal kattintással pótolhatja a hiányzó pontot, jobb kattintással törölheti a hibásat. Fejezze be a szerkesztést. A kalibráláshoz kattintson két különböző osztásjelre, majd adja meg távolságukat centiméterben. A 2 és 8 cm-es jel között például 6 cm a távolság. Ugyanabban az irányban haladva ismételje meg az alsó vonalzón. Mindkét kalibrálás után futtassa a rektifikálást. Ellenőrizze a zöld keret beosztását.

Már javított képen a képszélességet külön is megadhatja. A lépték utólagos módosítása jóváhagyás után törli az eredményeket. Előtte mentsen munkamenetet.

## 5. Kivágás és mintaadatok

A Vágás részben rajzoljon téglalapot a megtartandó kéreg köré, vagy adja meg a felső és alsó margót milliméterben, majd alkalmazza a vágást. Az utolsó vágás visszavonható. Hagyja ki a vonalzókat, feliratokat és a hátteret. A vágást a mérés előtt végezze el, mert a kép módosítása törli az eredményeket.

A további adatoknál adja meg a minta azonosítóját, a fajt, a törzskerületet, a mellmagassági átmérőt (DBH), a kéregvastagságot, a tájolást és a megjegyzéseket. Kövesse a mezők mértékegységeit. Régebbi munkamenetnél ellenőrizze a tájolást.

## 6. Elemzés és ellenőrzés

A Kvantitatív elemzés részben válassza ki a repedések tónusát. A lehetőségek a Sötét, Vörösesbarna, Vegyes és Világos. A Vegyes egyszerre keresi a sötét és vörösesbarna repedéseket. Induljon az alapértékekkel. A nagyobb szerkezeti kernel elsimítja a kis sötét részleteket. A minimális repedésterület növelésével az apró foltokat, a minimális gerinchossz növelésével a rövid középvonalakat szűrheti ki. Ha valódi részletek vesznek el, csökkentse a küszöböt.

Az oldalak elemzésével elkülönítheti az oldalakat a gerincektől és becsülheti a felszínt. Indítsa el az elemzést. Újabb futtatás előtt mentsen, mert az új eredmények felváltják a korábbi méréseket. A csúszkák módosítása a következő futtatáskor érvényesül. A statisztika és az eredményfájlok a befejezett elemzés beállításait mutatják.

Vesse össze a színeket a kéreggel. Ha nincs találat, ellenőrizze a tónust és a kivágást. Gyenge kontraszt, az egész képet kitöltő repedésmaszk vagy hiányos eredmény esetén ellenőrizze a felvételt, a megvilágítást és a léptéket. Az N/A és az üres cella hiányzó értéket jelöl. Ezt különítse el a nullától.

## 7. Rétegek és foltok vizsgálata

A Nézet és rétegek részben kapcsolhatók a piros repedések, zöld gerincek, rózsaszín oldalak, kék repedés-középvonalak és narancssárga gerincvonalak. Az összes réteget együtt is megjelenítheti vagy elrejtheti. Kapcsolja be a V / X szakaszokat az elágazások és kereszteződések megtekintéséhez. Az azonosításhoz vigye a mutatót egy csomópont közelébe.

A Folt-vizsgálóval a mutató alatti összefüggő folt és a hozzá tartozó középvonal kiemelkedik. Kattintással láthatja a típust, sorszámot, területet, szélességet és hosszt. Az oldalak méretei a foltot legszorosabban befoglaló téglalapra vonatkoznak. A mutató elmozdításakor a kiemelés eltűnik. Kilépéshez kattintson ismét az ikonra vagy nyomja meg az Esc billentyűt.

## 8. Terepen mért mélységek

Jelenítse meg a kék középvonalakat. Válassza a repedésmélység hozzáadását, kattintson a megfelelő kék vonal közelébe, és írja be a mért mélységet milliméterben. Ismételje meg a többi mérési helyen. A megjelölt szakaszok láthatók maradnak. A mélységet a szakasz fölé vitt mutatóval olvashatja le. Hibás adat törléséhez kattintson jobb gombbal a jelölésre és válassza a törlést. Az Esc billentyűvel fejezheti be.

A statisztikában a mintát és a beállításokat a repedések, gerincek, mélységadatok, oldalfelületek, végül az ökológiai mutatók követik. Összehasonlítás előtt ellenőrizze a megmért hosszt és a kizárt adatok számát. A többletfelület becsléséhez oldalakra és mélységadatokra is szükség van.

## 9. Mentés és újrakezdés

A .bark munkamenetet később folytathatja. Az eredeti fényképet külön őrizze meg. A CSV exportálása egy táblázatsort ment. A CSV összefűzése azonos oszlopkészletű fájlokat egyesít. Hiba esetén ellenőrizze a fejléceket. A vászon PNG-ként mentése az aktuális nézetet, keretet és bekapcsolt rétegeket rögzíti. A lebegő feliratok eltűnnek, ha elmozdítja a mutatót.

A rétegek és maszkok törlése után ugyanazt a képet újra elemezheti. A kép törlése kiüríti a munkaterületet. Törlés, képcsere vagy a lap bezárása előtt mentsen.

## 10. Kötegelt feldolgozás

Azonos valós szélességű, már rektifikált képeket használjon. A fájlnevek kiterjesztés nélkül is legyenek egyediek. Nyissa meg a mappát kötegelt elemzéshez, vagy jelöljön ki több képet. Írja be a közös szélességet, ellenőrizze az előnézetet, állítsa be a tónust, a küszöböket és az oldalak elemzését, majd indítsa a feldolgozást.

Ha a böngésző engedi a mappa használatát, a képek mellé kerül a .bark és a CSV fájl. Meglévő fájlpároknál dönthet a kihagyásról vagy az újrafeldolgozásról. Fájlkijelölés esetén a végén egy ZIP fájl töltődik le. Leállításkor az aktuális kép még elkészül. Folytatáskor az aktuális beállítások vonatkoznak a hátralévő képekre. Mentésig ne zárja be a lapot. Nézze át az összesítés figyelmeztetéseit és a sikertelen fájlokat.

## 11. Nyelv, súgó és kapcsolat

Az EN és HU gombbal válthat nyelvet. A Súgó ezt a kézikönyvet, a könyv ikon a műszaki leírást nyitja meg. A menüből fejezetet választhat. A lejátszás ikon vezetett bemutatót indít. A boríték megnyitja a levelezőt. Az Információ alatt megtalálható a verzió, a szerző és az elérhetőség. A Hivatkozás ablakban ideiglenes hivatkozást másolhat. Közlés előtt ellenőrizze az adatokat. A dokumentumot a Bezárás gombbal, az Esc billentyűvel vagy az ablakon kívüli kattintással zárhatja be.
