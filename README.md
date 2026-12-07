<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/banner-dark.webp">
  <img src="docs/readme/banner-light.webp" width="100%" alt="grokbot-exporter: one Grok Bot with its chats, skills, routines and cloud files goes to an export folder with a manifest.json that holds a SHA-256 for each file">
</picture>

# grokbot-exporter

Export your Grok Bot chats, profiles, skills, routines and files to a private folder. A checksum manifest shows that the export is complete.

<img src="docs/readme/demo.webp" alt="Capture two bots, pull cloud files, check the export, then find a changed file" width="100%">

## Why

- **All your bot data.** Chat history, profiles, skills, routines, tasks, channels, memories, files and library documents.
- **Read only.** Capture uses a copy of your profile in a separate headless app. It does not send prompts or change schedules.
- **Proof of a complete export.** `check` compares each file with its SHA-256 checksum and stops on a changed, missing or extra file.
- **Safe to resume.** An interrupted capture keeps the saved pages. Run the same command again to continue.
- **Slow on purpose.** Reads are at least 0.5 seconds apart. The tool does not retry a failed read.
- **Optional migration.** The [OpenMaus adapter](grokbot_exporter/adapters/openmaus/README.md) converts, imports and verifies an export.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/check-dark.webp">
  <img src="docs/readme/check-light.webp" width="100%" alt="One byte is added to reader-transcript.json. check reads each file against manifest.json and stops with Export checksum failed: reader-transcript.json">
</picture>

## Quick start

You need Linux, Python 3.11 or later, Node.js 22 or later, [Playwright CLI](https://www.npmjs.com/package/@playwright/cli) and the Grok Bot desktop app, signed in. The tool is checked with Grok Bot 0.70.2.

```sh
git clone https://github.com/StefMVP/grokbot-exporter.git && cd grokbot-exporter
python -m venv .venv && . .venv/bin/activate && pip install .
npm install -g @playwright/cli@0.1.19

grokbot-exporter launch-source --app '/opt/Grok Bot/grok-bot' \
  --profile "$HOME/.config/Grok Bot" --session grok-export \
  --output "$HOME/grok-export-private/browser"
grokbot-exporter capture --session grok-export --output "$HOME/grok-export-private/export"
grokbot-exporter check --source "$HOME/grok-export-private/export"
grokbot-exporter stop-source --output "$HOME/grok-export-private/browser"
```

The export is in `~/grok-export-private/export`. Start with `manifest.json`: it lists each bot, each file and each read error.

## Try it without Grok Bot

```sh
python scripts/demo.py
```

The demo runs the real commands on fictional sample data in a temporary folder. The local test doubles from `tests/` stand in for Grok Bot and OpenMaus. You need only Python and Node.js.

<details>
<summary><b>Cloud files</b></summary>

Files in a bot's cloud workspace are not in the chat history. To export them:

1. Run [cloud_export.py](grokbot_exporter/cloud_export.py) in the bot's cloud terminal. It writes `/workspace/.grokbot-export`. It skips `.git`, `node_modules`, `.env` files and secret files, and saves each SQLite database as a copy and as JSON.
2. Before `stop-source`, pull the files and recover chat files that are not in the cloud export:

```sh
grokbot-exporter pull-cloud --session grok-export --bot-id BOT_ID --output "$HOME/grok-export-private/export"
grokbot-exporter recover-files --session grok-export --source "$HOME/grok-export-private/export"
grokbot-exporter check --source "$HOME/grok-export-private/export"
```

`BOT_ID` is the `id` of that bot in `roster.json`.

</details>

<details>
<summary><b>Reading pace</b></summary>

The default is 1.0 second between reads, with up to 30% random extra time. Set `--delay` on `capture`, `pull-cloud` and `recover-files` to go slower. The tool refuses a delay below 0.5 seconds. `capture --only NAME` reads one bot; give it more than once for more bots.

</details>

<details>
<summary><b>Export files</b></summary>

| File | Contents |
| --- | --- |
| `roster.json` | The bots and their profiles |
| `BOT-setup.json` | Skills, routines, tasks, channels, memories, files, plugins and documents of one bot |
| `BOT-transcript.json` | The full chat history of one bot |
| `capture-summary.json` | Entries, pages, skills and routines for each bot |
| `cloud/` | Cloud workspace files and recovered chat files |
| `manifest.json` | Size and SHA-256 of each file, completeness and read errors |

</details>

<details>
<summary><b>Security</b></summary>

- The export and the browser folder contain your data. The browser folder also contains your sign-in credentials. Keep both private. The tool makes them readable only by you (folders `0700`, files `0600`).
- `launch-source` copies the profile files it needs. It does not open or change your desktop profile.
- `stop-source` stops only the process that it started. It checks the process ID against the saved command line first.
- `pull-cloud` refuses archive entries with absolute paths, `..` or links.
- The OpenMaus adapter connects only to a loopback `http` URL.

</details>

## Develop

```sh
python -m unittest discover -s tests -v                   # about 80 seconds, no app needed
CHROMIUM=/usr/bin/chromium node scripts/readme-media.mjs  # remake docs/readme/demo.webp
```

The media script needs Node.js Playwright and ffmpeg. The banner and figures are HTML in `docs/readme/hero` and `docs/readme/figures`. Render them with `design media media.toml` in each folder.

## License

[MIT](LICENSE)
