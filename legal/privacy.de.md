status: draft
title: Datenschutzerklärung
updated: [[Datum der Veröffentlichung]]

# Datenschutzerklärung

Hier geht es um das Spiel Dummy Brawl: auf unserer eigenen Seite dummybrawl.gamestao.com und auf den Spieleseiten, die es anbieten. Du liest hier, was beim Spielen aufgezeichnet wird, wohin es geht, wie lange es dort bleibt und wie du es löschen lässt.

## Verantwortlich

{{name}}
{{address}}
E-Mail: {{email}}

## Kurz gesagt

- Du brauchst kein Konto, und wir fragen nicht nach Name, E-Mail-Adresse oder Alter.
- Das Spiel zeichnet auf, wie gespielt wird: welche Rennen, wie sie ausgehen, wie flüssig es läuft, was schiefgeht. Diese Aufzeichnungen tragen eine zufällige Spieler-ID, keinen Namen.
- Deine IP-Adresse speichern wir nicht.
- Wenn du etwas kaufst, lässt unser Server den Kauf unter Umständen von Playgama prüfen. Er behält Fingerabdrücke des Kaufs, nicht den Kauf selbst.
- Wir verkaufen keine Daten. Eigene Werbung zeigen wir nicht; auf einer Spieleseite zeigt die Seite ihre.
- Spielstand und Aufzeichnungen kannst du selbst im Spiel löschen: Einstellungen, Weitere Einstellungen, Über das Spiel, Deine Daten.

## Was auf deinem Gerät bleibt

Der Spielstand: deine Karriere, deine Einstellungen, was dir gehört, und die zufällige Spieler-ID. Die Geister deiner besten Fahrten. Falls ein Mehrspieler-Rennen einmal nicht mehr mit den anderen übereinstimmte, eine Aufzeichnung dieses Rennens, damit wir nachsehen können; sie wird nicht verschickt. Das Spiel setzt keine Cookies.

Auf einer Spieleseite liegt der Spielstand im Speicher dieser Seite. Sie kann zusätzlich eine Kopie in der Cloud halten, damit du anderswo weiterspielen kannst. Wie lange diese Kopie lebt, entscheidet die Seite. Was du gekauft hast, ist Teil des Spielstands, bei Bargeldpaketen mit ihren Bestellnummern. Konnte ein Kauf noch nicht geprüft werden, steht auch der Kauf selbst, so wie ihn die Seite übergeben hat, bis zu 30 Tage im Spielstand. Zu Bargeldpaketen liegt außerdem eine Notiz neben dem Spielstand im Speicher der Seite: Bestellnummer, Betrag und Zeitpunkt der letzten zehn.

## Was unser Server aufzeichnet

Während du spielst, schickt das Spiel Ereignisse in kleinen Paketen an unseren Server dx.gamestao.com:

- was im Spiel geschah: geöffnete Seiten, begonnene, beendete und abgebrochene Rennen, Stürze, was gekauft wurde, geänderte Einstellungen, gesehene oder abgelehnte Werbeangebote
- wie es lief: Bildrate, Ladezeiten, Speicher, Fehler. Zu einem Fehler gehört eine gekürzte Meldung, in der Webadressen auf einen Dateinamen gekürzt und E-Mail-Adressen unkenntlich gemacht sind, und die Stelle im Programm: Namen von Funktionen und Skriptdateien mit Zeile und Spalte, bis zu acht Schritte zurück. Die Skriptdateien sind meist unsere; kam der Fehler von dort, sind es die von Playgama, der Spieleseite oder einer Browser-Erweiterung
- die Art des Geräts (Handy, Tablet, Computer; Android, iOS und so weiter; Touch oder nicht), seine Ausrichtung, die Sprache und die Version des Spiels
- wie weit du bist: Stufe der Karriere, die wievielte Sitzung (wir zählen bis 20), Tage seit der ersten (wir zählen bis 30)
- die zufällige Spieler-ID und eine Zufallszahl für diesen Besuch
- das Land, das Cloudflare uns zu deiner Verbindung nennt. Nicht den Ort und nicht die Adresse

Wie sich dein Browser selbst beschreibt (der User-Agent), wird nur auf deinem Gerät gelesen, um die Art des Geräts zu bestimmen. Mit diesen Aufzeichnungen wird es nicht verschickt.

Wenn du im Tagesrennen deine eigene Bestleistung schlägst, schickt das Spiel auch diese Fahrt (deine Eingaben und die Punkte) mit deiner Spieler-ID. Gegen die zehn besten Fahrten des Tages können andere antreten. Sie sehen die Fahrt und die Punkte, nicht die ID.

## Wenn du etwas kaufst

Du kaufst bei der Spieleseite und bezahlst dort. Das Spiel fragt dich nie nach Karten- oder Bankdaten.

