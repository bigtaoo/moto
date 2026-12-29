# The telemetry collector

The game's own analytics wire, for the hosts whose backend collects nothing for us. `src/collect.ts`
batches every event and posts it here; `wire.ts` is the contract both ends import, so they cannot
drift apart without the typechecker saying so.

- `https://dx.gamestao.com/c` — where the game posts. It is in the build (`.env.production`), so it
  is public: anything that keeps the data clean has to be in `wire.ts`, not in secrecy.
- One file per UTC day, `data/events-YYYY-MM-DD.ndjson`, one JSON line per batch, exactly as stored.
- No addresses, ever. The country Cloudflare's edge puts on the request is kept; the address it came
  from is used for the minute's rate counting, in memory, and is written down nowhere.

## Where it runs

On the box blight bloom owns (`blightbloom`, Hetzner, Helsinki), as **its own compose project** in
`/home/deploy/dummy-brawl` — beside Potion Siege, Holy Kicker and fight, and apart from all of them,
so a deploy of any of those cannot disturb this one or the other way round.

Ports 80 and 443 on that box are blight bloom's Caddy. This project publishes no port at all:
`dx-tunnel` (cloudflared) dials out, and Cloudflare serves `dx.gamestao.com` down that connection to
`collector:8787`. That is also what puts `cf-connecting-ip` and `cf-ipcountry` on every request, which
is the whole of what `limits.ts` reads — nothing else can reach the port to set them.

| container | what it is |
| --- | --- |
| `dx-collector` | `node main.ts`, 128 MB, `./data` mounted at `/data` |
| `dx-tunnel` | cloudflared, the only way in |
| `dx-backup` | a gzipped copy of yesterday's file at 03:20 UTC, kept 30 days |

## Endpoints

| | |
| --- | --- |
| `POST /c` | a batch from the game. 204, or 400 (wire.ts refused it), 413 (over 64 KB), 429 (over the minute's budget), 507 (the day's file is at its cap) |
| `GET /export?day=YYYY-MM-DD` | that day's lines, streamed. Bearer `EXPORT_TOKEN` |
| `GET /days` | which days hold data. Bearer `EXPORT_TOKEN` |
| `GET /health` | 200 while the disk takes writes and has 256 MB free; the container healthcheck |
| `GET /` | one line saying what this is |
| `GET /config` | the game's switches and event dates (P13): `data/config.json` as it stands, `{}` when there is none, 500 when it is not a JSON object. Readable from any origin, kept by a browser for a minute at most |
| `POST /g` | a finished daily run, `{uid, g}` (T12). Replayed on the game's own sim before it is kept: 201 kept, 200 checked but not in the day's top ten, 400 not a ghost at all, 422 a ghost the replay refuses (wrong version or road, ends early or late, forged hash or score; the body says which), 413 (over 16.2 KB), 429 (over the minute's budget), 503 (this box's image predates `ghosts.ts`) |
| `GET /g?v=&day=&near=` | one of that day's best runs, `{s, g}`: the lowest one above `near`, else the top. 204 when the day has none, 400 for a bad query |
| `GET /ws?v=SIM_VERSION` | a WebSocket to the race relay (T15). 101, or 400 (no version, or not a WebSocket handshake), 429 (the address holds 8 sockets or opened 30 this minute), 503 (2000 sockets open, or this box's image predates the relay) |
| `POST /iap` | a purchase to check, `{p, id, who, d}` (P07). 200 with `{"v": "ok" \| "bad" \| "used" \| "off" \| "late" \| "other"}` (below), 400 (not a purchase of ours), 413 (over 16 KB), 429 (over the minute's budget), 500 (the claim could not be written down), 503 (this box's image predates `iap.ts`) |
| `POST /forget` | a player's own records deleted, `{uid}` (P10, below). 202 whether the ID is known or not, 400 (not an ID), 413 (over 200 bytes), 429 (five an hour per address, or over the minute's budget), 503 (2000 people waiting already, or this box's image predates `forget.ts`) |
| `GET /ops/status`, `/ops/digest?day=`, `/ops/backup?day=` | for the watcher outside (P14, below). Bearer `EXPORT_TOKEN`; 503 when this box's image predates `ops.ts` |

Whatever a single request throws is that request's 500 (a target that is no address at all: 400), never the end of
the process and of the races in it. A line is never written onto half a line: a full disk or a sudden death leaves
one, and then the next starts on a line of its own (`LineFile` in `limits.ts`), so whoever reads a day skips what
does not parse. All of this at once, on a server of its own: `npx tsx scripts/serverDrill.mjs` (§3.3.269).

### The ghost board (`/g`, T12)

The daily race chases one of the day's best runs, and this is where they come from. `ghosts.ts` keeps the
day's ten best per SIM_VERSION in `data/ghosts/v{SIM}/YYYY-MM-DD.json` (seven days, then deleted). A run is
believed only after it has been played again here: `verify.gen.ts` is `src/ghostVerify.ts` and the whole sim,
bundled by `npm run gen:verify` (`check:verify` in `npm run check` goes red when the bundle is stale). It
must be this build's version and one day's race exactly, end on the tick it claims, land on the hash it
claims and score what it claims; then the score stored is the one this server found. A replay costs 30–70
ms, so on top of `limits.ts` there are six an address and thirty in all a minute, and a run too low for the
board is turned away before it is replayed. They are replayed one at a time, and after each the process is free for
as long as it took: back to back they held every race and every batch up (§3.3.269).

Kept: the inputs, the day's options, the score and the anonymous `uid` the telemetry already carries (one
place per player on a board). Never kept: a name, the address, the country. A fetch hands out `s` and `g`
only, never the `uid`.

