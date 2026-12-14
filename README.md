# 🎺 Musiga La Val – Kasse mit Tischservice

Bestell- und Kassensystem für ein Fest mit **Service am Tisch**, ganz ohne Internet.

- Die **Bedienungen** bestellen am eigenen **Handy** (Android oder iPhone) im Browser. Eine App braucht man nicht.
- Ablauf am Handy: **Tisch wählen → Produkte antippen → kassieren (Rückgeld-Rechner) → senden**.
- Die **Station** (Windows-Laptop am Grill) **druckt sofort automatisch** auf die Bondrucker:
  - **Grill-Drucker**: Essen und Süßspeisen
  - **Bar-Drucker**: Getränke und Merchandise
  - **mobiler Drucker der Bedienung** (falls vorhanden): Beleg mit Preisen, Summe und Rückgeld
- Jeder Bon zeigt oben groß **„Tisch 12 · Anna“**, darunter die Artikel nach Kategorie gruppiert.
- Am Laptop sieht man **live**: offene Tische, Druckfehler, Umsatz, **Abrechnung pro Bedienung**, Statistik und **CSV-Export**.

```
 Handy Anna ─┐                      ┌─► Grill-Drucker  (192.168.1.201)
 Handy Lukas ─┼── WLAN ──► Laptop ──┼─► Bar-Drucker    (192.168.1.202)
 Handy Maria ─┘   (Router) (Station)└─► Gürtel-Drucker der Bedienungen (192.168.1.211 …)
```

---

## Inhalt

