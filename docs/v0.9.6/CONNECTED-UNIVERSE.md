# B1 · Connecting Our Universe

B1 verbindet das lokale 3D-Sonnensystem und die stellare Sonnenumgebung. Die neue Schaltfläche befindet sich neben der Kameranavigation und im Vollbild unter **Navigation**. Der Wechsel zentriert die Sonne mit einer szeneneigenen Kameraposition. **Zur vorherigen 3D-Ansicht** bringt Kamera, Ziel und Bedienzustand der verlassenen Szene zurück. Die 2D-Himmelskarte und das 2D-Sonnensystem bleiben über die vorhandenen Ansichtswechsel erreichbar.

## Bezugsrahmen

| Szene | Koordinaten und Zeit | Ankunft an der Sonne |
| --- | --- | --- |
| Lokales 3D-Sonnensystem | Heliozentrische J2000-Ekliptik, AU, lokale Simulationszeit in TDB | Virtuelle Kamera in 1,5 AU Abstand zum Ursprung |
| Stellare Sonnenumgebung | Galaktische Achsen um den Ursprung des Katalogs, pc, Gaia-DR3-Richtungen zur Referenzepoche J2016.0 und geschätzte Abstände | Virtuelle Kamera in 10 pc Abstand zum Sonnenmarker |

Die Sonne ist eine gemeinsame Zielidentität. Der stellare Sonnenmarker repräsentiert die Solar-System-Umgebung im Katalogursprung. B1 überträgt weder einen zeitabhängigen baryzentrischen Offset noch die Blickrichtung zwischen den Achsensystemen. Es gibt keine gemeinsame Epoche und keine interpolierten Kamerapositionen zwischen den Szenen. Jede Projektion arbeitet weiter mit szenenlokalen Koordinaten und kamera- oder fokusbezogenen Differenzen.

1 AU entspricht exakt 149.597.870,7 km. Der bestehende Konverter verwendet für 1 pc die geometrische Definition 648.000/π AU, entsprechend etwa 3,26156 Lichtjahren bei einem julianischen Jahr von 365,25 Tagen. Die Umrechnung innerhalb einer Szene ändert die Einheit der Anzeige. Die Kameraabstände sind Darstellungsgrößen. Die Inspectorwerte geben modellierte oder geschätzte astronomische Abstände an. Stern- und Planetenmarker können symbolisch vergrößert sein. [Sonnensystemquellen](../v0.9.5/SOURCES.md)

## Ablauf und Zustand

- Ein Klick startet einen direkten Wechsel. Der direkte Schnitt gilt auch bei Reduced Motion und wird weder von Scrollen noch von Pinch ausgelöst. Die Blickrichtung und Kamerageometrie folgen beim Wechsel weiterhin dem Zielraum. Im Ziel bleiben bestehende Auswahl, Einstellungen und Kameramodus erhalten. Die Kameraposition kann über **Kamera zurück** auf die vorherige Pose im Zielraum zurückspringen.
- Die Szenenansichten bleiben einmalig eingehängt. Ein separater Eintrag speichert die zuletzt verlassene räumliche Ebene. Die normale Tabwahl beginnt einen neuen Navigationsweg. Ein Maßstabswechsel stoppt aktive Kameraeingaben. Die zuvor laufende Solarzeit pausiert beim Verlassen nach dem vorhandenen Sichtbarkeitsvertrag. Der angezeigte Zeitpunkt und die eingestellte Rate bleiben erhalten.
- Ein bereits geöffneter Mond-, Voyager-, Heliosphären-, Kleinkörper- oder galaktischer Modus hat beim Rückweg aus der Sonnenumgebung Vorrang. So bleibt sein eigener Zeitbereich erhalten. Diese Ansichten behalten ihre vorhandenen Vollbildgrenzen. Der Wechsel dorthin setzt die Ansicht eingebettet fort.
- Vollbild und Viewport-Fallback nutzen dieselbe Dialogoberfläche. Beim Wechsel der Piloten bleibt die native Vollbildfläche bestehen. Jede Szene bewegt ihre vorhandene Kartenbühne und Bedienelemente hinein und zurück. Escape und Beenden greifen weiter. Der Fokus geht beim Wechsel an die Zielkarte und beim Beenden an den Vollbildknopf der aktuellen Ansicht.
- Die erste stellare Ankunft wartet auf die verifizierten Positionsdaten. Währenddessen bleibt die Quelle sichtbar. Abbruch, Tab- oder Labwechsel verwerfen das offene Ergebnis. Ladefehler lassen den Ausgangszustand stehen und den Wechsel erneut versuchen. Nach dem ersten erfolgreichen Laden bleiben die Positionsdaten im bestehenden Speicher der Szene. Detailanfragen und Animationen der ausgeblendeten Ansicht werden abgebrochen.