`index.ts` loads `ghosts.ts` lazily. A box whose image is older (the Dockerfile copied four files) has no
`ghosts.ts` in the container, and there `/g` answers 503 while `/c` carries on as before; the game then
falls back to the player's own ghost.

### The purchase check (`/iap`, P07)

The game sends what the Bridge gave it for a purchase, before it gives the goods (`src/payCheck.ts`), and
`iap.ts` asks the Bridge's verify endpoint, `POST {platform, type: "purchase", data}`, whether it stands.

**To configure: one line in the box's `.env`, and no secret.** The Bridge's docs give the endpoint without a
key or an account, so its address is all there is, and also the switch:

```
DX_IAP_VERIFY_URL=https://playgama.com/api/bridge/v1/verify
```

`docker-compose.yml` hands it to the collector as `IAP_VERIFY_URL`. Left out, every purchase is answered
`off`, the log says so at start, and nothing passes as checked. If Playgama ever asks for a key it goes in
`.env` the same way, never in this repo.

| `v` | meaning | the game then |
| --- | --- | --- |
| `ok` | Playgama stands by it, and no other player has claimed it | gives the goods |
| `bad` | Playgama said `success: false`, or named another of our products | gives nothing, spends nothing, asks again next launch |
| `used` | a cash pack another player's id has already claimed | the same |
| `late` | Playgama timed out (5 s), answered 5xx, 401, 403, 404, 408 or 429, or not in JSON | gives the goods, asks again next launch |
| `off` | `DX_IAP_VERIFY_URL` is not set | the same as `late` |
| `other` | a platform the endpoint does not know (it knows `playgama`, `msn`, `microsoft_store`) | gives the goods |

- **Limits.** 10 checks a minute per address, 60 for the server, 16 KB a body, all on top of the collector's
  own budget.
- **What is kept.** `COLLECT_DIR/iap/claims.ndjson`, a line per claim: hashes of Playgama's order number, of
  the token and of the player's anonymous id, the product and the time. The purchase, the order number, the id
  and the address are neither kept nor logged. The file is what stops a replay, so do not delete it.
  Neither backup copies it: "What no backup holds", below, says what losing it costs.
- **A cash pack answered `used` for an honest player**: their save was lost between the claim and the
  spending, and they came back under a new id. The game keeps saying the store could not confirm it. Remove the
  line with that time and product from `claims.ndjson` and restart the collector.

### Deleting a player's records (`/forget`, P10)

The game's "Delete my play records" (Settings, More settings, About, Your data) sends `POST /forget` with the
player's ID, and `forget.ts` takes that player out of what the collector keeps.

**Who may ask.** Anybody who knows the ID. There is no login; the ID is eleven random characters drawn on the
player's device, and this server never hands one out. The answer is the same `taken` for an ID nobody has seen. For
somebody who writes a mail with their ID in it, send it yourself, from anywhere:

```sh
curl -s https://dx.gamestao.com/forget -d '{"uid":"<their ID>"}'
```

**What goes, and when.**

| | |
| --- | --- |
| their rides on the ghost boards, `data/ghosts/` | at once, and once more with the night's pass |
| their batches in `data/events-*.ndjson`, those a page sent before it knew the ID too (found by their session) | at the first look after midnight UTC. It looks every five minutes and touches only days that are over, so at 03:20 and 03:40, when the backups copy, yesterday is clean |

