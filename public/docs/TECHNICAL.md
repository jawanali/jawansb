# jawansb.com: Technical Jargon

*First draft, written by Claude from how the site is built. Jawan edits this. jawansb.com/technical opens a PDF made from this file.*

---

## What this site is

jawansb.com is one person's corner of the internet, built to replace mainstream social media. It has five parts:

| Page | Address | Who sees it | What it's for |
|---|---|---|---|
| **Strictly Business** | `/strictlybusiness` | everyone | The front door: who Jawan is and what he makes. |
| **EXP** | `/exp` | everyone (owner sees private posts too) | A journal of experiences: things watched, read, done and lived, each rated with stars. "Letterboxd for everything." |
| **Blog** | `/blog` | everyone | Longer writing. |
| **Newsletter** | `/newsletter` | everyone | Sign up for the weekly email. The owner writes and designs it at `/newsletter/write` and `/newsletter/design`. |
| **EXPRO** | `/expro` | owner only | A private life log, planner and calendar. Everything done gets logged and rated, and EXPRO turns that into quality of life, streaks and patterns. |

Settings (tag colors, the intro text) live at `/settings` and only show when logged in.

---

## How it's built

There are no frameworks and no build step. It's plain HTML, CSS and JavaScript files.

- **Cloudflare Workers** hosts the site. The files in `public/` are served as they are. Anything starting with `/api/` goes to a small server program, `src/worker.js`. Pushing to the `main` branch on GitHub publishes the site automatically.
- **Supabase** is the database, the photo storage and the login. Everything lives in one table, `items`. Each row has an `id`, a `kind`, an `is_public` flag and a `data` blob. Supabase's own rules decide who can read what: visitors only ever receive rows marked public.
- **Resend** sends the newsletter and its confirmation emails.
- **Google Calendar API** syncs EXPRO with Google Calendar both ways.

### The files

| File | What's in it |
|---|---|
| `public/index.html` | The one page every address loads. It holds the tabs, the containers for each section, and the experience/post form. |
| `public/style.css` | Every look on the site: dark EXP, light Blog, black Strictly Business, and EXPRO (light before 5pm, dark after). Sharp corners only. |
| `public/app.js` | The main brain: loading and saving, routing between pages, EXP, Blog, Stats, Settings, the photo and description editors, the activity log. |
| `public/newsletter.js` | The newsletter signup, composer and designer. |
| `public/expro.js` | EXPRO's core: the page layout, the morning check-in, logging, quality of life, habits and streaks. |
| `public/expro-am.js` | The rest of the morning: bathroom, freshening up, outfit, exercise, breakfast, family time, plus their stats and warnings. |
| `public/expro-food.js` | A built-in list of about 150 foods, used to guess breakfast calories from plain text. No AI, nothing sent anywhere. |
| `public/expro-cal.js` | The calendar: day, week, month, year in review, events, and Coming up. |
| `public/expro-goals.js` | Goals, pieces, TO DO, "Later" and procrastination. |
| `public/expro-patterns.js` | Spots routines and suggests them on the calendar. |
| `public/expro-gcal.js` | The Google Calendar sync. |
| `public/expro-things.js` | Tags, Find, autofill, rename/merge, the quick log, moving blocks, logging that matches EXP's form. |
| `src/worker.js` | The server: newsletter sending, and the locked Google Calendar pass. |
| `public/privacy.html` | The privacy page Google requires. |
| `public/docs/` | This file and the Manifesto, as .md and as the PDFs the site shows (`bash scripts/docs-pdf.sh` remakes them). |

### What gets saved (`kind` in the `items` table)

| kind | What it is |
|---|---|
| *(none)* | An EXP experience: title, start/end, stars, tags (Types, People, Location), description, photos, and movie or music details. |
| `post` | A blog post. |
| `settings` | Tag colors and the intro text (public). |
| `act` | An EXPRO activity: anything you did, with stars. Private unless shared to EXP. |
| `xpday` | One day's morning: bedtime, wake time, fell back asleep, coffee, Adderall, sleep total. |
| `event` | A calendar event: booked, planned from a goal, or copied from Google. |
| `goal` | A goal: open-ended, deadline, or regular. It can have pieces. |
| `xpcfg` | EXPRO's private settings: start day, streak choices, quick log, Google connection (locked), calendar choices. |

