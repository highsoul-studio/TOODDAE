# Changelog

Each section is also the text of the matching GitHub release.

## 1.1.1

### Changed

- **Set → Support and sponsor** now links to the [HIGHSOUL STUDIO Ko-fi page](https://ko-fi.com/highsoulstudio), where you choose the amount. The Stripe payment links and the three fixed steps are gone.

## 1.1.0

**A friendlier TOODDAE:** a first-run tour, reminders you see on the screen, an assistant that gets more done, and notes in sections. Everything is available in English, 한국어, 日本語 and 中文.

### Highlights

- **First-run tour.** A one-minute walk through the app opens once. Replay it from **Set → Help**.
- **Reminders on the screen.** Choose a top banner, a bottom-right card or a center window, 5 to 30 minutes ahead, and tick the item off from the reminder. Use one setting for everything or a different one for a single task or routine. A chime and system notifications are optional.
- **Work with AI does more.** It can now add several items at once, complete, cancel and move them, manage sections, set reminders, change app settings, and group Write notes into sections. It keeps the conversation while the window is open, corrects its own invalid steps, and tells you why when something fails.
- **Sections in Write.** Group notes your way and filter the list. Note files are not moved or changed.
- **Daily note is optional.** Turn off the empty note for today in **Set → Notes**.
- **Set and Write, redrawn.** Set has a section list, AI setup in the order you complete it, and Support on its own. Write has a clearer list and toolbar.

### Fixed

- Write reported a false conflict when a refresh arrived during its own save.
- A note disappeared from the Write list after all its text was removed.
- With ChatGPT sign-in, the assistant could not look up, move, complete or reorder items.
- "Add three things" could stop halfway on some providers.
- **TOODDAE.app** stopped opening after Homebrew upgraded Node. If you use it, run `npm run app:package` in `Dayline/` once after updating.

### Changed

- The bell only turns reminders on and off. Browser permission is requested when you turn on system notifications in **Set → Reminders**.
- A per-item reminder is written on the task line as `🔔 [banner|corner|modal|off] [minutes]m`. Items without it are unchanged.
- With nothing planned today, **Work with AI** sits next to the count and slides to its place when you add the first item.
- Write sections are kept in `.dayline/write-sections.json` in your notes folder.

### Removed

- **Claude subscription sign-in.** Anthropic does not allow third-party apps to use a Claude plan sign-in. Connect Claude with an API key instead: Max, Ultra and Team plans include [monthly API credits](https://support.claude.com/en/articles/17154008-monthly-api-credits-for-max-ultra-and-team-plans). If you used this sign-in in 1.0.1, sign it out with `CLAUDE_CONFIG_DIR=~/.dayline/claude-subscription claude auth logout`.

### Update from 1.0.1

1. Stop the running server: **Ctrl+C** in the terminal, or `lsof -ti tcp:44318 -sTCP:LISTEN | xargs kill` if you use **TOODDAE.app**.
2. Run `git pull`. If you downloaded the source, copy the new files over the same folder and keep its `runtime/` folder, which holds your default notes and settings.
3. Start TOODDAE again and reload the browser tab. Your Markdown files need no conversion.

### Get started

Requires Node.js 20+ and a browser. No `npm install` needed.

```bash
git clone https://github.com/highsoul-studio/TOODDAE.git
cd TOODDAE
node scripts/start-demo.mjs
```

Open http://127.0.0.1:44318. On macOS you can also build a launcher app with `cd Dayline && npm run app:package`. See the [README](https://github.com/highsoul-studio/TOODDAE#readme) for details.

### Good to know

- Reminders work while a TOODDAE tab is open in your browser.
- AI features need your own provider connection and may cost money. They were tested with simulated providers, not with live accounts.
- macOS is the primary development environment. Windows/Linux, physical phones, and Firefox/Safari have not been verified for this version.
- The macOS app is a local launcher, not a standalone installer, and is not notarized by Apple.
- The server listens on 127.0.0.1 only and contains no analytics or telemetry.

### License

TOODDAE No-Sale License v1.0, a custom source-available license, not OSI-approved. Personal and business use, modification, and free sharing are allowed. Selling it, paid hosting/SaaS, and paid bundles need written authorization. See [LICENSE](https://github.com/highsoul-studio/TOODDAE/blob/main/LICENSE).

This release is source only. The macOS app is built locally.

## 1.0.1

First public release: tasks, routines, the Day line, a Markdown note library, separate light and dark colors, four languages, and optional AI.