It is done once. What comes in under the same ID on a later day, from a second device that still has the old save,
stays until somebody asks again.

**What is still owed** is in `data/forget.json`: `[{"uid":"…","day":"2026-12-26"}]`, the ID and the UTC day it was
asked for on.

- `[]`, or no file: nothing is owed.
- An entry with today's date waits for midnight.
- An entry with an earlier date, a quarter of an hour after midnight or after a start: the pass failed. `docker logs
  dx-collector` has a line `forget: …` with the reason, and it tries again every five minutes. A backup made
  meanwhile still has the player.
- `forget: the journal cannot be read` in the log: the file is broken, it counts as empty, and the next request
  writes over it. Copy it away first; the IDs in it can still be read by eye.

**To see that it is done**: the log says `forget: 1 request(s), 12 batch(es) deleted`, and on the box, in
`/home/deploy/dummy-brawl`, this names no file:

```sh
grep -rl '"uid":"<their ID>"' data
```

Before the night it still names the day files, and `forget.json`, which lets go of the ID last.

**What it does not reach:**

| | gone |
| --- | --- |
| the off-site copies in R2 (`server/watch/`), one archive a day with the ghost boards of that day in it | after `KEEP_DAYS` in `watch/rules.ts`, now **430 days**. How long it ought to be is for the owner to decide ("The off-site backup", below) |
| `dx-backup`'s copies in `./backups` | after `DX_BACKUP_DAYS`, 30 (the file goes on the 31st or 32nd day) |
| the fingerprints of checked purchases, `data/iap/claims.ndjson` | never. A hash of the ID is in every line, and without the line the pack could be claimed again. Whether it may stay after a request is an open question in `legal/` |
| what was pulled off the box to be read or restored: `telemetry-archive/self/` (`scripts/telemetry-pull.ts`), the folder of `scripts/watch.mjs fetch` | when somebody deletes it |

**After restoring a day from a backup, everybody who has asked since then has to be deleted again**, and nothing
here says who that was: a finished request leaves no trace but the two numbers in the log, because the file lets go
of the ID on purpose. Known are only the ones still in `forget.json` and the ones who wrote a mail. **This is a
gap**: a list that could be played back after a restore does not exist. The IDs that are known go in again, either
with the `curl` above (done the next night, five an hour per address), or all at once: while the collector is
stopped for the restore, write them into `data/forget.json` as above, with yesterday's date and beside what is
there already. The pass then runs within five minutes of the start. The file has to belong to `deploy`.

### The race relay (`/ws`, T15)

Real-time multiplayer (docs/多人帧同步方案.md §1.0, §4.1). The server never runs a race: it seats people,
stamps each seat's input onto a sim tick, sends the ticks to everyone in batches and compares the hashes
the clients report. `mpProtocol.ts` is the wire both ends import, like `wire.ts`.

- **Rooms.** `list` gives the rooms of your version not yet open; `quick` joins the fullest (a new one if
  there is none); `create` makes one with a six-digit code, `join` takes a code. A room opens 30 s after it
  was made, at once when the eighth person sits down, or when its host (the first one in) says `go`.
  `start` then gives everyone the seed, their seat and which seats the AI drives.
- **The metronome** sends `frames` every 33 ms, one tick each (30 Hz sim, 30 Hz net; §3.3.143, it was three
  ticks every 100 ms), and waits for nobody. Clients read both numbers from `start`. An input lands on the tick its arrival fell in (`frameBroadcast.ts`, from daydayup).
- **Hashes.** Every 150 ticks each client sends `hash`; the first that differs ends the race for all as
  `over desync`. A race ends `over finish` when every connected seat reported `done` on the same tick
  with the same hash, or `over cap` at 300 s of ticks, the relay's backstop.
- **Versions.** A socket says its SIM_VERSION in the URL; a room plays its maker's, and people of another
  version never see it or get in (`error version`). The relay itself runs no sim, so a collector deploy
  never has to wait for a game upload or the other way round.
- **Drops.** A socket that closes keeps its seat for 60 s: its bike holds its line with steer and buttons
  let go, the others are told `seat off`, and `resume` with the seat's key (sent only to that client in
  `start`) gives back the start and every tick it missed. After 60 s the seat has left (`seat gone`, and a
  `left` marker on a tick in the stream, so every client drops it on the same tick).
- **Limits** (`mpServer.ts`, on top of nothing being written down): 30 sockets opened per address a
  minute, 8 open per address, 2000 in all, 40 messages a second per socket (80 at once), 256 bytes a
  message, 200 rooms. The address is counted while its sockets are open and kept nowhere; nobody gives a
  name, a seat shows a random four-digit tag.
