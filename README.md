# PoE Central

A personal Path of Exile 2 site for a few friends: accounts, saved builds, build check, upgrade advisors, currency atlas, Shadow codex, glossary and prices.

## Online, with Coolify

1. **New resource → Public repository**, paste this repository's address, branch `main`, and choose **Compose** as the build strategy. The file is `/docker-compose.yml`.
2. Under **Domains**, give the `app` service your address with the port the app listens on, such as `https://poe.example.com:3737`. Visitors still use the normal address without the port.
3. **Deploy.** The first build takes several minutes and wants about 2 GB of free memory.
4. Under **Environment variables**, `SERVICE_PASSWORD_INVITE` is the invite code. Everyone needs it to register, you too. Change it to something easier to share if you like, then deploy again.

Accounts, builds and plans live in the `saved` volume and survive every deploy. Back up that volume. Deleting the resource together with its volumes deletes them.

| Variable | For |
|---|---|
| `POB_VERSION` | The Path of Building release that does the calculations. Raise it after a new release and deploy again. |
| `POE_CENTRAL_URL` | The site's address. Coolify fills it in. Set it by hand only if the site says it does not know its address. |

## On a Mac

    npm start

Then open http://localhost:3737. After changing code, run `npm run build` first. `npm run dev` rebuilds as you edit.

First time on a new machine, in this order: `brew install luajit zstd imagemagick`, `npm install`, `npm run setup`, `npm run build`. Needs Node 22.13 or newer.

## Accounts and builds

Everyone makes an account with a username and password (Better Auth, stored in `data/central.db`). The first account takes over whatever was saved before accounts existed. Everyone can look at everyone's builds and guides (`readSnapshot`), but only change their own (`getSnapshot`, `owned` in `lib/db.ts`). Plans are private. The build and version chosen in the list above every page (`components/picker.tsx`) are remembered per account.

- A build is one character with its versions. Sync on the Builds page adds a version when something changed. Path of Exile's own character sync is closed to new apps (checked 25 Dec 2026), so a sync is a fresh code from poe.ninja.
- Forgotten password: `node --experimental-strip-types scripts/reset-password.ts <username>`, online from the Terminal tab of the `app` service in Coolify.
- On a Mac the app answers only that Mac and registering is open. Online, registering takes the invite code, and without a code on the server it is closed.

## Keep it current

| What | How |
|---|---|
| Prices | Refreshed hourly when you open the site, or with the button on Market |
| Calculations, gems, ascendancies, uniques, glossary | `npm run setup` after a new Path of Building release, then restart. Online: `POB_VERSION` |
| Item and gem picture names | Together with the currency facts, or `node --experimental-strip-types scripts/refresh-icons.ts` |
| Passive pictures | `npm run setup` |
| Currency facts | The update button at the bottom of the Currency atlas, or `node --experimental-strip-types scripts/refresh-library.ts`. `data/library.json` and `data/icons.json` are in git, so committing them updates the online site too, which matters when the wiki refuses the server |

Balance hotfixes reach the calculations only once Path of Building ships them.

## How it fits together

- `engine/` runs the official Path of Building (PoE2) code with LuaJIT. The app talks to it over JSON lines (`engine/worker.lua`).
- "How it works" has two halves. `cmds.without` and `cmds.mana` in `engine/worker.lua` measure by taking one thing away (or adding one) and recalculating. `lib/how.ts` sorts the game's own sentences about Glory, Darkness, Rage, Combo and charges into gives, keeps, spends and works against. `lib/howview.ts` puts both together for the page.
- After an engine update run `npm test`: besides the Upgrades tools it checks "How it works" on the six made-up builds in `tests/builds`, and changed game wording shows up there first.
- `lib/checks.ts` holds the "fix next" rules, `lib/classify.ts` the currency grouping. `npm test` covers the rules.
- `data/central.db` holds accounts, builds and plans (online: `/saved/central.db`). Back up this file. It is not in git, and neither are game pictures: `npm run setup` or the container build unpacks the passive ones, and the visitor's browser loads item and gem pictures from the wiki.

## Upgrades and guides

- `engine/gear.lua` rates worn pieces, tries runes and prepares the trade search. `engine/respec.lua` looks for points to move: a greedy search with swaps, so it finds a good plan, not a proven best one. The winner is applied and calculated from the start before it is shown. `lib/gear.ts` turns both into what the page says.
- `lib/trade.ts` only builds a link. The app never sends a request to the trade site. If the site changes its links, edit that file.
- `engine/guide.lua` and `lib/guide.ts` read the game's own `.build` guide files and compare them with a build. A guide is stored with the build it was added to and can be seen by whoever may see that build.
- While it calculates, the engine sends `progress` lines from its real loops (`tick` in `engine/worker.lua`). `lib/progress.ts` keeps them per request and `components/working.tsx` shows them. After 30 seconds of silence (60 while reading a build) the engine is restarted. A new slow command should call `tick`.

## Sources

Calculations and game text: Path of Building Community (MIT). Prices: poe.ninja public economy API. Item facts, item and gem pictures: poe2wiki.net (CC BY-NC-SA). Passive pictures: Path of Building. Game art belongs to Grinding Gear Games. Respec search, rune swaps and guide reading follow [Path of Assistant](https://github.com/ariftahab/path-of-assistant) (MIT, see `NOTICE.md`). Not affiliated with or endorsed by Grinding Gear Games.
