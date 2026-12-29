# Femme Soule Theme for LeetCode

A Chrome extension that turns LeetCode into a pink-and-black gothic theme inspired by
**Femme Soule** from *Drunken Goddess Reflux*.

## Features

**Look**
- Art backgrounds: all 11 ending illustrations from the game (loaded from the wikily.gg wiki) plus local pictures, with sliders for darkness and how see-through the panels are
- Glass panels across every LeetCode page (problems, problem list, profile, home, study plans), with a scanner that catches LeetCode's leftover grey boxes
- **Gothic UI** mode (switchable): the game's fonts (Amarante, Alegreya, Oswald, Nunito), torn dialog frames on cards, pink brush-stroke buttons and a wiki-style left menu
- Floating soul wisps in the background, and drink-bottle charms on the corners of the biggest cards
- A draggable corner mascot with little messages

**Profile page**
- More stats: acceptance rate, current streak, submissions this week and per active day, acceptance by difficulty, submissions per week (the current week is marked "so far", and a plush Femme sits in the longest gap). The page leads with Needs work and Femme's Pick; the supporting cards sit below in pairs. A placeholder holds the spot while LeetCode answers, with a "Try now" button if it doesn't
- **Needs work**: a 0–100 mastery score per topic and a "what to drill next" ranking. Mastery weighs difficulty (Hard = 5 Easys), how cleanly you solved each problem and how recently (old solves fade to 40%, never to zero), on a curve that flattens out so grinding easy problems stops counting. The ranking is importance × gap, so core interview topics rise and niche ones like Bitmask stop nagging. A "Practice focus" setting switches the importance weights between interviews and contests. Femme's Pick draws from the top of this list
- **Femme Soule achievements**: 26 achievements of our own, separate from LeetCode's badges, using the game's drink and ending icons. They pop up under the Accepted cheer: first-try solves, Hards, solving after a TLE, the Daily Challenge, late-night solves, 3 or 5 problems in a day, a slow-but-Accepted brute force, solving Femme's Pick, streaks and solved-count milestones. Most can be earned again and again; your own profile shows a card with what you've unlocked: how many Accepted earned each one and on how many problems, when you last earned it, and for locked milestones and streaks how close you are (e.g. 450 / 500). Saved with your Chrome sign-in. On your own profile the card reads your whole LeetCode history once (then only new submissions) and counts every achievement your history can prove, with real dates for milestones and streaks; Astaquila and Femme's advice count from when you installed the theme
- **From your full history** (your own profile): a **Personal records** card (most solved in a day, best week, longest streak, rarest solve by acceptance rate, most stubborn solve, comeback rate), **First-try rate by month** (partial months marked), and **When you get Accepted**: each day split into morning, afternoon, evening and night (9 PM to 5 AM, so a 2 AM solve counts as the night before), compared hour for hour
- **Femme's Pick**: draw a card to get a random problem you haven't started from one of your weakest topics. On your profile it sits at the foot of Needs work; it's also on the problem list. It has its own on/off switch in the popup
- **Daily Challenge pop-up**: LeetCode's "Daily Coding Challenge Completed!" pop-up gets the Femme Soule look: Asmoretto's bottle, the plush Femme with your streak as one big number and her line, the last 7 Dailies as toast glasses (missed days faded), and the achievements from that solve. On a Daily solve this pop-up replaces the Accepted cheer, and it is restyled before it is first drawn, so the plain version never flashes
- An ending gallery in the game's ornate frame; set any ending as your background

**Verdicts**
- Accepted: a cheering chibi and a "First Toast" achievement
- Wrong Answer, Time Limit, Runtime Error and the rest: Steam-style achievement toasts (Darling Died, Bad Buzz, Cocytus...)
- Only fires right after you press Submit (or Ctrl+Enter), never when you reopen an old result

## Install

1. Download or clone this repo
2. Open `chrome://extensions` and turn on **Developer mode**
3. Click **Load unpacked** and choose the folder that contains `manifest.json`
4. Open LeetCode. Click the extension icon to change settings

After changing any file, click ↻ on the extension's card, then refresh LeetCode.

## Files

| File | What it does |
|---|---|
| `manifest.json` | Extension setup: where it runs and what it may use |
| `backgrounds.js` | Shared lists: backgrounds, wiki art, game UI textures, default settings |
| `content.js` | Runs on LeetCode: theme switch, grey-box scanner, mascot, verdict pop-ups, charms, souls, Femme's Pick, profile decorations |
| `stats.js` / `stats.css` | The extra charts on profile pages (uses LeetCode's own GraphQL data) |
| `theme.css` | All the theme styling, including Gothic UI |
| `popup.html/.css/.js` | The settings menu |
| `background.js` | Small helper that lets the extension reload itself while developing |
| `images/` | Local backgrounds, mascots, achievement icons, keychain bow, plush |

## Credits

This is a fan project, not affiliated with LeetCode or Alliance Arts.

- *Drunken Goddess Reflux* and Femme Soule © Alliance Arts Inc.; character design by odyk
- Fan art by **Sena.u** and **hheliebe**
- Ending illustrations, bottles, souls, cards and UI textures are loaded from the [Drunken Goddess Reflux wiki on wikily.gg](https://wikily.gg/drunken-goddess-reflux); the Gothic UI is inspired by that wiki's design
- Achievement icons are from the game's Steam achievements

All art belongs to its creators. If you are one of them and want something removed, please open an issue.