- **Memory only.** Rooms are in the process: a deploy or a restart ends every race in progress (the
  sockets close with 1012 and the clients go back to the menu). A lobby lasts 30 s and a race four
  minutes, so this is cheaper than anything that would survive a restart.

`wsock.ts` is a small WebSocket server of its own (text frames, ping/pong, close; no compression, no
fragments; a ping costs what a message costs), so the image still has no `node_modules`. `index.ts` loads the relay lazily like the ghost
board: on an image from before T15 `/ws` answers 503 and the rest runs as before.

No Caddy change is needed. The way in is still the tunnel: cloudflared passes WebSocket upgrades on to
`collector:8787` with no setting (Cloudflare's WebSockets switch, Network in the zone's dashboard, is on
by default and must stay on), and Caddy never sees this hostname. Cloudflare closes a connection idle for
100 s; a race sends thirty batches a second and the relay pings every 15 s, so none is ever idle that long.

To try it on this machine: `PORT=8799 COLLECT_DIR=<tmp> node server/main.ts`, then
`node server/mpDemo.ts ws://127.0.0.1:8799` races two clients through one game, with a drop and a resume.

### The switches (`/config`, P13)

What can be changed without an upload: an ad placement, a product or a department switched off, an event
switched off or moved. **No number can** (D9, the user, 12-25), the ads' daily caps included: the game drops
a file with a number where a switch belongs. The game asks once a session, after its title card is up, waits
two seconds at most, and carries on as built when anything is wrong (`src/remoteLoad.ts`).

What a switch does, and what it leaves alone:

- **`ads`**: the button is not drawn, the ad between races is not asked for. One that was on the screen already
  still plays and pays.
- **`products`**: it is not in the store; with none left there is no store from the next title card on. What was
  bought is still delivered and restored.
- **`depts`**: no door in the lobby, no row on the results card, no mention elsewhere. The department goes on
  underneath: its bonuses count, races settle in it, and the save is the one it would have been, so switching it
  back on needs nothing. This closes a page that is broken; it does not stop a rule that pays too much. With
  `licence` off the season's exam waits, and the player goes on racing where they are. The weekly ones (`rally`,
  `tower`, `league`, `hunt`) keep turning over: a week they are shut is, to the player, a week not played.

Nothing changes for a page that is open, and a session already past its title card keeps the switches it read.

The file is `/home/deploy/dummy-brawl/data/config.json` on the box (`/data/config.json` in the container). Every
key may be left out, and what is left out is as built:

```json
{
  "ads": { "double_cash": false },
  "products": { "cash_pack_small": false },
  "depts": { "hunt": false },
  "events": {
    "2026-12-28": false,
    "2027-01-04": { "first": "2027-01-05", "last": "2027-01-08" }
  }
}
```

- `false` is off; `true` is the same as leaving the name out.
- An event goes by the Monday (UTC) of its week. `first` and `last` are both days it runs, and both lie in that
  week, Monday to Sunday: the save keeps an event's score and prizes by its week, so it cannot move to another.
- One wrong value drops the whole file. A name the game doesn't have is passed over without a word.

To change it:

1. Write the file on your own machine and look it over: `npx tsx scripts/remote-check.ts config.json`. It names
   what is wrong, and every name the game doesn't have.
2. Copy it to the box under another name and move it into place, so nobody is handed half a file. It has to be
   readable by uid 1000 (`deploy`): `scp config.json <box>:/home/deploy/dummy-brawl/data/config.new`, then there
   `mv config.new config.json`. No restart, no deploy.
3. See that it is what goes out: `npx tsx scripts/remote-check.ts https://dx.gamestao.com/config`.

It reaches the sessions that start from a minute later on. A session already open keeps what it began with. To
undo it, take the line out, or the file away. `dx-backup` does not copy it and the retention does not delete it.

Without `EXPORT_TOKEN` set, `/export` and `/days` answer 404 — no token, no door — and collecting
carries on regardless, which is why a missing one is a warning in the log rather than a refusal to
start.

## No build step

Node 22.18+ runs TypeScript directly, stripping the types as it loads. There is no bundler, no
`node_modules` in the image and nothing to build before a deploy: the eighteen files (`main.ts`, `index.ts`,
`limits.ts`, `wire.ts`, `ghosts.ts`, `iap.ts`, `forget.ts`, `ops.ts`, `errorLog.ts`, the generated `verify.gen.ts`, and the relay's eight: `mpProtocol.ts`,
`mpClock.ts`, `frameBroadcast.ts`, `lobby.ts`, `matchRoom.ts`, `roomManager.ts`, `wsock.ts`, `mpServer.ts`)
are copied in as they are. That is why their imports name each other with the `.ts` extension, and why
`server/tsconfig.json` sets `erasableSyntaxOnly` — an enum or a parameter property would typecheck
and then crash in the container.

