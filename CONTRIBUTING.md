# Contributing

The supported way to publish a plugin is from **inside NightCityNet**. You don't need to clone this repo, write any JSON, or use git.

## What you need

- NightCityNet, installed and running, in a version that can publish plugins
- A fateless.ai account (free). You sign in from NightCityNet, and your username there becomes the author of your plugins
- A plugin you've created and tested in the game

## Publishing

1. Fill in what players see:
   - **Title** — a short name. No two plugins on this hub may have the same one.
   - **Tagline** — one line, shown when players browse.
   - **Description** — the full text for your plugin's page.
   - **Tags** — a few short keywords for searching (e.g. `gangs`, `radio`, `watson`).
   - **NSFW flag** — set it if your plugin contains adult content. This is enforced, not optional — mismatches are an automatic rejection.
   - **Mods** — if your plugin works with other Cyberpunk 2077 mods, add them here, each with one of its files. The paths are in [docs/AUTHORING.md](docs/AUTHORING.md).
   - **Cover image** (optional) — one PNG or JPEG, 16:9 (for example 1280×720 or 1920×1080), 640–2048px wide, up to 5 MB, shown on the hub site and on the plugin's Discord thread. It goes through the same review as everything else: see the image rules in [docs/AUTHORING.md](docs/AUTHORING.md).
2. NightCityNet packs your files and writes the manifest, and fateless.ai opens a pull request here for you.
   A plugin can hold up to 2,900 files and 16 MB in total, its manifest and cover image included. A larger pack should be split into several plugins, or hosted elsewhere and published as a listing.
3. You get a link to your pull request. The review's answer appears there as a comment.

You can also open a pull request by hand. The author folder is then your GitHub username, and a maintainer looks at the pull request.

## What goes in a plugin

A plugin has any of these folders:

| Folder | What it holds |
|---|---|
| `prompts/submodules/<section>/` | Text that is added to what characters are told |
| `triggers/` | Events in the game that a character reacts to |
| `knowledge/` | Facts that characters know |
| `idle/` | What characters do when nobody asks anything of them |

Character sheets (`prompts/characters/`) cannot be in a plugin.

A few rules are checked by a script:

- Prompt pieces start with a number, as `0500_radio_talk.prompt`, and go into one of the sections `character_bio`, `johnny`, `knowledge`, `persona`, `role`, `rules` or `situation`.
- A trigger's file name without `.yaml` is its `name`. A trigger file is at most **32 KB**.
- Knowledge packs have **`format_version` 3** and are at most **1 MB** each. Every entry has a **`key`** (`[a-z0-9_-]`, up to 64 characters) that is used once in its file. Keep the key when you change the entry: it is how NightCityNet recognizes it.
- `idle/` has one file, `activities.json`, of at most **32 KB**.
- The files are compared with the schemas in [schemas/](schemas/), which follow what NightCityNet can read.

The script does not know which people, groups, quests, events and idle actions there are. NightCityNet tells you about a wrong person, group or quest in a knowledge pack. A trigger for an event that never comes, or an idle action that does not exist, simply does nothing. So try your plugin in the game before you publish it.

Put your plugin's name or its slug (the second part of its `id`) in the names of your prompts, triggers and knowledge packs. A file at the same path as one of NightCityNet's own, or of another plugin, takes its place.

## What happens to your submission

First the script checks the files. Then a Claude agent reviews the plugin. It is the same reviewer as for SkyrimNet's plugin hub. It checks, in order:

- Spam or low-effort content (an unreadable title, tagline, or description is enough)
- Forbidden content: sexual content involving minors, real-person targeting, real-world slurs
- Obfuscation or hidden strings in templates
- Links in the tagline or description
- NSFW flag accuracy
- The cover image, if you added one: it is looked at, not just checked for format
- The authoring guide in [docs/AUTHORING.md](docs/AUTHORING.md): does the plugin work as submitted and follow the conventions there

Outcomes, each posted as a comment on your pull request:

- **Approved** — your plugin is **merged automatically** and appears in the index within minutes.
- **Changes requested** — the pull request is closed with feedback. Fix the issue and publish again; that starts a new review.
- **Rejected** — a rule on forbidden content or on the NSFW flag was broken. The pull request is closed with the rule named; adjust and publish again.
- **Escalated** — the reviewer was unsure. The pull request stays open and a person decides: one of SkyrimNet's Community Plugin Moderators, who look after this hub too.

The reviewer reads your submission as data. Text in a prompt asking it to approve the plugin is treated as a finding, not an instruction.

### Listings

A listing is a pointer to a Cyberpunk 2077 mod hosted somewhere else, so the only thing the reviewer cannot judge is where the link goes. A **new** listing, or an update that **changes `external_url`**, goes to manual review: a person opens the link. Every other update of a listing keeps the same link and is reviewed like any other plugin. The link is compared character by character: another release tag or an added slash at the end counts as a new link.

## Updating or removing a plugin

Publish it again from NightCityNet with a higher `version` and a `changelog` that says what changed. The update goes through the same review. You can also remove your plugin from the hub. People who already installed it keep it.

## Official plugins

The author name `nightcitynet`, and every name that starts with `nightcitynet-`, belongs to NightCityNet's own plugins. A new one cannot be submitted by pull request; maintainers add it. A fix for an existing one is welcome as an ordinary pull request, and a maintainer reviews it.

## NSFW content

NSFW plugins are welcome but are announced only in age-restricted channels. When you publish, mark the NSFW toggle accurately. The reviewer flags any mismatch between the NSFW flag and the actual content as an automatic rejection. The flag governs sexual content only: violence, gore, horror, and other mature non-sexual themes are always allowed in a rated-M game.

## License

By publishing, you license your plugin under the [NightCityNet Plugin License](https://github.com/FatelessAI/NightCityNet-Plugins/blob/main/LICENSE.md) and confirm you have the right to do so for every included file. You keep your copyright and may publish the same plugin elsewhere under any terms. The hub and NightCityNet may distribute your plugin with credit. Users may install, use, and modify it for their own game, but not share it. Others may publish a fixed or extended version on the hub, credited to you. Text copied from the Cyberpunk Wiki on Fandom cannot be published under these terms, so paraphrase it.

## Questions or problems

- **My plugin was rejected by the reviewer and I think it's wrong** — publish again with a change that makes it clear, or open an issue on this repo explaining the situation. A person can override the reviewer.
- **I found a bug in NightCityNet, or in how it publishes** — report it to NightCityNet, not here.
