# Bark Microquadrat Analyzer – webes prototípus

Ez az első technikai prototípus a Python/Tkinter v37 böngészős változatához.

## Mit tud ez a verzió?
- helyi képfájl betöltése (nincs szerverre feltöltés),
- Canvas-alapú képmegjelenítés,
- nagyítás egérgörgővel és mozgatás húzással,
- OpenCV.js/WebAssembly betöltésének ellenőrzése,
- szürkeárnyalatos és küszöbölési próbaművelet,
- PNG előnézet mentése.

## Mi nincs még benne?
A v37 teljes fissure/spine detektálása, a manuális szerkesztőeszközök, kalibráció, crop/rectification, ökológiai indexek, CSV export és `.bark` munkamenetek. Ezeket a következő lépésekben kell átültetni és a Python v37 kimeneteivel összehasonlítani. Ez a prototípus önmagában nem használható tudományos mérésre.

## Helyi teszt
A `index.html` közvetlenül is megnyitható modern böngészőben. Az OpenCV.js a hivatalos OpenCV dokumentációs tárhelyéről töltődik be, ezért az első teszthez internetkapcsolat kell.

## GitHub Pages telepítés
1. Hozz létre egy új, nyilvános GitHub repositoryt.
2. Töltsd fel az `index.html` és `README.md` fájlokat a repository gyökérkönyvtárába.
3. A repositoryban nyisd meg: **Settings → Pages**.
4. A **Build and deployment** résznél válaszd a **Deploy from a branch** lehetőséget.
5. Branch: `main`; Folder: `/ (root)`; majd **Save**.
6. Várj 1–3 percet. A Pages oldalon megjelenik a publikus webcím.

A GitHub Pages csak a statikus alkalmazásfájlokat tárolja. A kiválasztott képeket és a képfeldolgozást nem küldi a GitHubra.
