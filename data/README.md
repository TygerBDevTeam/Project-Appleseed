# Maintaining beta data

The starting dataset targets public beta 0.115.0. It includes six standard starter decks, 707 distinct card names, 315 relic names and 67 potion names. Strike and Defend each use one shared record. Relics and potions are searchable names. Strategy rules cover selected interactions.

## Sources and scope

The pack stores names, numeric facts and normalized mechanical tags. It does not contain game artwork, code or verbatim card descriptions. Cross-check each update against the developer's public notes. Reference material for this build includes the following.

- [0.115.0 changes](https://sts2.untapped.gg/en/patch-notes/v0.115.0?tab=notes), [0.114.0 changes](https://sts2.untapped.gg/en/patch-notes/v0.114.0?tab=notes) and [0.113.0 changes](https://sts2.untapped.gg/en/patch-notes/v0.113.0?tab=notes)
- [STS2 Info Hub cards](https://wiz.jock.pl/sts2/cards/), [relics](https://wiz.jock.pl/sts2/relics/) and [potions](https://wiz.jock.pl/sts2/potions/)
- [Character and Ascension reference](https://teemo.dev/game-design/slay-the-spire-2/wiki/characters/), [Fool card reference](https://mgn.gg/slaythespire2/fool-cards) and [starter decks](https://mgn.gg/slaythespire2/the-fool)

The visual scanner in `app/icons.js` uses color and shape fingerprints for a subset of inventory icons. Reference sources include Wanwiki [relics](https://spire2.wanwiki.com/en/relics) and [potions](https://spire2.wanwiki.com/en/potions), the [All Things How potion guide](https://allthings.how/every-potion-in-slay-the-spire-2-and-what-it-does/) and the Acer Corner guide to non-class-specific relics. Changes to these fingerprints require an app release.

Base mechanics and tags support comparison. They are not a complete game simulation. Retain explicit beta overrides when a source lists only main-branch values. For example in 0.115.0 Fear is a Skill, Death March costs zero and Sow costs two. Check reworks, co-op restrictions, removals, renames and upgrades separately.

## Publishing changes

1. Edit `data/pack.json` as UTF-8 JSON. Use the exact game version without a leading v for `patch` and an increasing positive `revision` within the same patch. Never reuse an existing patch and revision identifier.
2. Preserve schema 1 for compatible changes. Each card requires a unique name, a pool, a lower-case type and rarity, a string cost, a co-op boolean and a tag list. Optional damage, block and hits are numbers. Set unplayable cost to an em dash. The starter deck uses repeated names. Keep the name lists consistent.
3. Update tests for new values. Changes to mechanics, character support or names hardcoded in scoring logic require an application release. Retain compatibility with older packs for in-progress runs.
4. For a data-only release run `.\release.ps1 -DataOnly`. For a complete build run `.\release.ps1 -BrowserTest` after bumping the app version. Publish `data/pack.json` and `dist/updates.json` together on main. Include the executable and source on application releases. The manifest hash must reflect the exact published bytes. The release script does not upload anything.
5. Verify Settings can retrieve the manifest and accept the pack, and that an existing run still uses the previous data. An unreachable index is not evidence that the pack is current.

The app only downloads data after a user requests it. Changes to the published game rules require review and an updated pack. A newly announced beta never silently replaces a player's current strategy data.
