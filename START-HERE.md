# 🚀 Publish rahulaleos.org to GitHub — 2 minutes

Everything is pre-built in this package (`github-publish/`, also zipped as `rahula-leos-site.zip`).
It is a complete static website — no Node, no build step, no server needed.

---

## Option A — Upload in the browser (easiest, no command line)

### 1. Create the repo
1. Go to **github.com/new**
2. **Repository name:** `rahulaleos.org`  ← exactly this (it becomes your URL)
3. **Public** ✔ (Pages needs public unless you have Pro)
4. **Do NOT** tick "Add a README/.gitignore/license" — keep it empty
5. **Create repository**

### 2. Upload the files
On the new empty repo page click **"uploading an existing file"**, then:
- Unzip `rahula-leos-site.zip` on your computer
- Drag **everything inside** the `github-publish` folder into the browser
  (you should see `index.html`, `assets/`, `about/`, `projects/`, `.nojekyll` …)
- Commit message: `Initial website`
- Click **Commit changes**

> ⚠️ Upload the **contents**, not the `github-publish` folder itself.
> `index.html` must sit at the top level of the repo.

### 3. Turn on Pages  ← this is what was missing before
1. **Settings → Pages**
2. **Source:** `Deploy from a branch`
3. **Branch:** `main`   **Folder:** `/ (root)`
4. **Save**
5. Wait 1–2 minutes

**Your site is live at:**
### https://leosofrahula.github.io/rahulaleos.org/

---

## Option B — Command line (if you prefer git)

```bash
# 1. create an EMPTY repo named rahulaleos.org on github.com first

cd github-publish
git init
git add .
git commit -m "Initial website"
git branch -M main
git remote add origin https://github.com/leosofrahula/rahulaleos.org.git
git push -u origin main

# 2. turn on Pages in Settings → Pages → branch main, folder / (root)
```

---

## After it's live: custom domain

To use **rahulaleos.org** instead of the github.io link:

1. **Settings → Pages → Custom domain** → `rahulaleos.org` → **Save**
2. Add these DNS records where you bought the domain:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| CNAME | `www` | `leosofrahula.github.io` |

3. Wait for DNS, then tick **Enforce HTTPS**.

> ⚠️ **If you switch to the custom domain**, the pages must be rebuilt with `--base=/`
> (links currently point at `/rahulaleos.org/`). Run in the project folder:
> `node build-static.js --base=/` then replace the repo contents with `docs/`.
> Tell me and I'll rebuild it for you.

---

## What's in the package

| File | Purpose |
| --- | --- |
| `index.html` | Home page (fully rendered) |
| `about/`, `history/`, `projects/`, `newsletters/`, `updates/`, `join/`, `contact/` | One folder per page, each with `index.html` |
| `projects/<slug>/index.html` | 6 project story pages |
| `newsletters/<slug>/index.html` | 2 newsletter reader pages |
| `assets/` | CSS, JS, images, self-hosted fonts, `data/public.json` |
| `.nojekyll` | Stops GitHub processing the files — **do not delete** |
| `404.html` | Styled not-found page |

**Verified:** all 9 routes return `200` when served exactly as GitHub Pages does.

---

## Why the previous attempt failed

The repo you pushed contained `server.js` and the raw templates — but GitHub Pages
**cannot run Node.js**, and it also wasn't enabled in Settings. Pages needs plain HTML,
which is what this package is.

| Feature | On GitHub Pages |
| --- | --- |
| Full website, project stories, newsletters | ✅ Works |
| Category filters, mobile menu | ✅ Works |
| Contact & Join forms | ✅ Opens the visitor's email app |
| Opening emblem reveal | — Skipped in the static build for instant load |
| **Admin panel** | ❌ Needs a Node server — cannot run on Pages |

If the club wants the admin panel, the Node app must run on a host like Railway or Render
(instructions in `GITHUB-PAGES.md`). Otherwise content updates are: edit locally → rebuild → push.
