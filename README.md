# Neurosurgery Year Plan

A twelve-month study and research plan for a final-year medical student applying
to Saudi Board Neurosurgery, built around a daily five-question drill.

There are two things to set up. **Part 1 puts it online** (~5 minutes, no
terminal needed). **Part 2 makes progress follow you between devices**
(~10 minutes). Part 1 works fine on its own — do Part 2 later if you want.

---

# Part 1 — Put it online

The site is already built. The `docs/` folder in this repo *is* the website, so
there is nothing to compile and no build to configure.

## 1. Create a GitHub account

If you don't have one: [github.com/signup](https://github.com/signup). Free.
Your username becomes part of your URL, so pick one you don't mind seeing.

## 2. Create a repository

Go to [github.com/new](https://github.com/new).

- **Repository name:** `nsx` (short — it becomes part of the URL)
- **Public** — required for free GitHub Pages
- Do **not** tick "Add a README file"
- Click **Create repository**

## 3. Upload the files

On the empty repository page, click **uploading an existing file**.

Unzip the folder I sent you, open it, select **everything inside** it
(<kbd>Cmd</kbd>+<kbd>A</kbd>), and drag it onto the upload area. Wait for all
files to finish, then click **Commit changes**.

> **Mac note.** Finder hides files whose names start with a dot. Press
> <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>.</kbd> to show them, then select all —
> `.gitignore` should come along. It's harmless if it doesn't; nothing breaks.

<details>
<summary>Prefer the terminal?</summary>

```bash
cd nsx-site
git init -b main
git add .
git commit -m "Neurosurgery year plan"
git remote add origin https://github.com/YOUR-USERNAME/nsx.git
git push -u origin main
```
</details>

## 4. Turn on GitHub Pages

In your repository: **Settings** (top bar) → **Pages** (left sidebar).

Under **Build and deployment**:

| Field | Set it to |
|---|---|
| Source | **Deploy from a branch** |
| Branch | **main** |
| Folder | **/docs** ← this one matters |

Click **Save**.

## 5. Open it

Wait about a minute, then go to:

```
https://YOUR-USERNAME.github.io/nsx/
```

That's your site. Bookmark it. Add it to your phone's home screen if you like —
on iPhone: open in Safari → Share → Add to Home Screen.

**Your calendar subscription URL** is that address with `study.ics` on the end:
`https://YOUR-USERNAME.github.io/nsx/study.ics`. The Calendar & sync page has a
button that copies it for you.

---

# Part 2 — Sync across devices

Without this, each browser remembers its own progress. With it, your phone and
laptop stay in step automatically.

## 1. Create a Supabase project

Sign up at [supabase.com](https://supabase.com) (free tier is enough — this
stores a few kilobytes). Create a new project. Any name, any region; pick one
near you. It takes a minute or two to provision.

## 2. Create the table

In your project, open **SQL Editor** in the left sidebar → **New query**.

Open [`supabase.sql`](./supabase.sql) from this repo, copy the whole file, paste
it in, and click **Run**. You should see "Success. No rows returned."

## 3. Copy your two keys

Go to **Project Settings** (gear icon) → **API**. You need:

- **Project URL** — looks like `https://abcdefghijkl.supabase.co`
- **anon public** key — a long string starting `eyJ…`

Take the one labelled **anon** / **public**. Do not use `service_role`.

## 4. Paste them into the site

In your GitHub repository, open the **`docs`** folder → click **`index.html`** →
click the pencil icon to edit. Near the top you'll find:

```js
window.NSX_SYNC = {
  url: "",
  key: ""
};
```

Fill both in and click **Commit changes**:

```js
window.NSX_SYNC = {
  url: "https://abcdefghijkl.supabase.co",
  key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
};
```

That's the file the site actually serves, so the change is live within a minute.

> There is a second copy of that same block in the `index.html` at the top level
> of the repo. You don't need it now — it's the source template, and it only
> matters if the site is ever rebuilt. Make the same edit there when you get a
> chance, or tell Claude and it'll be handled with the next question drop.

## 5. Link your devices

Open your site, go to **Calendar & sync** → **Copy personal link**. It looks
like:

```
https://YOUR-USERNAME.github.io/nsx/#k=8f2c1ad4b91e7c
```

Open **that exact link** once on each device — phone, laptop, hospital computer.
They're now the same account. The header shows "Synced" when it's working.

Bookmark the version *with* the `#k=…` on the end. Without it, a new device
starts a fresh account.

### What that link actually is

It's a password in URL form. Anyone who has it can read and change your study
progress. Nobody can guess it or list other people's — the security is that the
key is unguessable, which is why the link must not be posted anywhere public.

That's an appropriate trade for quiz scores and checkboxes. Don't put anything
confidential in this app.

The **anon key is meant to be public** — it ships in the browser of every
Supabase app ever built. What protects the data is the row-level security in
`supabase.sql`, not the secrecy of that key.

---

# Automatic question updates

Weeks 1–8 are written (280 questions). The rest are scheduled: a job runs on the
1st of each month and writes the next four or five weeks.

**Tell Claude your repository name** — `YOUR-USERNAME/nsx` — and grant push
access, and new weeks appear on your site by themselves. Until then the job
sends you the files and you upload them the same way as step 3.

<details>
<summary>Adding weeks yourself</summary>

Each week is one file, `src/data/q/w<N>.ts`, with 35 questions (5/day × 7 days):

```ts
import type { Q } from "../types";

export const w9: Q[] = [
  { id: "w9d1q1", d: 1,
    q: "…",
    o: ["correct answer first", "distractor", "distractor", "distractor"],
    a: 0,
    e: "Explanation — teach, don't just restate the answer." },
  // …
];
```

Register it in `src/data/q/index.ts`, then rebuild:

```bash
npm install
npm run build      # regenerates docs/ and study.ics
```

Commit `docs/` along with the source, or the live site won't change.

**Always author with the correct answer first (`a: 0`).** The app shuffles
options at load time, independently per question, seeded from the question id.
Shuffling by hand breaks that and makes saved answers point at the wrong option.
</details>

---

# Running it locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # rebuilds docs/ and study.ics
```

---

# Troubleshooting

**404 at the URL.** Pages takes a minute on first publish. Check Settings →
Pages says branch `main`, folder `/docs`. The folder is the usual mistake.

**Site loads but looks unstyled.** The `docs/assets/` folder didn't upload.
Re-upload it.

**Header says "Session only".** The browser is blocking storage — usually
private browsing, or opening the file from disk rather than from the URL.

**Header says "Offline — saved locally".** Sync can't reach Supabase. Your work
is safe locally and will push when it reconnects. If it never connects, re-check
the URL and anon key in `docs/index.html`.

**A device shows old progress.** It was opened without the `#k=…` on the end.
Open the personal link again on that device.

---

# Health warning

The medical content is written to standard teaching but is **not individually
sourced**. Check anything that contradicts Blumenfeld, Ellenbogen or Greenberg.
Treat the SCFHS scoring, deadlines and eligibility in the plan as approximate —
the official matching booklet for your application year is the only authority.