Run it locally the same way the container does:

```sh
PORT=8899 COLLECT_DIR=/tmp/dx EXPORT_TOKEN=local node server/main.ts
```

## Installing it on the box (once, by hand)

`Dockerfile` and `docker-compose.yml` decide what runs and with which mounts, so they never come from
CI. They are installed by hand, root-owned, and `ci-deploy.sh` refuses to deploy unless they still
hash to the values written into it (`server/deploy.test.ts` keeps those hashes equal to the files
here: edit either file and the test goes red until the hash is updated — which is the reminder to
install the file on the box again).

1. **Make the tunnel.** Cloudflare Zero Trust → Networks → Tunnels → Create a tunnel (Cloudflared),
   name it `dummy-brawl`. Add one public hostname: `dx` on `gamestao.com` → HTTP →
   `http://collector:8787`. Copy the connector token. The DNS record Cloudflare creates for it is
   orange-clouded, which is what we want here — the opposite of `bb.gamestao.com`, which has to stay
   grey so Caddy's ACME challenge works.

2. **Put the two secrets in `.env`.** Paste them yourself; they never go through a config file in this
   repo and never through CI's logs:

   ```
   DX_TUNNEL_TOKEN=<the connector token>
   DX_EXPORT_TOKEN=<a long random string you keep>
   ```

   From a shell that has a real Ctrl-D, that is a pipe:

   ```sh
   ssh blightbloom 'umask 077; cat > /home/deploy/dummy-brawl/.env; chown deploy:deploy /home/deploy/dummy-brawl/.env'
   ```

   From Windows it is easier to keep the file in the credential store beside the key and send it:

   ```powershell
   scp D:\cloud\dummy-brawl.env blightbloom:/home/deploy/dummy-brawl/.env
   ssh blightbloom 'chmod 600 /home/deploy/dummy-brawl/.env; chown deploy:deploy /home/deploy/dummy-brawl/.env'
   ```

   The export token is ours to pick — `python -c "import secrets; print(secrets.token_urlsafe(32))"`
   and keep the output. Neither value belongs anywhere in this repo.

3. **Install the three files**, root-owned so a deploy cannot replace them:

   ```sh
   scp server/Dockerfile server/docker-compose.yml blightbloom:/tmp/
   scp server/ci-deploy.sh blightbloom:/tmp/
   ssh blightbloom 'sudo install -o root -g root -m 644 /tmp/Dockerfile /tmp/docker-compose.yml /home/deploy/dummy-brawl/ &&
     sudo install -o root -g root -m 755 /tmp/ci-deploy.sh /home/deploy/dummy-brawl-ci-deploy.sh &&
     rm -f /tmp/Dockerfile /tmp/docker-compose.yml /tmp/ci-deploy.sh'
   ```

   Note the script lives *outside* `/home/deploy/dummy-brawl`: the deploy writes into that directory,
   so the thing deciding what a deploy may do must not be in it.

4. **Register the deploy key** in `/home/deploy/.ssh/authorized_keys`, forced to this one command:

   ```
   command="/home/deploy/dummy-brawl-ci-deploy.sh",restrict ssh-ed25519 AAAA... dummy-brawl-ci
   ```

   The pair is `D:\cloud\dummy_brawl_ci_ed25519`, beside Potion Siege's and fight's. Its private
   half goes into the repository secret below and nowhere else; `restrict` turns off the pty, the
   forwarding and everything but the one command.

## Deploying

```sh
tar czf - -C server main.ts index.ts limits.ts wire.ts ghosts.ts verify.gen.ts mpProtocol.ts mpClock.ts frameBroadcast.ts lobby.ts matchRoom.ts roomManager.ts wsock.ts mpServer.ts iap.ts forget.ts ops.ts errorLog.ts | ssh -i <deploy key> deploy@<COLLECTOR_DEPLOY_HOST>
```

