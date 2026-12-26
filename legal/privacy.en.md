status: draft
title: Privacy policy
updated: [[date of publication]]

# Privacy policy

This is about the game Dummy Brawl: on our own site, dummybrawl.gamestao.com, and on the game sites that carry it. It says what is recorded when you play, where it goes, how long it stays there and how to have it deleted.

## Who is responsible

{{name}}
{{address}}
Mail: {{email}}

## In short

- You do not need an account, and we do not ask for your name, your mail address or your age.
- The game records how it is played: which races, how they end, how smoothly it runs, what goes wrong. Those records carry a random player ID, not a name.
- We do not store your IP address.
- If you buy something, our server may have the purchase checked by Playgama. It keeps fingerprints of the purchase, not the purchase itself.
- We sell no data. We show no advertising of our own; on a game site, the site shows its own.
- You can delete the save and the play records yourself in the game: Settings, More settings, About, Your data.

## What stays on your device

The save: your career, your settings, what you own, and the random player ID. The ghosts of your best rides. If a multiplayer race ever came apart from the others, a recording of that race for us to look into; it is not sent. The game sets no cookies.

On a game site the save is kept in that site's storage, which may also hold a copy in the cloud so that you can play on elsewhere. The site decides how long that copy lives. What you bought is part of the save, for cash packs with their order numbers. If a purchase could not be checked yet, the save also holds the purchase as the site handed it over, for up to 30 days. For cash packs a note lies beside the save in the site's storage: order number, amount and time of the last ten.

## What our server records

While you play, the game sends batches of events to our server, dx.gamestao.com:

- what happened in the game: screens opened, races started, finished and abandoned, crashes, what was bought, settings changed, offers of ads seen or declined
- how it ran: frame rate, loading times, memory, errors. An error comes with a shortened message, in which web addresses are cut down to a file name and mail addresses are blanked, and with where in the program it happened: names of functions and script files with line and column, up to eight steps back. The script files are mostly ours; if the error came from there, they are Playgama's, the game site's or those of a browser extension
- the kind of device (phone, tablet, desktop; Android, iOS and so on; touch or not), its orientation, the language of the game and the version of the game
- how far you are: stage of the career, number of the session (we stop counting at 20), days since the first one (we stop at 30)
- the random player ID and a random number for this visit
- the country, as Cloudflare tells it to us from your connection. Not the town, and not the address

The browser's own description of itself (the user agent) is read on your device to work out the kind of device and is not sent as part of these records.

When you beat your own best in the daily race, the game also sends that ride (the keys you pressed and the score) with your player ID. The ten best rides of the day may be raced against by others. They see the ride and the score, not the ID.

## When you buy something

You buy from the game site, and you pay there. The game never asks you for card or bank details.

On game sites whose purchases Playgama can check (at present Playgama itself, MSN and the Microsoft Store), the game sends the purchase to our server, exactly as the site handed it to the game: which product, the order number, the signed proof of purchase and whatever else the site puts in it. Your player ID goes along. Our server passes the purchase on to Playgama, without the player ID, and Playgama answers whether it is genuine. This also happens when a purchase is found again at a later start, and once more for one that could not be checked before.

