# A3 · Immersive Navigation

Die stellare Sonnenumgebung und das heliozentrische 3D-Sonnensystem teilen weiterhin die Kamerabefehle aus [A2](NAVIGATION-FOUNDATION.md). Zielauswahl, Modellzeit, Kamera-Rücksprung und Szeneneinheiten bleiben getrennt. Das folgt der A1-Entscheidung, dieselbe Navigation an unterschiedlichen Maßstäben zu erproben, bevor größere Szenen hinzukommen. Ausgangspunkt ist [der veröffentlichte A2-Stand](https://github.com/phoscore/entrolab/pull/61#issuecomment-7396102849).

## Bedienung

| Aktion | Orbit | Freiflug |
| --- | --- | --- |
| Ein Finger auf der Karte | Um das Orbit-Zentrum drehen | Die Blickrichtung ändern. Kleine Bewegungen sind gedämpft, größere drehen schneller. |
| Zwei Finger auf der Karte | Betrachtungsabstand zum Orbit-Zentrum ändern | Finger auseinander: entlang der Blickrichtung vorwärts. Finger zusammen: rückwärts. |
| Richtungstaste halten und Karte ziehen | | Flug und Umsehen gleichzeitig. Alle sechs Richtungen sind unter **Flugsteuerung** erreichbar. |
| Tastatur mit Kartenfokus | Pfeile, Plus/Minus, Pos1 | Pfeile zum Umsehen. WASD und Q/E zum Fliegen. Umschalt verfeinert die Blickschritte. |

Im Freiflug bewegt Pinch den virtuellen Beobachter entlang seiner Blickrichtung. Das Sichtfeld bleibt gleich. Die Bewegung folgt dem Verhältnis der Fingerabstände und skaliert mit der vorhandenen szenenabhängigen Kameratiefe. Ein kurzes Zeitbudget begrenzt die Bewegung bei großen oder dicht aufeinanderfolgenden Ereignissen. Der Tempo-Regler bleibt für gehaltene Flugrichtungen zuständig und zeigt die Rate pro realer Sekunde. Die A2-Standardrate und die Feinschritte bleiben erhalten. Ein zweiter Finger auf der Karte startet den Pinch ohne Bewegung und löst eventuell gehaltene Flugrichtungen. Ein Finger auf einer Richtungstaste und einer auf der Karte bleiben zwei getrennte Eingaben. Nach Abbruch, Fokusverlust oder Loslassen läuft keine Eingabe nach. Der Kartenbereich verarbeitet seine eigenen Gesten. Außerhalb der Karte bleibt Browser-Zoom möglich.

**Vollbild** nutzt den sichtbaren Viewport ohne erzwungene Rotation. Der Browser erhält zuerst eine modale Kartenansicht und versucht dann natives Vollbild, sofern verfügbar. Bei abgewiesener Anfrage bleibt die modale Ansicht nutzbar. Kameramodus und Pose, Ziel, Vergleich und Modellzeit bleiben beim Wechsel erhalten. Im stellaren Orbit bleibt dazu auch der physische Blickabstand beim Resize stabil. Die Übersicht passt den Abstand bei Bedarf neu ans Format an.

Im Vollbild bleiben Modus, Navigation, Beenden sowie Abstand und Ziel neben der Karte sichtbar. Das Menü enthält die Originalelemente für Auswahl, Zum Objekt, Kamera zurück, Übersicht, Orbit-Abstand und Flugsteuerung. Die übrigen Mess- und Zeitbedienelemente stehen im normalen Layout. Eine separate Joystick-Fläche würde Platz auf der Karte dauerhaft binden. Pinch und die aufklappbaren Tasten decken die Richtungen ab. Es gibt je Ansicht nur noch einen **Stopp**. Er beendet Eingaben und im Sonnensystem auch das aktive Folgen. **Beenden** oder Escape im Vollbild geben den Fokus an den Vollbildknopf zurück. Im normalen Layout behält Escape sein A2-Verhalten.

## Prüfung und Grenzen

Die Browserregressionen liegen in [navigation-browser.test.mjs](../../tests/navigation-browser.test.mjs). Sie prüfen beide Ansichten in Deutsch und Englisch, 320 × 700, 390 × 640 und 1440 × 900 CSS-Pixel sowie die beiden gedrehten Mobilprofile. Der Test für natives Chromium-Vollbild prüft auch das externe Verlassen. Der Fallback läuft mit abgewiesener oder deaktivierter Fullscreen API. Die Tests verwenden Chromium-Tastatur- und emulierte Touch-Eingaben. Auf physischen Geräten bleiben Tippkomfort, Browserleisten, Safe Areas, native Vollbildoptionen je Plattform und die bevorzugte Empfindlichkeit zu prüfen.

Für die praktische Abnahme empfiehlt sich zuerst ein nahes und ein fernes Ziel in beiden Ansichten. Im Hoch- und Querformat mit kleinen und großen Pinch-Bewegungen annähern und zurückziehen, bei einer Bewegung einen Finger abheben, dann mit einem Finger weiter umsehen. Anschließend eine Seitwärtsrichtung halten und zugleich die Karte ziehen. Mit laufender Solarzeit ein- und aussteigen sowie bei aktivem Folgen **Stopp** ausprobieren. So lässt sich entscheiden, ob die Steuerung für die nächste Explorer-Ebene taugt.

## Vorher und nachher · 390 × 640 CSS-Pixel

Die Freiflug-Ansichten starten am jeweiligen Sonnen-Überblick. Die Bilder zeigen jeweils die normale A2-Ansicht, die normale A3-Ansicht mit eingeklappter Flugsteuerung und den A3-Fallback im Vollbild.

| Ansicht | A2 · normal | A3 · normal | A3 · Vollbild |
| --- | --- | --- | --- |
| Sonnensystem | ![Sonnensystem A2](qa/solar-a2-inline.webp) | ![Sonnensystem A3 normal](qa/solar-a3-inline.webp) | ![Sonnensystem A3 Vollbild](qa/solar-a3-immersive.webp) |
| Sonnenumgebung | ![Sonnenumgebung A2](qa/neighborhood-a2-inline.webp) | ![Sonnenumgebung A3 normal](qa/neighborhood-a3-inline.webp) | ![Sonnenumgebung A3 Vollbild](qa/neighborhood-a3-immersive.webp) |

## Performance

Gleicher Linux-Runner und Chromium 151.0.7922.34, vier A2/A3-Paare pro Szene und Profil in wechselnder Reihenfolge. Je Probe 24 Aufwärm- und 96 Messschritte. Die Karte lag regulär bei y ≈ 135 CSS-Pixeln. Abwechselnde Blickschritte per Tastatur im Freiflug hielten Startposition, Canvas-Abmessungen sowie Kandidaten- und Markerzahlen paarweise gleich. Für das mobile Profil galten DPR 2 und 4× CPU-Drosselung. Die Tabelle zeigt Mediane der vier jeweiligen Perzentile in Millisekunden. Vollbild ist eine Einzelprobe mit größerem Canvas bei A3 und deshalb separat ausgewiesen.

| Profil / Szene | Draw-p50 A2 → A3 | Draw-p95 A2 → A3 | Getakteter Bildabstand p95 A2 → A3 | Eingabe bis Draw p95 A2 → A3 | A3 Vollbild: Draw / Eingabe p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1440 × 900 · Solar | 1,85 → 1,80 | 2,85 → 2,95 | 33,40 → 33,40 | 19,60 → 20,10 | 4,50 / 21,30 |
| 1440 × 900 · Stellar | 4,85 → 4,90 | 8,15 → 7,30 | 33,40 → 33,40 | 23,50 → 22,90 | 11,60 / 30,50 |
| 390 × 640 · Solar | 8,00 → 7,50 | 13,35 → 10,95 | 50,10 → 50,10 | 25,60 → 25,15 | 9,60 / 24,90 |
| 390 × 640 · Stellar | 15,00 → 14,95 | 28,30 → 24,25 | 75,00 → 66,70 | 42,30 → 37,85 | 29,30 / 37,00 |

Die normale Kartenfläche bleibt in allen vier Stichproben innerhalb des relativen A1-Richtwerts von +10 % für Draw-p95. Im kurzen stellaren Profil lagen die vier Paare bei 25,9 → 23,2, 30,7 → 25,1, 37,6 → 38,0 und 23,5 → 23,4 ms. Die frühere A2-Auffälligkeit ist in dieser Reihe nicht erneut aufgetreten. Es gibt weiterhin deutliche Unterschiede zwischen den Runden. Die Reaktionswerte liegen unter den A1-Zielen von 50 ms am Desktop und 120 ms im Mobilprofil. Der getaktete Abstand ist keine gemessene dauerhafte Bildrate. Die Messung endet beim ersten beobachteten Draw und erfasst keine Displaylatenz. Computer und Browserkonfiguration entsprechen keiner physischen Smartphone-Abnahme. [Messwerte pro Probe](qa/immersive-performance.json)