The forced command is the only thing that key can run: it unpacks those eighteen files and nothing else,
checks the hashes and the `.env`, and restarts the containers — or exits 0 saying "unchanged" when the
files are already there and all three containers are up. CI does the same thing in
`.github/workflows/ci.yml`'s `deploy-collector` job, which stays switched off — and CI green —
until the repository has all three of `COLLECTOR_DEPLOY_KEY` (secret, the private half of the key
registered above), `COLLECTOR_SSH_KNOWN_HOSTS` (variable, the box's pinned host key line, so the
key and the payload go to this box or nowhere) and `COLLECTOR_DEPLOY_ENABLED = true`.

### T12: moving the box from four files to six (once)

The Dockerfile and `ci-deploy.sh` on the box decide which files a deploy copies, and both now name six.
They are root-owned, so this takes a hand, in this order:

1. Merge to main. CI deploys with the box's **old** script, which unpacks the four files it knows and
   ignores the rest; the new `index.ts` finds no `ghosts.ts` and `/g` answers 503. `/c` is unaffected.
2. Install the new `Dockerfile` and `ci-deploy.sh` exactly as in step 3 above (`docker-compose.yml` is
   unchanged, installing it again does no harm).
3. Deploy again: rerun the `deploy-collector` job (Actions → CI → Run workflow) or push anything to main.
   The new script unpacks six files, the hash check passes, the image is rebuilt with `ghosts.ts`, and
   `curl -s -o /dev/null -w '%{http_code}' "https://dx.gamestao.com/g?v=53&day=$(( $(date +%s) / 86400 ))&near=0"`
   says 204 (or 200 once a run is in).

Doing step 2 before step 1 breaks a deploy: the new script asks the tarball for `ghosts.ts`, which main's
CI does not send yet, and the unpack fails (the old containers keep running).

### T15: moving the box from six files to fourteen (once)

Done 2026-12-16. The same dance as T12, because the
Dockerfile and `ci-deploy.sh` on the box again name more files (the eight relay files). No Caddy file and
no compose change: `docker-compose.yml` is unchanged and `/ws` comes in through the tunnel like `/c`.

1. Merge to main. CI deploys with the box's **old** script, which unpacks the six files it knows; the new
   `index.ts` finds no `mpServer.ts` and `/ws` answers 503. `/c` and `/g` are unaffected.