[[To be confirmed: what a purchase holds on each of these sites. Playgama's documentation does not list it, so we cannot promise here that no name or payment detail is in it.]]

When Playgama confirms the purchase, our server writes down one line: the product, the time, and fingerprints (SHA-256 hashes) of the order number, of the proof of purchase and of your player ID. From a fingerprint the original cannot be read, but whoever has the original can recognise it. With this line we notice when the same purchase is handed in twice. Our server does not store the purchase itself, the order number, the proof or the player ID, and does not write them to a log. If a check fails, the log notes the product, the site and Playgama's reason, with long numbers struck out.

If our server or Playgama cannot be reached, you get what you bought anyway, and the check is made up for later.

## Your IP address

Every connection on the internet needs one, so our server and the services in front of it see yours. Our server keeps it in memory to stop floods of requests, while you are connected and for an hour after that at most, and writes it neither to disk nor to a log.

## Multiplayer

In a race against other people our server passes on what each player presses and what their dummy looks like. The others see a made-up name such as "Rider 4821". Rooms and races are held in memory and are gone when they end. There is no chat.

## Why, and on what legal ground

We use the records to find out where the game breaks or loses people, to balance it, and to check the scores on the daily board. The legal ground is our legitimate interest in a game that works (Article 6(1)(f) GDPR). [[To be confirmed: whether this ground is enough for the player ID and the play records, or whether German law (section 25 TDDDG) asks for consent first.]] The purchase check protects against invented purchases and ones handed in twice. [[To be confirmed: the legal ground for the purchase check. Proposed: legitimate interest, Article 6(1)(f) GDPR.]] The save itself is needed to give you the game you asked for (Article 6(1)(b) GDPR).

Nobody is judged or treated differently by an automated decision that has legal effect.

## How long it is kept

- play records on our server: 430 days, then the day's file is deleted
- rides on the daily board: 7 days
- backup copies of the play records on our server: about 30 days each
- a second backup copy of each day at Cloudflare, with the rides that were on the daily boards at the time: [[To be confirmed: how long. The code now says 430 days, as for the records themselves; the alternative is 30. This backup is not running yet.]]
- [[To be confirmed: copies taken off the server to be analysed. The code sets no time limit for them. Proposed: 430 days, as on the server.]]
- fingerprints of checked purchases: no time limit is set, and there is no backup copy of them. [[To be confirmed: how long they are needed.]]
- the save on your device: until you delete it

## Who else receives something

- Playgama: the game loads the Playgama Bridge from bridge.playgama.com on every start, on our own site too. Playgama therefore sees your IP address, and it receives the same game events as our server, without our player ID and, for errors, without the steps back. If you buy something, it receives the purchase from our server to check it (see above). On game sites the Bridge also handles the save (which contains the ID), sign-in, leaderboards, ads and purchases. Playgama and the game site are responsible for what they do with that. [[Link to Playgama's privacy policy, to be confirmed.]]
- The game site you play on: it shows ads and takes payments under its own privacy policy. What reaches us of a purchase is described above.
- Cloudflare: carries our website and the connection to our server, and stores the second backup copy of the play records in a private storage (Cloudflare R2) that cannot be reached from the internet without our access. [[To be confirmed: in which region that storage lies; none is set so far.]] [[To be confirmed: the contract on data processing with Cloudflare, and what covers a transfer to the USA.]]
- Hetzner: our server stands in its data centre in Helsinki, Finland. [[To be confirmed: the contract on data processing with Hetzner.]]

## Deleting your data

In the game, under Settings, More settings, About, Your data:

- "Delete my play records" tells our server to delete what it holds under your player ID. Rides on the daily board go at once. The play records go in the night after the current day has ended (UTC). Backup copies already made stay until they run out: on our server after about 30 days, at Cloudflare [[To be confirmed: after 430 days, as the code has it now, or after 30]]. [[To be confirmed: what happens when we have to restore records from a backup. Those deleted since then come back with it, and so far no list is kept of who has to be deleted again.]] The fingerprints of checked purchases are not deleted by this button. [[To be confirmed: whether they may stay after a deletion request.]]
- "Clear this device" replaces the save with an empty one and deletes the ghosts and the copies. Where the game site keeps a cloud copy, the empty save takes its place. What you bought with real money stays yours, except cash you got for it: that is part of the save and goes with it. The order numbers of the cash packs you have already been paid stay, in the empty save and in the note beside it, so that the game does not pay that cash again. The amounts are deleted, at the latest at the next start. A cash pack you paid for that had not reached you yet still does, at a later start. Scores on a leaderboard kept by the game site are not ours to delete: please ask the site.

You can also write to {{email}}. Please add the player ID shown on that page: without it we cannot tell which records are yours.

Clear the device last. The player ID goes with the save, and without the ID nobody can find your records any more, neither you nor we.

## Your rights

Under the GDPR you may ask what is stored about you, have it corrected or deleted, have its use restricted, receive a copy, and object to its use. A mail is enough. You may also complain to a data protection authority, for instance where you live.

If you want nothing to be recorded at all, block dx.gamestao.com in your browser. The game runs without it; only multiplayer and other people's ghosts are missing.

## Children

The game does not ask for an age and is not aimed at children under [[age, to be confirmed]]. If a child has played and you want the records gone, use the button above or write to us.

## Changes

When the game starts recording something else, this page changes with it. The date at the top says when that last happened.
