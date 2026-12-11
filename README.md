# Rost

A personal life organizer for one iPhone: money, budget, savings goals, wishlist, car, trips, notes, tasks and calendar in one app. Everything is stored on the phone. No account, no server, no ads. Romanian and English.

*Rost* is Romanian for order and purpose: *a avea un rost*, *a face rost de bani*.

> [!NOTE]
> The app name, bundle id and icon are set in three places: `capacitor.config.ts`, the `manifest` block in `vite.config.ts`, and `scripts/icons.mjs`. Change them there if you want another name.

<p>
  <img src="docs/screens/home-dark-ro.png" width="24%" alt="Today: what is safe to spend, spending against an even pace">
  <img src="docs/screens/quickGoal-dark-ro.png" width="24%" alt="Quick add understanding a sentence as a savings goal with a deadline">
  <img src="docs/screens/plans-dark-ro.png" width="24%" alt="Plans: savings goals and the wishlist">
  <img src="docs/screens/stats-light-en.png" width="24%" alt="Statistics in light mode, in English">
</p>

Version 1.0.0. The screenshots use demo data.

## What it does

| Area | What you get |
| --- | --- |
| **Today** | One number: what you can safely spend today. It is the budget minus what you spent, minus the bills still to come, minus the money your goals still need this month, divided by the days left. Below it: spending against an even pace, balances, what is coming up in the next week, goals, latest entries. |
| **Quick add** | The + button. Write one line the way you would say it, in Romanian or English, and the app works out what it is: *"Am cheltuit 250 lei pe mâncare azi"*, *"Set aside 500 RON for an oil change on January 15"*, *"Dentist mâine la 15:00"*, *"Cumpără lapte, ouă și pâine"*. It shows what it understood before saving, and you can correct the type with one tap. It runs on the phone; nothing you type is sent anywhere. |
| **Money** | Expenses, income, transfers, several accounts in several currencies, categories you can edit, monthly budgets per category, recurring bills and regular income with reminders, statistics. |
| **Plans** | Savings goals with the amount to set aside each month to arrive on time. A wishlist that tells you how many days of saving each item costs. Trips with a budget, bookings, a packing list and expenses. The car: fuel, service, repairs, and the Romanian deadlines (RCA, ITP, rovinietă, CASCO) with reminders at 15 days, 2 days and on the day. |
| **Agenda** | A calendar and a single timeline of everything with a date: appointments, tasks, bills, car deadlines, goal deadlines, trips. |
| **Notes** | Tasks with dates, repeats and reminders; notes; checklists. |
| **Privacy** | Face ID lock, a "hide amounts" switch, backup to a file and restore from it, CSV export. |

The parts are linked, which is what single-purpose apps cannot do. A car deadline or a trip can create its own savings goal. Buying a wishlist item records the expense and closes its goal. A fuel entry is both a car log and an expense. An expense made during a trip counts toward that trip's budget.

## How it is built, and why

There is no Mac here, and a native Swift app can only be built on a Mac. So Rost is written with web technology and wrapped as a real iOS app:

- **React 19, TypeScript, Vite, Tailwind CSS 4, Motion** for the interface.
- **Zustand + IndexedDB** for data. The whole data set is held in memory and each collection is written to the phone's storage when it changes. It works offline because there is nothing online.
- **Capacitor 9** turns it into an iOS app and gives access to Face ID, local notifications, haptics, the share sheet and the file system.
- **GitHub Actions** is the Mac: a macOS runner with Xcode 27 builds the `.ipa`.
- **Sideloadly** on Windows signs the `.ipa` with your own Apple ID and installs it over the USB cable.

The same code also runs as a web app in Safari, which is how it is developed and tested on Windows.

## Installing it on the iPhone

### Route A: the real app, over USB (recommended)

**1. Build the `.ipa` (about 10 minutes, once per version)**

1. Put this folder in a GitHub repository under your **personal** account and push it.
2. On GitHub: **Actions → iOS build → Run workflow**.
3. When the run is green, open it and download the **Rost-ipa** artifact. Unzip it to get `Rost.ipa`.

A public repository builds for free. A private one uses the free monthly allowance; macOS minutes are the expensive kind, and one build takes roughly 10 of them.

**2. Prepare the laptop (once)**