2. Install the new `Dockerfile` and `ci-deploy.sh` exactly as in step 3 of the install above (the
   Dockerfile's hash is in the new `ci-deploy.sh`; `server/deploy.test.ts` keeps them in step).
3. Deploy again (rerun `deploy-collector`, or push anything to main). The image is rebuilt with the relay.
   Check from outside: `node server/mpDemo.ts wss://dx.gamestao.com` races two clients through the
   tunnel and ends with `OK` (before step 3 it fails to connect: the handshake gets 503).

As with T12, step 2 before step 1 makes deploys fail (the new script asks for files main does not send
yet) while the old containers keep running.

### P07: moving the box from fourteen files to fifteen (once)

Done 2026-12-29 (§3.3.271), for P10 and P14 as well: the box now has all eighteen files. The same dance as T15 with two differences:
`docker-compose.yml` changes too (it hands `IAP_VERIFY_URL` on), and `.env` gets a line. If T15 has not been
done by then, one pass does both.

1. Merge to main. CI deploys with the box's **old** script; the new `index.ts` finds no `iap.ts`, `/iap`
   answers 503 and the game treats that as no answer. Everything else is unaffected.
2. Add `DX_IAP_VERIFY_URL` (above) to `/home/deploy/dummy-brawl/.env`, and install the new `Dockerfile`,
   `docker-compose.yml` and `ci-deploy.sh` as in step 3 of the install above.
3. Deploy again. Check from outside, with a purchase that is none:

   ```sh
   curl -s https://dx.gamestao.com/iap -d '{"p":"playgama","id":"no_ads","who":"test","d":{"jwt":"x"}}'
   ```

   `{"v":"bad"}` means Playgama was asked and refused it, as it should. `{"v":"off"}`: the `.env` line did not
   arrive. `{"v":"late"}`: Playgama did not answer, or refused in a way `iap.ts` does not read as a refusal;
   look at `docker logs dx-collector` and at the endpoint itself before trusting the check.

## Reading the data back

```sh
curl -s https://dx.gamestao.com/days -H "authorization: Bearer $DX_EXPORT_TOKEN"
curl -s "https://dx.gamestao.com/export?day=2026-11-25" -H "authorization: Bearer $DX_EXPORT_TOKEN" > day.ndjson
```

One line per batch; a session's batches are joined on `sid`, a player's on `uid`. That is what the
`data-check` skill's per-player reading needs — twenty players a version, read in order — and it is
the reason this is a file and not a database.

## Backups and retention

`dx-backup` gzips the day before's file into `./backups` at 03:20 UTC and deletes the copies older
than `DX_BACKUP_DAYS` (30). The live files are kept 430 days: `KEEP_DAYS` in `index.ts`, checked on
the first batch of each UTC day, so there is no cron. The drafts of the privacy policy in `legal/` name these
numbers: change one here and the page has to change with it. Nothing is promised to anyone yet, because no page
is published.

A day's file stops growing at 512 MB (`MAX_FILE`) and `POST /c` then answers 507: a flood cannot fill
a disk three other games are on. `/health` answers 503 below 256 MB free, which is what the
healthcheck is there to catch.

### What no backup holds

`dx-backup` copies the day's events file and nothing else; the off-site archive (below) takes the events, the ghost
boards and `config.json`. Two files are in neither, and exist once, on this disk:

| File | When the disk is lost |
| --- | --- |
| `data/iap/claims.ndjson` (`iap.ts`) | the record of which purchases have been claimed, and by whom, is gone. A purchase of a cash pack that was already used passes the check once more, for whoever brings it first. Honest players notice nothing: theirs is asked about again and claimed again. A new file starts with the next purchase; nothing else depends on the old one |
| `data/forget.json` (`forget.ts`) | the requests of the day are gone. Those players were told it is taken care of, and their earlier days come back with the restore, with nothing left to say that they should go |

## The watcher: alerts, off-site backup, daily digest (P14)

`server/watch/` is a Cloudflare Worker, `dummy-brawl-watch`. It runs outside this box because a box that is
down cannot say so. A cron starts it once a minute; it has no address of its own. Configured in
`wrangler/watch.jsonc`, on the free plan, deployed by hand (`node scripts/watch.mjs deploy`), never by CI.

| File | What is in it |
|---|---|
| `watch/worker.ts` | asks the box, copies the days, sends the mails |
| `watch/rules.ts` | what counts as wrong, and when it is over |
| `watch/mail.ts` | the words of the mails |
| `ops.ts`, `errorLog.ts` | the box's side: `/ops/status`, `/ops/digest`, `/ops/backup` |
| `restore.sh` | puts backups back into a data folder |

### What it mails about

| Fault | Begins | Is over |
|---|---|---|
| Down | `/ops/status` and `/health` fail three times, 30 s apart. The mail says which: 530 is the tunnel or the whole machine, 502 is the collector alone | answers for 3 minutes |
| Disk | under 10% free, or the data folder takes no file, or `/health` says "no room" | 12.5% free for 10 minutes |
| Errors | in the last 6 hours at least 3 people, at least 25% of those who came, and at least 3 times the share of the 7 days before | under 15%, or one person, or near the usual share, for 30 minutes |

One mail when a fault begins and one when it is over. The wait before "over" doubles each time the same
fault comes back within a day (4 hours at most), so a server going up and down all night is a few mails and
not a hundred. A mail that could not be sent is tried again the next minute. From the stop to the mail is
under three minutes at worst: one minute until the next look, 48 s of timeouts and 60 s of pauses.

Slow frames, slow starts and a missing WebGL (`SOFT` in `errorLog.ts`) are in the digest and never raise an
alarm. With 30 to 60 people a day the error alarm is as quick as three people running into the same trouble,
which can be hours.

The digest comes after 06:10 UTC, in Chinese: people, errors in numbers and words (new ones first), saves that
could not be written by which copy (`save`, `bak`, `broken`), the day's faults, the disk, the backup. An error new
that day comes with its stack when the client sent one (`error_stack`, function and script names only). No ids: `errorLog.ts`
takes ids, addresses and mail addresses out before anything leaves the box. **A morning without it means the
watcher itself is dead.** If the box gives no figures by 10:00 UTC the digest goes out and says so.

### Setting it up (once, by the owner)

1. In the Cloudflare dashboard: let the Email Service send for `gamestao.com`, add the address the alerts
   go to as a destination address and click the link in the mail it sends, and turn R2 on (it asks for a payment
   method; 10 GB are free and a day here is a few hundred kB).
   If it says the domain already has other mail records, use its option for sending only.
2. `npx wrangler login`, then `node scripts/watch.mjs setup`: makes the bucket, deploys, and asks for the
   two secrets, `ALERT_TO` and `EXPORT_TOKEN` (the `DX_EXPORT_TOKEN` in the box's `.env`). They are typed into
   wrangler and kept in Cloudflare, nowhere in this repo. The first digest comes within a quarter of an hour.
3. Update the box: `Dockerfile` and `ci-deploy.sh` name `ops.ts` and `errorLog.ts`, and `forget.ts` (P10, `/forget`).
   With P07's `iap.ts` that is eighteen files, and a deploy by hand has to send all eighteen: the list is `FILES`
   in `ci-deploy.sh`. The same dance as T12, T15 and P07 and in the same order: merge, install the files by hand,
   deploy again; if P07's has not been done yet, one pass does both. P14 itself changes nothing in the compose file
   and puts no new secret on the box; the collector's memory limit stays 128 MB.

Step 3 is done (2026-12-29, §3.3.271); 1 and 2 are not. Steps 2 and 3 go in either order. Until step 3 `/ops/*` answers 503 and the watcher uses `/health`: it knows up
from down and a full disk, the digest says what is missing, and there is no off-site backup yet.

### The off-site backup

From 03:40 UTC every finished day the box has and the bucket `dummy-brawl-backups` has not is copied to
`day/YYYY-MM-DD.tar.gz`, one a minute, so a gap or the whole history fills by itself. An archive holds that
day's events and the ghost boards and `config.json` as they were when it was packed; `iap/` and `forget.json` are not
in it ("What no backup holds", above). R2 checks its SHA-256 on arrival.
Kept **430 days**, like the live files. The bucket is private and has to stay so (no r2.dev address, no
custom domain): the events carry the players' anonymous ids. For the same reason an archive never goes into
this repository or a GitHub artifact.

**Open, for the owner to decide before the bucket is made**: `/forget` (P10) cleans the box before 03:40, so a day
copied after it is clean, but days already in the bucket keep the player until they expire, and restoring one brings
the player back. The draft privacy page leaves the number open. The game itself already says 30 days to whoever deletes
their records (`dtRecTip` in `src/i18n/about/`, 15 languages). Either `KEEP_DAYS` in `watch/rules.ts` becomes 30, or
those texts say 430. Where the bucket lies is open too: `setup` names no region, and that cannot be changed later.

`dx-backup` stays as it is: it is the quick copy for a file deleted by mistake, on the same disk.

### Restoring

```sh
# on a desk signed in to Cloudflare; without dates it is the last 30 days
node scripts/watch.mjs fetch restore 2026-11-25 2026-12-24
scp -r restore server/restore.sh blightbloom:/tmp/
# on the box, as deploy
cd /home/deploy/dummy-brawl && docker compose stop collector
sh /tmp/restore.sh data /tmp/restore/*.tar.gz
docker compose start collector
rm -r /tmp/restore /tmp/restore.sh
```

`restore.sh` reads every archive to its end before it writes anything, takes the boards and the config from the newest one, and
never replaces a file that is there: a file that differs is kept, named, and the exit code is 3. Who asked to be deleted
since the archive was made is back with it: "Deleting a player's records" says what to do, before the collector is started. After losing a
disk, install the box first ("Installing it on the box"), then restore into the empty `data`. What is lost is at
most the time since the last archive: today, and before 03:40 UTC yesterday too.

### The drills, as run on a desk (2026-12-25)

`server/main.ts` as its own process on a made-up week (`watch/sample.ts`), and the Worker in `wrangler dev`, which runs
Cloudflare's own runtime and writes a mail to a file instead of sending it.

| Drill | What happened |
|---|---|
| Stop and start | process killed; mail "服务器连不上" after 71 s (up to a minute more live, for the next look). No second mail while it was down. Started again; mail "服务器恢复了" after 181 s, of which 180 are the calm it waits for |
| Restore | 8 days copied to the local bucket in 8 looks; fetched with `wrangler r2 object get`; `restore.sh` into an empty folder: "restored 10 file(s)" in 4 s; all 10 the same byte for byte as the originals |
| The same on Linux | the sixteen files of the image in `node:22.23.4-alpine` with 128 MB, as `node`: `/ops/status` and `/ops/backup` answer, one day restored with its own `sh`, the events file identical |

Not tried yet, because they need the owner's account and yes: a real mail, the real bucket, the 530 and 502 of the
real tunnel, and the same stop on the live box. To run the Worker here:

```sh
PORT=8787 COLLECT_DIR=<tmp> EXPORT_TOKEN=test node server/main.ts
npx -y wrangler@4.118.0 dev -c wrangler/watch.jsonc --test-scheduled --var SERVER:http://127.0.0.1:8787 --var ALERT_TO:alerts@example.com --var EXPORT_TOKEN:test --port 8788
curl "http://127.0.0.1:8788/__scheduled?cron=*"     # one look; the mail's text is in the file it names
```