Auf Spieleseiten, deren Käufe Playgama prüfen kann (zurzeit Playgama selbst, MSN und der Microsoft Store), schickt das Spiel den Kauf an unseren Server, genau so, wie die Seite ihn dem Spiel übergeben hat: welches Produkt, die Bestellnummer, den signierten Kaufbeleg und was die Seite sonst noch hineinschreibt. Deine Spieler-ID geht mit. Unser Server reicht den Kauf ohne die Spieler-ID an Playgama weiter, und Playgama antwortet, ob er echt ist. Das geschieht auch, wenn ein Kauf bei einem späteren Start wiedergefunden wird, und noch einmal bei einem, der vorher nicht geprüft werden konnte.

[[Zu bestätigen: was ein Kauf auf jeder dieser Seiten enthält. Die Dokumentation von Playgama zählt es nicht auf, deshalb können wir hier nicht versprechen, dass kein Name und keine Zahlungsangabe darin steht.]]

Bestätigt Playgama den Kauf, schreibt unser Server eine Zeile auf: das Produkt, den Zeitpunkt und Fingerabdrücke (SHA-256-Hashwerte) der Bestellnummer, des Kaufbelegs und deiner Spieler-ID. Aus einem Fingerabdruck lässt sich das Original nicht ablesen, aber wer das Original hat, kann es wiedererkennen. An dieser Zeile merken wir, wenn derselbe Kauf zweimal eingereicht wird. Den Kauf selbst, die Bestellnummer, den Beleg und die Spieler-ID speichert unser Server dabei nicht und schreibt sie in kein Protokoll. Schlägt eine Prüfung fehl, stehen im Protokoll das Produkt, die Seite und der Grund, den Playgama nennt, mit unkenntlich gemachten langen Nummern.

Sind unser Server oder Playgama nicht erreichbar, bekommst du trotzdem, was du gekauft hast, und die Prüfung wird nachgeholt.

## Deine IP-Adresse

Ohne sie kommt keine Verbindung im Internet zustande, also sehen unser Server und die Dienste davor deine. Unser Server hält sie im Arbeitsspeicher, solange du verbunden bist und höchstens eine Stunde danach, um Fluten von Anfragen abzuwehren, und schreibt sie weder auf die Platte noch in ein Protokoll.

## Mehrspieler

In einem Rennen gegen andere reicht unser Server weiter, was jeder drückt und wie sein Dummy aussieht. Die anderen sehen einen erfundenen Namen wie "Rider 4821". Räume und Rennen liegen im Arbeitsspeicher und sind weg, wenn sie enden. Einen Chat gibt es nicht.

## Wozu, und auf welcher Grundlage

Mit den Aufzeichnungen finden wir heraus, wo das Spiel hakt oder Leute verliert, stimmen es ab und prüfen die Punkte auf der Tagestafel. Rechtsgrundlage ist unser berechtigtes Interesse an einem Spiel, das funktioniert (Art. 6 Abs. 1 lit. f DSGVO). [[Zu bestätigen: ob das für die Spieler-ID und die Aufzeichnungen genügt oder ob § 25 TDDDG vorher eine Einwilligung verlangt.]] Die Prüfung von Käufen schützt vor erfundenen und doppelt eingereichten Käufen. [[Zu bestätigen: die Rechtsgrundlage für die Prüfung von Käufen. Vorschlag: berechtigtes Interesse, Art. 6 Abs. 1 lit. f DSGVO.]] Der Spielstand selbst ist nötig, um dir das Spiel zu geben, das du aufgerufen hast (Art. 6 Abs. 1 lit. b DSGVO).

Automatische Entscheidungen mit rechtlicher Wirkung für dich gibt es nicht.

## Wie lange es bleibt

- Aufzeichnungen auf unserem Server: 430 Tage, dann wird die Datei des Tages gelöscht
- Fahrten auf der Tagestafel: 7 Tage
- Sicherungskopien der Aufzeichnungen auf unserem Server: jeweils rund 30 Tage
- eine zweite Sicherungskopie jedes Tages bei Cloudflare, mit den Fahrten, die dann auf den Tagestafeln standen: [[Zu bestätigen: wie lange. Im Code stehen zurzeit 430 Tage, wie bei den Aufzeichnungen selbst; die Alternative sind 30. Diese Sicherung läuft noch nicht.]]
- [[Zu bestätigen: Kopien, die zum Auswerten vom Server geholt werden. Der Code setzt dafür keine Frist. Vorschlag: 430 Tage wie auf dem Server.]]
- Fingerabdrücke geprüfter Käufe: ohne festgelegte Frist, eine Sicherungskopie davon gibt es nicht. [[Zu bestätigen: wie lange sie gebraucht werden.]]
- der Spielstand auf deinem Gerät: bis du ihn löschst

## Wer sonst etwas bekommt

