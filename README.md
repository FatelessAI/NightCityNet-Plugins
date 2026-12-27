# NightCityNet Plugins

The plugin hub of NightCityNet, the mod that lets the people of Cyberpunk 2077's Night City talk.

A **plugin** is a bundle containing any combination of:

- **Prompt pieces** (`.prompt`) — text that is added to what characters are told before they speak
- **Triggers** (`.yaml`) — rules that let a character react when something happens in the game
- **Knowledge packs** (`.sknpack`) — facts about the world, and who knows them
- **Idle activities** (`idle/activities.json`) — what characters do when nobody asks anything of them

A **listing** is an entry without files: a link to a mod that is hosted somewhere else.

## Browsing, installing and publishing

All three are done from inside NightCityNet. Browsing and installing need no account; publishing needs a fateless.ai account. How publishing works, and what the review checks, is in [CONTRIBUTING.md](CONTRIBUTING.md). What makes a good plugin is in [docs/AUTHORING.md](docs/AUTHORING.md).

Installs are counted by [fateless.ai](https://fateless.ai), without an account or any identifier. Signed-in players can endorse a plugin, one vote per account. `build-index.yml` copies both numbers into `index.json` once an hour. When fateless.ai cannot be reached, the old numbers stay, and `stats_as_of` says how old they are.

## Repository structure

```
hub.json                    # this hub's settings: its folders, version key and reserved author
index.json                  # written by build-index.yml, never by hand
bans.json, curated.json, hidden.json
schemas/                    # what a manifest and each kind of file may contain
docs/AUTHORING.md           # the guide the review judges by
reference/                  # some of NightCityNet's own files, for comparison
tests/                      # tests of hub.json and the schemas
plugins/
  {author}/
    {plugin-slug}/
      manifest.json                              # required
      prompts/submodules/{section}/*.prompt      # optional
      triggers/*.yaml                            # optional
      knowledge/*.sknpack                        # optional
      idle/activities.json                       # optional
      cover.png                                  # optional, named by the manifest's image
```

### Folders

| Folder | Files | Where a file goes | Per-file cap |
|---|---|---|---|
| `prompts/` | `.prompt` | `submodules/<section>/`, the name starts with a number. Sections: `character_bio`, `johnny`, `knowledge`, `persona`, `role`, `rules`, `situation` | — |
| `triggers/` | `.yaml` | directly in the folder; the file name is the trigger's `name` | 32 KB |
| `knowledge/` | `.sknpack` | directly in the folder | 1 MB |
| `idle/` | `.json` | one file, `activities.json` | 32 KB |

A plugin holds at most **2,900 files** and **16 MB** in total, its manifest and cover image included.

`min_host_version` in the manifest is the lowest NightCityNet version the plugin needs.

When NightCityNet reads a new folder or a new prompt section, `hub.json` has to name it first, with a schema if its files should be checked. Until then the review refuses such a file.

### Official content (`plugins/nightcitynet/`)

The author name `nightcitynet`, and every name that starts with `nightcitynet-`, is reserved for NightCityNet's own plugins. Maintainers push a new one to `main`. A fix for an existing one may be a pull request; it is checked like any other, and a maintainer always reviews it.

## The scripts

This repo has no scripts of its own. The hubs of all games share the scripts in [SkyrimNet-Plugins](https://github.com/FatelessAI/SkyrimNet-Plugins) (`.github/scripts/`). They read a hub's rules from its `hub.json` and `schemas/`. The keys of `hub.json` are explained in that repo's [TESTING.md](https://github.com/FatelessAI/SkyrimNet-Plugins/blob/main/TESTING.md).

To run this hub's tests, clone both repos side by side and install the scripts' packages:

```
cd SkyrimNet-Plugins/.github/scripts
npm ci
```

Then, in this repo's folder, with `HUB_DIR` set to this folder and `VALIDATOR_DIR` set to the SkyrimNet-Plugins folder (both as full paths):

```
node --test ../SkyrimNet-Plugins/tests/repo-tree.test.mjs tests/rules.test.mjs
```

`tests.yml` does the same on GitHub when the settings, schemas, tests or reference files change, and by hand from the Actions page.

## Review process

Every submission is checked by the script and then reviewed by a Claude agent, which runs outside this repo. It looks for spam, forbidden content, obfuscation and a wrong NSFW flag, and then judges the plugin by [docs/AUTHORING.md](docs/AUTHORING.md). An approved plugin is merged automatically. One that needs changes is closed with feedback, so that it can be published again. When the agent is unsure, SkyrimNet's Community Plugin Moderators decide. A new listing, or one with a changed link, is always looked at by a person, because the agent cannot check where a link goes.

### Bans (maintainers)

`bans.json` on `main` is this hub's one ban list. Two checks read it: fateless.ai refuses a banned account before it can open a pull request, and the script fails any pull request whose manifest author is banned. A ban here does not count on another game's hub.

```json
{ "schema_version": 1, "bans": [{ "author": "someone", "reason": "spam", "expires_at": "2027-01-01T00:00:00Z" }] }
```

An entry may also be a bare string or use `username` instead of `author`. Names match case-insensitively with `_` and `-` treated alike, so `Some_One` bans `some-one`. `expires_at` is optional; once it passes, both checks let the entry lapse. A missing or unreadable date means the ban is permanent.

### Hiding, curating and removing (maintainers)

- `hidden.json` lists plugins that stay here but are not shown: `{ "id": "plugins/someone/some-plugin", "reason": "...", "hidden_at": "2027-01-01T00:00:00Z", "moderator": "..." }`.
- `curated.json` lists recommended plugins: `{ "id": "plugins/someone/some-plugin" }`.
- The workflow "Delete plugin (admin takedown)" removes a plugin and rebuilds the index in one commit.

## NSFW content

NSFW plugins are allowed and are announced only in age-restricted channels. Every manifest must declare `"nsfw": true|false` accurately — mismatches are an automatic reject reason.

## License

Every plugin here is published under the [NightCityNet Plugin License](LICENSE.md). Authors keep their copyright. The hub and NightCityNet may distribute plugins with credit. Users may install, use, and modify them for their own game, but not share them. Fixed or extended versions may be published back to the hub, credited to the original author. Plugins are for NightCityNet only. LICENSE.md opens with a plain-English summary, followed by the license itself.