1. [Was man braucht](#1-was-man-braucht)
2. [Einmalige Einrichtung (vor dem Fest)](#2-einmalige-einrichtung-vor-dem-fest)
3. [Ablauf am Festtag (Checkliste)](#3-ablauf-am-festtag-checkliste)
4. [Kurzanleitung für die Bedienungen](#4-kurzanleitung-für-die-bedienungen)
5. [Die Station am Laptop](#5-die-station-am-laptop)
6. [Abrechnung am Ende](#6-abrechnung-am-ende)
7. [Häufige Probleme](#7-häufige-probleme)
8. [Ohne Drucker ausprobieren](#8-ohne-drucker-ausprobieren)
9. [Technische Details](#9-technische-details)

---

## 1. Was man braucht

| Was | Hinweise |
|---|---|
| **Windows-Laptop** | Die Station. Mit Netzteil, Ruhezustand ausschalten (siehe unten) |
| **WLAN-Router** | Ein eigener Router fürs Fest; Internet ist nicht nötig. Er muss am Grill stehen und bis zu den Tischen reichen (bei großem Gelände einen zweiten Access Point oder Repeater dazunehmen) |
| **2 Thermodrucker 80 mm mit LAN/WLAN** | z. B. MUNBYN ITPP072, für Grill und Bar. Sie müssen **ESC/POS über TCP Port 9100** können („RAW“/„JetDirect“), das kann praktisch jeder Netzwerk-Bondrucker. Am einfachsten mit **Netzwerkkabel** am Router |
| **Mobile Drucker der Bedienungen** (optional) | Müssen **WLAN** haben (ESC/POS, Port 9100). ⚠ Drucker, die nur **Bluetooth** können, gehen **nicht**: Der Bon kommt von der Station, nicht vom Handy |
| **Handys der Bedienungen** | Jedes Android oder iPhone mit Browser (Chrome, Safari …). Powerbanks mitnehmen |
| Mehrfachsteckdose, Kabel | Laptop, Router und Drucker am Grill |

---

## 2. Einmalige Einrichtung (vor dem Fest)

Am besten zu Hause in Ruhe mit allen Geräten durchspielen.

### 2.1 Node.js installieren

Die Kasse läuft mit **Node.js** (kostenlos). Auf dem Laptop einmal installieren:

- <https://nodejs.org> → **LTS**-Version herunterladen und installieren, **oder**
- in PowerShell:

```powershell
winget install OpenJS.NodeJS.LTS
```

Zusatzpakete braucht es nicht. Danach den Ordner **`Kasse-Musiga-La-Val`** auf den Laptop kopieren (z. B. nach *Dokumente*).

### 2.2 Router einrichten

Im Router (Weboberfläche, Adresse steht meist auf der Unterseite):

1. **WLAN-Name** (z. B. `Musiga-Kasse`) und ein **Passwort** (WPA2) vergeben.
2. Die Adressen im Beispiel gehen von `192.168.1.x` aus. Hat der Router einen anderen Bereich (z. B. `192.168.0.x`), einfach überall den eigenen nehmen.
3. **Feste Adressen vergeben** (im Router meist „DHCP-Reservierung“ oder „Statische IP“, nach Gerät/MAC-Adresse):

| Gerät | Vorschlag |
|---|---|
| Laptop (Station) | `192.168.1.10` |
| Grill-Drucker | `192.168.1.201` |
| Bar-Drucker | `192.168.1.202` |
| Drucker Bedienung 1, 2, 3 … | `192.168.1.211`, `.212`, `.213` … |

> Warum fest? Damit die Station die Drucker immer unter derselben Adresse findet und die Handys die Station.

**IP-Adresse eines Druckers herausfinden:** Bei den meisten Bondruckern (auch MUNBYN) beim Einschalten die **Vorschub-Taste (FEED) gedrückt halten**: Dann druckt er einen Selbsttest mit seiner IP- und MAC-Adresse. Die IP lässt sich entweder im Router reservieren (einfacher) oder über die Weboberfläche bzw. das Einstell-Programm des Druckers fest einstellen.

### 2.3 Laptop vorbereiten

1. Laptop mit dem Fest-WLAN verbinden (oder per Kabel an den Router).
2. **Netzwerk als „Privat“ einstellen:** *Einstellungen → Netzwerk und Internet → WLAN → (Netzwerk) → Netzwerkprofil: Privat*.
3. **Ruhezustand aus:** *Einstellungen → System → Bildschirm und Energie*: bei Netzbetrieb „Nie“ für Bildschirm und Energiesparmodus. Beim **Zuklappen** „Nichts unternehmen“ einstellen (Systemsteuerung → Energieoptionen).
4. **Windows-Firewall:** Beim ersten Start fragt Windows, ob Node.js im Netzwerk erreichbar sein darf → **„Zulassen“** (private Netzwerke). Falls die Frage weggeklickt wurde, in einer **PowerShell als Administrator**:

```powershell
New-NetFirewallRule -DisplayName "Musiga La Val Kasse" -Direction Inbound -Protocol TCP -LocalPort 8080-8089 -Profile Private,Public -Action Allow
```

### 2.4 Kasse starten und einstellen

1. Doppelklick auf **`Kasse starten.bat`**. Ein schwarzes Fenster öffnet sich (**nicht schließen**, das ist die Kasse), und der Browser zeigt die **Station**.
2. Oben rechts steht die Adresse für die Handys, z. B. **`http://192.168.1.10:8080`**.
   (Ist Port 8080 von einem anderen Programm belegt, nimmt die Kasse automatisch 8081, 8082 …: einfach die angezeigte Adresse verwenden.)
3. Reiter **Einstellungen**:
   - **Allgemein**: Name des Festes, **Anzahl Tische**, Fußzeile für den Beleg, WLAN-Name, optional eine **PIN** für die Station (damit Bedienungen nicht hinein können).
   - **Drucker**: IP-Adresse von Grill und Bar eintragen, Kategorien anhaken, **„Testbon“** drücken. Eine gelbe Warnung zeigt, wenn eine Kategorie an keinen Drucker geht.
   - **Bedienungen**: Namen eintragen. Wer einen mobilen WLAN-Drucker hat, bekommt dessen IP eingetragen (sonst leer lassen) → „Testbon“.
   - **Produkte**: Namen, Kategorie, Preis, Farbe. **Extras** mit Strichpunkt trennen, Aufpreis mit Doppelpunkt, z. B. `+ Käse:1; + Speck:1,5; ohne Zwiebeln`.
   - Unten **„Speichern“**.
4. **QR-Code drucken** (Einstellungen → QR-Code & Testbon): Der Drucker druckt einen Zettel mit QR-Code und Adresse. Am Grill und an der Bar aufhängen.
5. Mit einem Handy eine Probebestellung machen und prüfen, ob alle Bons kommen.
6. Danach **Einstellungen → „Neuer Festtag“**, damit die Probebestellungen verschwinden und die Nummern bei 1 beginnen.

Die Einstellungen bleiben gespeichert (Ordner `data`) und müssen am Festtag nicht neu gemacht werden.

---

## 3. Ablauf am Festtag (Checkliste)

**Aufbau**

- [ ] Router einschalten, Drucker einschalten (Papierrolle voll? Ersatzrollen bereit?)
- [ ] Laptop ans Netzteil, mit dem Fest-WLAN verbinden
- [ ] **`Kasse starten.bat`** doppelklicken → Station öffnet sich
- [ ] Oben rechts muss der Punkt **grün** sein (Live-Verbindung)
- [ ] Einstellungen → bei jedem Drucker **„Testbon“**
- [ ] Bedienungen: Handy ins Fest-WLAN, QR-Code scannen (oder Adresse eintippen), **eigenen Namen** antippen
- [ ] Jede Bedienung macht eine Probebestellung → danach an der Station **stornieren** (oder vor Beginn „Neuer Festtag“)
- [ ] Handys mit Wechselgeld ausstatten (Wechselgeld notieren, es steht nicht in der Abrechnung)

**Während des Festes**

- Neue Bestellungen **piepen** an der Station (Haken „Ton“ oben); Druckfehler piepen tief und erscheinen **rot** ganz oben.
- Ausverkauft? In der Live-Ansicht das Produkt unter **„Ausverkauft schalten“** antippen. Auf den Handys ist es sofort grau und lässt sich nicht mehr bestellen.

**Abbau**

- [ ] Abrechnung pro Bedienung (siehe [Abschnitt 6](#6-abrechnung-am-ende))
- [ ] **Statistik → CSV** exportieren (alle drei Dateien), auf USB-Stick sichern
- [ ] Ordner `data` zusätzlich auf USB-Stick kopieren
- [ ] Schwarzes Fenster schließen (beendet die Kasse)

---

## 4. Kurzanleitung für die Bedienungen

> Zum Ausdrucken und Weitergeben.

1. **Handy mit dem Fest-WLAN verbinden** (Name/Passwort: siehe Zettel am Grill).
   Kommt die Meldung „Kein Internet, trotzdem verbunden bleiben?“ → **Ja / Verbunden bleiben**.
2. **QR-Code scannen** (Kamera-App) oder die Adresse im Browser eintippen, z. B. `192.168.1.10:8080`.
   Tipp: Im Browser-Menü **„Zum Startbildschirm hinzufügen“**, dann ist die Kasse ein Symbol am Handy.
3. **Eigenen Namen antippen.** Das Handy merkt ihn sich (ändern: oben links auf den Namen tippen).
4. **Tischnummer** am großen Zahlenfeld eingeben → **OK** (oder einen der zuletzt bedienten Tische antippen).
5. **Produkte antippen.** Mehrmals tippen = mehrere Stück. Oben die **Kategorien** antippen oder über den Produkten **wischen**. Bei Produkten mit Extras (z. B. Burger) erscheint eine Auswahl.
6. Unten **🧾** antippen = Bestellung ansehen, Mengen mit − / + ändern, **Notiz** für Grill/Bar schreiben. **↶** oben rechts nimmt den letzten Schritt zurück.
7. **Kassieren ›** → Betrag antippen, den der Gast gibt (z. B. **20 €**, oder mit dem Ziffernblock eintippen), das **Rückgeld** steht groß da. Bei passendem Geld einfach **„Passend bezahlt“**.
8. **Senden & drucken.** ✅ erscheint mit der Bestellnummer und ob die Bons gedruckt wurden. Rückgeld geben, fertig.
9. **„Meine Abrechnung“** (auf der Tisch-Seite) zeigt, wie viel Geld man abgeben muss.

**Kein WLAN?** Dann steht da **⏳ „Wartet auf WLAN“**. Die Bestellung ist im Handy gespeichert und wird **automatisch nachgesendet**, sobald die Station wieder erreichbar ist (oben erscheint „⏳ 1 wartet“; antippen = sofort erneut versuchen). Die Seite dabei **nicht** über die Browser-Einstellungen löschen.

---

## 5. Die Station am Laptop

### Live

- **Rote Balken oben**: Ein Bon konnte nicht gedruckt werden (Drucker aus, kein Papier, falsche IP …). Problem beheben, dann **„Nochmal drucken“**. **„Ignorieren“**, wenn der Bon nicht mehr gebraucht wird.
- **Offene Tische**: jeder Tisch mit noch nicht servierten Bestellungen, älteste zuerst. Der Rand wird nach 10 Minuten **orange**, nach 20 Minuten **rot**. **„✓ serviert“** schließt eine Bestellung, **„✓ Ganzer Tisch serviert“** alle Bestellungen des Tisches. (Bezahlt ist schon beim Bestellen; „offen“ heißt hier nur „noch nicht am Tisch“.)
- **Ausverkauft schalten**: Produkt antippen = ausverkauft (rot), nochmal = wieder da.
- **Letzte Bestellungen**: mit Druckstatus je Drucker (✓ / ✗). **„Drucken…“** druckt eine Bestellung erneut (einzelner Drucker oder alle; der Bon trägt dann den Vermerk „NOCHMAL GEDRUCKT“ bzw. „KOPIE“). **„Storno“** nimmt eine Bestellung aus Umsatz und Abrechnung (mit Rückfrage; „Storno zurück“ macht es rückgängig).

### Abrechnung

Pro Bedienung: Anzahl Bestellungen, Artikel, Stornos und der Betrag, den sie **abgeben muss**.

### Statistik

Umsatz, Bestellungen, Durchschnitt, Produkte nach Kategorie (Anzahl, Umsatz, Anteil) und Umsatz pro Stunde.
**CSV-Export** (öffnet sich direkt in Excel):

- *alle Bestellungen*: eine Zeile pro Artikel, mit Nr., Zeit, Tisch, Bedienung, Status, Preisen, Gegeben, Rückgeld, Notiz
- *Produkte*: Summen pro Produkt
- *Abrechnung*: Summen pro Bedienung

### Einstellungen

Siehe [2.4](#24-kasse-starten-und-einstellen). Änderungen an Produkten und Preisen kommen bei der **nächsten Bestellung** auf die Handys (oder beim Neuladen der Seite). Die Preise rechnet immer die Station, ein veraltetes Handy kann also nichts falsch berechnen.

**Mehrere Bildschirme:** Die Station lässt sich auf mehreren Geräten gleichzeitig öffnen, z. B. zusätzlich auf einem Tablet an der Bar: `http://192.168.1.10:8080/station`. Dafür eine **PIN** setzen.

---

## 6. Abrechnung am Ende

1. Reiter **Abrechnung**: Jede Bedienung gibt den Betrag in der Spalte **„Abzugeben“** ab (plus ihr Wechselgeld vom Anfang).
2. Am Handy zeigt **„Meine Abrechnung“** denselben Betrag.
3. Prüfen, dass kein Handy mehr **„⏳ wartet“** anzeigt, sonst fehlen diese Bestellungen noch.
4. **Statistik → CSV** exportieren.
5. Für den nächsten Tag: **Einstellungen → „Neuer Festtag“**. Die Bestellungen werden in `data/archiv/` abgelegt, die Nummern beginnen wieder bei 1.

---

## 7. Häufige Probleme

| Problem | Lösung |
|---|---|
| Handy: „Station nicht erreichbar“ | Ist das Handy im **Fest-WLAN** (nicht im mobilen Netz)? Läuft das schwarze Kassen-Fenster am Laptop? Stimmt die Adresse inkl. `:8080`? Mobile Daten am Handy kurz ausschalten |
| Seite lädt am Laptop, aber nicht am Handy | Windows-Firewall (siehe [2.3](#23-laptop-vorbereiten)) oder Netzwerkprofil „Öffentlich“ → auf „Privat“ stellen |
| Rot: „nicht erreichbar / keine Antwort“ | Drucker aus, anderes Netz oder falsche IP. IP mit dem Selbsttest (FEED beim Einschalten) prüfen |
| Rot: „Verbindung abgelehnt“ | Drucker erreichbar, aber falscher Port. Fast immer **9100** |
| Bon kommt, aber Umlaute falsch | Der Drucker ist auf eine andere Codepage eingestellt. Im Einstell-Programm des Druckers „PC437 (USA, Standard Europe)“ wählen |
| Drucker druckt nichts, kein Fehler | Papier falsch herum eingelegt (Thermopapier nur einseitig) oder Deckel offen |
| Laptop eingeschlafen | Ruhezustand ausschalten (2.3). Kasse neu starten mit `Kasse starten.bat`; es geht nichts verloren |
| Handy-Akku leer | Anderes Handy, Namen wählen, weiter. Bestellungen liegen auf der Station. Nur noch nicht gesendete (⏳) bleiben auf dem leeren Handy |
| Kasse zweimal gestartet | Kein Problem: Der zweite Start merkt das und öffnet nur die Station |
| Falsche Bestellung gesendet | An der Station **Storno**, Geld zurückgeben, neu bestellen |
| Bedienung muss ihren Namen ändern | Oben links auf den Namen tippen → „Wechseln“ |

---

## 8. Ohne Drucker ausprobieren

Ein Test-Drucker tut so, als wären Drucker im Netz, und zeigt jeden Bon als Text an:

```powershell
node tools/test-drucker.js 9101 9102 9103
```

Dann in einem zweiten Fenster `Kasse starten.bat` starten und in den Einstellungen als Drucker-IP **`127.0.0.1`** mit Port **9101** (Grill), **9102** (Bar) bzw. **9103** (Beleg einer Bedienung) eintragen. Die Bons stehen im Fenster und als Textdateien in `data/test-bons/`.
Mit `node server.js --daten data-test` läuft die Kasse mit einem eigenen Daten-Ordner, und die echten Einstellungen bleiben unberührt.

---

## 9. Technische Details

| Datei | Zweck |
|---|---|
| `Kasse starten.bat` | Startet die Kasse und öffnet die Station |
| `server.js` | Server: Seiten, Bestellungen, Druck-Routing, Live-Updates (Server-Sent Events) |
| `lib/escpos.js` | ESC/POS-Befehle (Codepage 437, Größen, Schnitt, QR-Code vom Drucker erzeugt) |
| `lib/bons.js` | Aussehen der Bons (Grill/Bar, Beleg der Bedienung, Testbon, QR-Bon) |
| `lib/printer.js` | Senden per TCP an Port 9100, Warteschlange pro Drucker, Zeitlimit 6 s |
| `public/bedienung.html` | Handy-Seite (`/`) |
| `public/station.html` | Station (`/station`) |
| `tools/test-drucker.js` | Test-Drucker zum Ausprobieren |
| `data/config.json` | Einstellungen (Produkte, Drucker, Bedienungen) |
| `data/bestellungen.json` | Alle Bestellungen des laufenden Festtags |
| `data/archiv/` | Frühere Festtage |

- **Nur Node.js**, keine weiteren Pakete, kein Internet. Läuft genauso auf einem **Raspberry Pi** (`node server.js`) oder Mac.
- **Port**: 8080, ist er belegt, 8081 bis 8089. Fester Port mit der Umgebungsvariable `PORT`.
- **Druck**: Nach jeder Bestellung druckt die Station sofort. Bei einem Fehler versucht sie es nach 2 Sekunden noch einmal, danach erscheint der Fehler rot an der Station. Pro Drucker eine Warteschlange, weil viele Bondrucker nur eine Verbindung gleichzeitig annehmen.
- **Doppelte Bestellungen** sind ausgeschlossen: Jede Bestellung hat eine Kennung vom Handy. Wird sie nach einem WLAN-Abbruch nochmal gesendet, erkennt die Station sie wieder.
- **Preise** rechnet immer die Station (nicht das Handy). Ausverkaufte Produkte lehnt die Station ab.
- Daten werden nach jeder Änderung sofort gespeichert (erst in eine Zwischendatei, dann umbenannt, damit bei Stromausfall nichts kaputtgeht).
- Schnittstelle: `GET /api/config`, `POST /api/orders`, `GET /api/waiter?name=…`; Station: `GET /api/station/state`, `PUT /api/station/config`, `POST /api/station/orders/:nr/(done|open|storno|unstorno|reprint|ignore)`, `POST /api/station/testprint`, `POST /api/station/archive`, Live: `GET /api/events`.

### Rechtlicher Hinweis

Der Beleg der Bedienung ist eine Bestellbestätigung und **kein Steuerbeleg**. Ob und welche Belegpflicht für das Fest gilt (in Italien z. B. für Vereinsfeste), bitte mit dem Verein bzw. der Steuerberatung klären.