- Playgama: Bei jedem Start lädt das Spiel die Playgama Bridge von bridge.playgama.com, auch auf unserer eigenen Seite. Playgama sieht dadurch deine IP-Adresse und bekommt dieselben Spielereignisse wie unser Server, ohne unsere Spieler-ID und bei Fehlern ohne die Schritte zurück. Wenn du etwas kaufst, bekommt es von unserem Server den Kauf zur Prüfung (siehe oben). Auf Spieleseiten kümmert sich die Bridge auch um den Spielstand (in dem die ID steht), Anmeldung, Ranglisten, Werbung und Käufe. Was damit geschieht, verantworten Playgama und die Spieleseite. [[Link zur Datenschutzerklärung von Playgama, zu bestätigen.]]
- Die Spieleseite, auf der du spielst: Sie zeigt Werbung und nimmt Zahlungen nach ihrer eigenen Datenschutzerklärung an. Was uns von einem Kauf erreicht, steht oben.
- Cloudflare: liefert unsere Webseite aus, leitet die Verbindung zu unserem Server und bewahrt die zweite Sicherungskopie der Aufzeichnungen in einem privaten Speicher (Cloudflare R2) auf, den ohne unseren Zugang niemand aus dem Internet erreicht. [[Zu bestätigen: in welcher Region dieser Speicher liegt; bisher ist keine festgelegt.]] [[Zu bestätigen: Vertrag zur Auftragsverarbeitung mit Cloudflare und die Grundlage für eine Übermittlung in die USA.]]
- Hetzner: Unser Server steht in dessen Rechenzentrum in Helsinki, Finnland. [[Zu bestätigen: Vertrag zur Auftragsverarbeitung mit Hetzner.]]

## Deine Daten löschen

Im Spiel unter Einstellungen, Weitere Einstellungen, Über das Spiel, Deine Daten:

- "Meine Aufzeichnungen löschen" sagt unserem Server, dass er löschen soll, was er unter deiner Spieler-ID hat. Fahrten auf der Tagestafel verschwinden sofort. Die Aufzeichnungen verschwinden in der Nacht, nachdem der laufende Tag (UTC) vorbei ist. Schon gemachte Sicherungskopien bleiben, bis sie ablaufen: auf unserem Server nach rund 30 Tagen, bei Cloudflare [[Zu bestätigen: nach 430 Tagen, wie es zurzeit im Code steht, oder nach 30]]. [[Zu bestätigen: was geschieht, wenn wir Aufzeichnungen aus einer Sicherung zurückholen müssen. Seither Gelöschtes kommt damit zurück, und bisher führen wir keine Liste, wer noch einmal zu löschen ist.]] Die Fingerabdrücke geprüfter Käufe löscht dieser Knopf nicht. [[Zu bestätigen: ob sie nach einem Löschwunsch bleiben dürfen.]]
- "Dieses Gerät leeren" ersetzt den Spielstand durch einen leeren und löscht die Geister und die Kopien. Hält die Spieleseite eine Kopie in der Cloud, tritt der leere Spielstand an ihre Stelle. Was du mit echtem Geld gekauft hast, bleibt dir, nur gekauftes Bargeld nicht: Das gehört zum Spielstand und verschwindet mit ihm. Die Bestellnummern der Bargeldpakete, die dir schon ausgezahlt wurden, bleiben im leeren Spielstand und in der Notiz daneben stehen, damit das Spiel dieses Bargeld nicht noch einmal auszahlt. Die Beträge werden gelöscht, spätestens beim nächsten Start. Ein Bargeldpaket, das du bezahlt hast und das noch nicht bei dir angekommen war, kommt bei einem späteren Start trotzdem an. Punkte auf einer Rangliste der Spieleseite können wir nicht löschen: Wende dich dafür bitte an die Seite.

Du kannst auch an {{email}} schreiben. Gib dann bitte die Spieler-ID an, die auf jener Seite steht: Ohne sie wissen wir nicht, welche Aufzeichnungen deine sind.

Leere das Gerät zuletzt. Die Spieler-ID verschwindet mit dem Spielstand, und ohne sie findet niemand mehr deine Aufzeichnungen, weder du noch wir.

## Deine Rechte

Nach der DSGVO kannst du Auskunft verlangen, berichtigen oder löschen lassen, die Verarbeitung einschränken lassen, eine Kopie bekommen und der Verarbeitung widersprechen. Eine E-Mail genügt. Du kannst dich auch bei einer Datenschutzbehörde beschweren, zum Beispiel an deinem Wohnort.

Wenn gar nichts aufgezeichnet werden soll, sperre dx.gamestao.com in deinem Browser. Das Spiel läuft auch ohne; nur Mehrspieler und die Geister anderer Leute fehlen dann.

## Kinder

Das Spiel fragt nicht nach dem Alter und richtet sich nicht an Kinder unter [[Alter, zu bestätigen]]. Hat ein Kind gespielt und du willst die Aufzeichnungen löschen, nimm den Knopf oben oder schreib uns.

## Änderungen

Zeichnet das Spiel etwas anderes auf, ändert sich diese Seite mit. Das Datum oben sagt, wann das zuletzt war.