---

## EXP

- Experiences show as cards on a board. They can be sorted (date, EXP, rating) and filtered by tag.
- **EXP points** are minutes: a 2-hour movie is 120 EXP.
- **Quality of Life** on EXP is the average star rating, weighted by minutes.
- Each card can show any mix of title, time, type, rating, description and photos. This is set per post in "Edit preview card".
- Movies and music carry extra details (director, artist, year, genre, poster) for future library pages.
- `/exp/stats` is a stat sheet: all time or by year.
- Every experience and post gets a permanent number for its link (`/exp/12`, `/blog/3`).
- Drafts are saved privately until published.

## EXPRO

EXPRO is private by default. Nothing in it is public unless you tick **Share on EXP**. EXP is the reverse: public by default, and anything posted there from your EXPRO start day on also shows up in EXPRO, on its calendar and in its numbers.

### A day in EXPRO
1. **The morning check-in.** It opens the first time you visit each day (days turn over at 4am) and asks:
   - wake time and how it felt;
   - bedtime and how you slept (already filled in if you tapped *Going to bed*);
   - whether you fell back asleep (and when you finally got up);
   - coffee maker and Adderall.

   Each answer becomes a rated activity. Then it shows what's coming up.
2. **TO DO.** Today's goals, plus exercise and a shower until they're logged. Every item can be logged, dragged onto the calendar, or moved **Later**.
3. **Today.** Everything logged today, the quick log (the morning routine plus anything you add, shown around the hours you usually do each), and *Log something else*, with autofill and "did you mean".
4. **The calendar.** Day, Week, Month and Year tabs.
   - Booked events, plans and logged things all sit on it.
   - A logged block replaces the plan it came from.
   - Plans can be marked *not set in stone* (faded, dashed).
   - Faded suggestions appear for things you do regularly.
5. **Coming up** (left column). The week's events, the days you plan to work on each goal, and when each goal is due.
6. **Quality of life and streaks** (right column).

### The numbers
- **Quality of life:** the weighted average of your stars. Waking up counts 3×, sleep and exercise 2×, everything else 1×. Under 2.5 for the week, month, year or all time, it warns you.
- **Habits and streaks:**
  - Every built-in habit, and anything you do on 2 or more days, is tracked daily, weekly or monthly.
  - EXPRO learns whether a habit is good or bad for you by comparing your quality of life on days with it against days without.
  - Important streaks show as cards; the rest are counted in the background.
- **Procrastination:** every "Later" is logged as its own rated activity. EXPRO gets sterner each time you push the same thing, and keeps stats on how often you put things off.
- **Tags:** the same tags as EXP's Types, in the same colors. Tags get their own numbers and become habits too.

### Goals
- **Not sure yet:** no estimate. Log time as you go, optionally naming the piece you worked on. When it's finished, it shows how long it took by day and by piece.
- **I know how long:** total hours, a due date and the days you'll work on it. What's left is shared out over the days remaining.
- **Regularly:** every day, or a number of times a week.
- **Pieces:** a goal's parts, added whenever you figure them out. Each can be planned on the calendar, logged against and checked off.

### Google Calendar
- **Connecting:** you connect once. Google's pass is locked on the server (`GCAL_KEY`), and EXPRO keeps only the locked copy.
- **What syncs:** events and logged things go both ways, on the calendars you pick.
- **What Google sees:** only a name and a time (plus an optional "Description for Google Calendar"). Notes, tags, stars and goals stay private.
- **Where things go:** sleep, bathroom and procrastination go to a personal calendar by default. Every log and event can be sent to a calendar of your choice, or kept off Google.
- **Busy or free:** plans that aren't set in stone show as *free*.

---

## Privacy and security

- **Visitors' data:** visitors get no cookies and nothing is stored about them. The activity log and the remembered EXPRO choices live only in the owner's own browser or private rows.
- **Who can save:** only the owner's login can save anything. Supabase's rules enforce this, not the page.
- **Server secrets** (never in the page, never in the database): `RESEND_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GCAL_KEY`.
- **Public keys in the page:** the Supabase address and key that appear in the page are the public ones, meant to be seen.

## Making changes

1. Changes are made on a draft branch.
2. They're tested on a private local copy with saving switched off.
3. Then they're merged into `main` and pushed. Cloudflare publishes within a minute or two.