1. Install **iTunes** and **iCloud** from Apple's website (the classic installers, not the Microsoft Store versions; Sideloadly needs their drivers). If the Store versions are installed, remove them first.
2. Install **Sideloadly** from [sideloadly.io](https://sideloadly.io).

**3. Install (2 minutes)**

1. Connect the iPhone with the cable, unlock it, and tap **Trust** when it asks about this computer.
2. Open Sideloadly, drop `Rost.ipa` on it, enter your Apple ID, and press **Start**. It asks for the Apple ID password and the two-factor code; these go to Apple to create the signing certificate.
3. On the iPhone: **Settings → General → VPN & Device Management**, tap your Apple ID, **Trust**.
4. On the iPhone: **Settings → Privacy & Security → Developer Mode**, switch it on, restart, confirm. (The switch appears after the first install attempt.)

**What to expect with a free Apple ID**

- The app stops opening after **7 days** and has to be signed again. Sideloadly can do this by itself (enable automatic refresh; the laptop must be on and the phone on the same Wi-Fi or on the cable). Your data is not touched by re-signing.
- At most 3 sideloaded apps per phone.
- Local notifications and Face ID work. Push notifications and iCloud are not available, and Rost uses neither.
- With the paid Apple Developer Program (99 USD a year) the signature lasts a year instead of a week.

> [!WARNING]
> Deleting the app from the phone deletes its data. Save a backup file first (Settings → Your data). Installing a new version over the old one keeps the data.

> [!NOTE]
> Sideloadly and similar tools rely on Apple sign-in endpoints that Apple changes from time to time. If signing fails after an iOS update, update Sideloadly first.

### Route B: as a web app, today, with nothing to install on the laptop

Host the contents of `dist/` on any HTTPS host (`npm run build`, then for example Netlify), open the address in Safari on the iPhone, tap **Share → Add to Home Screen**. It opens full screen and works offline.

What is different from the real app: a 4-digit passcode instead of Face ID, no scheduled notifications, and iOS may clear a web app's storage if the phone runs very low on space. For daily use, Route A is the one to keep.

### Trying it on the phone while developing

`npm run dev`, then open `http://<laptop address>:5173` in Safari on the same Wi-Fi. Good for looking at layouts; not for real data.

## Your data

- Stored only on the phone, in the app's own storage. iOS encrypts it with the phone's passcode.
- **Backup file**: Settings → Your data → Save a backup file. One JSON file with everything. Keep it in iCloud Drive or send it to yourself. Restoring replaces what is on the phone.
- **Automatic copies**: one per day for the last seven days the app was opened, kept on the phone, for undoing a mistake (a wrong import, a bulk delete).
- **In the installed app**: a copy named `rost-backup-latest.json` is refreshed in the app's folder in the Files app (*On My iPhone → Rost*) each time you leave the app. It is included in iPhone backups.
- **CSV**: all entries, for Excel or Numbers.
- The only network request the app can make is the exchange-rate update, and only when you tap it (European Central Bank reference rates through [frankfurter.dev](https://frankfurter.dev)).

## Development

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # parser, money, translations
npm run build        # type-check + production build into dist/
```

Checks that drive the real app in a browser (they need the dev server on port 5199):

```bash
npm run dev -- --port 5199
node scripts/e2e.mjs      # quick add in both languages, backup and restore, restart, passcode
node scripts/smoke.mjs    # opens every screen and sheet, with and without data
node scripts/audit.mjs    # touch targets under 44 points, sideways overflow
```

Screenshots at iPhone size, with demo data, using the Chrome already on the machine:

```bash
node scripts/shot.mjs home money plans --light --en    # images land in ./screenshots
```

`CLAUDE.md` describes the layout and the conventions. In short: the data model is `src/lib/types.ts`; calculations are in `src/store/finance.ts`; the natural-language parser is `src/lib/quick.ts` with its tests beside it; every screen lives in `src/features/<area>/`; every string is in `src/i18n/dict/`.

To release a new version: change `version` in `package.json`, push, run the **iOS build** workflow, install the new `.ipa` over the old one with Sideloadly.

## Design

- **System font, system sizes.** The interface uses San Francisco through `-apple-system` and follows the text size chosen in iOS settings.
- **Colour.** Deep ink-navy in dark mode, a soft grey-white in light mode, one blue for actions. Contrast is measured, not guessed; the figures are in `src/styles.css`.
- **Charts.** One validated set of eight category colours, checked for colour-blind separation on both the light and the dark surface. Charts use thin marks, solid hairline grids, one axis, a dashed reference line for the budget pace, and can be read by touch or with the arrow keys. Category spending is ranked bars with the name and the number beside each, so colour never carries meaning alone.
- **Motion.** Sheets, pushed screens and switches move with short springs. Nothing loops. Everything respects the Reduce Motion setting.
- **Touch.** Every control is at least 44 points. Screens swipe back from the left edge; sheets drag down from their handle.

## What went into it

Before building, the well-regarded apps in each area were surveyed for what users praise and what they complain about: YNAB, Copilot Money, Monarch, Wallet, Spendee, Money Manager, Actual Budget, Goodbudget and Buddy; Monzo Pots, Revolut Pockets and Qapital; Drivvo, Fuelio, Simply Auto, CARFAX Car Care, Mașina mea and Evită Amenzi; Wanderlog, TripIt and Tripsy; Things, Todoist, Fantastical, Bear, Apple Notes and Reminders.

What Rost took from them:

- Copilot's spending line against an even pace, and the idea that upcoming bills should not surprise the daily number.
- Fantastical's live preview while you type, and Todoist's natural-language dates, applied to money as well as to tasks.
- Things' single add button.
- Monzo's goals kept apart from the spending balance.
- The 15 days / 2 days / same day reminder pattern of the Romanian car apps.

What Rost avoids, because it is what people complain about most: bank connections that break, subscriptions, ads, accounts, and data that lives on someone else's server.

## What has and has not been tested

Tested on the development laptop, in Chrome at iPhone size: every screen and sheet in both languages and both themes, the calculations, the sentence parser, backup and restore, the passcode lock, and that a restart keeps the data.

Not tested yet, because they only exist in the installed iOS app and there is no Mac here: the GitHub build itself, Face ID, notifications, haptics, the share sheet, and the automatic backup file in the Files app. Expect to fix small things on the first real build.

## Not built yet

Planned for version 2:

- **Receipt scanning.** Photograph the receipt when adding an expense; the app reads the total, the date and the shop with the iPhone's own text recognition, so the photo never leaves the phone.
- **Daily saving.** A per-day amount for a goal, a "saved today" check on the Today screen, and an optional daily reminder.

Further out:

- Home-screen widgets and Siri shortcuts (they need native Swift code written on a Mac).
- Receipt photos and attachments.
- Sync between devices. By design there is no server; a backup file is the way to move data.
- Bank imports.
