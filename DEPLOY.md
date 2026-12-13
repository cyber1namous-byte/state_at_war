# Hosting STATE AT WAR on Cloudflare (static files only)

The game is plain HTML, CSS and JavaScript. It has no build step, no database and no server code, and it makes no network requests while running. Hosting only means serving this folder.

**Status:** the checks below that can be done offline were run (see `documentation/phases/phase-5-done.md`). Publishing to Cloudflare itself was **not** tested, because the development environment had no network access. Cloudflare's dashboard wording changes from time to time, so button names may differ slightly.

## Play it locally (no hosting)
Unzip the project and open `index.html` in a current Chrome, Edge, Firefox or Safari. Nothing else is needed.

## Option A: upload in the Cloudflare dashboard (no command line)
1. Unzip the project on your computer.
2. **Optional, recommended:** delete these from the unzipped folder first; they are documentation and tests, not part of the game: `documentation/`, `tests/`, `roadmap.md`, `instructions.md`, `project-rules.md`, `README.md`, `DEPLOY.md`, `wrangler.jsonc`, `.assetsignore`. The game works with or without them.
3. Sign in at dash.cloudflare.com and open **Workers & Pages**.
4. Choose **Create**, then the **Pages** tab, then **Upload assets** (direct upload).
5. Name the project (for example `state-at-war`), then drag the folder (or a zip of its contents) into the upload area. `index.html` must be at the top level of what you upload.
6. Click **Deploy**. Cloudflare gives you an address ending in `.pages.dev`.
7. The `_headers` file is picked up automatically; it adds security headers and caching rules.

## Option B: connect a Git repository
1. Put the project folder in a GitHub or GitLab repository.
2. In **Workers & Pages**, choose **Create**, then **Import a repository**, and select it.
3. Leave the build command empty. The included `wrangler.jsonc` tells Cloudflare to serve the folder as static assets and `.assetsignore` keeps documentation and tests out of the site.

## Check the deployed site (browser only)
1. The setup dialog (faction, opponents, difficulty) appears and **START MATCH** works.
2. Open your browser's developer tools (F12), then the **Console** tab: there should be no red errors, and the **Network** tab should list only files from your own address.
3. Build a Supply Center, press P to pause, and press P again to resume.

## What the headers allow
`_headers` sets a Content-Security-Policy that permits only files from the site itself (no external scripts, fonts or images), blocks embedding the game in other sites, and tells the browser not to guess file types. If you later add something that loads from another address, that address has to be added to the policy.

## Updating
Upload the new folder again (Option A) or push to the repository (Option B). Scripts and the stylesheet are revalidated on every load, so players get updates without clearing their cache.