## Größere Ebenen

Die beiden Piloten geben dem Explorer ihre Identität, Verfügbarkeit und Ankunft am Referenzobjekt. Eine neue Ebene kann mit eigenem Datenzugriff, eigener Zielauflösung und eigenem Renderer an dieselben Lebenszyklusschritte anschließen. Für einen dritten Raum müssen zuerst sinnvolle Nachbarschaften und Rücksprungregeln festgelegt werden.

| Spätere Ebene | Technische Voraussetzungen |
| --- | --- |
| Milchstraße und Sternhaufen | Katalogidentitäten und Epochen, lokaler Ursprung pro Partition, gemessene Deckung, zuerst dichtebasiertes LOD und danach Einzelquellen |
| Lokale Galaxien und extragalaktische Ansichten | Verifizierte Distanzen je Katalog und Crossmatches, progressive Datenkacheln und Obergrenzen für Requests, Speicher und GPU-Präzision |
| Kosmisches Netz | Dokumentierte Kosmologie und Entfernungsdefinition, etwa mitbewegte Entfernung, getrennt von Leuchtkraftentfernung und Lichtlaufzeit, plus räumliche Aggregation vor dem Laden |

Die Speicher- und Renderbudgets müssen an mobilen Geräten gemessen werden. Eine spätere Szene braucht Source-Provenance, Ladefehlerbehandlung und dokumentierte Gültigkeitsgrenzen für die Positionen. [Katalog-Roadmap](https://github.com/phoscore/entrolab/issues/35) · [Explorer-Orientierung](https://github.com/phoscore/entrolab/issues/20)

## Prüfung

Basis ist der [A3.1-Merge](https://github.com/phoscore/entrolab/pull/63#issuecomment-7450901838) mit `main` bei `3ee2cff15e68bab0e5b014aef4a399801affdf62` und Git-Tree `f99cd0d466be43a281811ca3f0c0af7858f00294`. [A2](NAVIGATION-FOUNDATION.md) · [A3](IMMERSIVE-NAVIGATION.md) · [A3.1](FINAL-NAVIGATION-POLISH.md)

Die Browserfälle schreiben Bilder, Draw-p95 sowie Canvas- und Positionsspeicher nach `browser-results/`. Sie prüfen Deutsch und Englisch bei Desktop und kurzen Mobilprofilen in beiden Ausrichtungen, natives Vollbild, den Fallback, Fokus, Katalogabbruch, wiederholte Wechsel und Simulationszeit. Das Messskript beobachtet 16 Frames nach vier Aufwärm-Frames unter wechselnden Pfeiltasteneingaben. Die beobachtete Eingabezeit enthält mindestens einen Browser-Animationstakt. Die A1-Richtwerte für Draw-p95 und Eingabereaktion sind in der [A3-Performanceprüfung](IMMERSIVE-NAVIGATION.md#performance) dokumentiert. Die B1-Stichprobe misst andere Kamerapositionen und Canvas-Größen. Ein direkter Vergleich der relativen Draw-Budgets erfordert gepaarte Läufe, und physische Geräte und andere Browser sind eine eigene Abnahme.
