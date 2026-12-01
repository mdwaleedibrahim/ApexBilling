# TODO

## Stop tracking the built client in `src/server/public`

**Problem.** `.gitignore` lists `server/public/`. A pattern with a slash in the middle is matched from the
`.gitignore` location, so it only matches `./server/public/`, not `./src/server/public/`. The built client
(minified JS/CSS) is therefore committed, goes stale after every UI change, and makes diffs huge. Anyone who
runs the server from a fresh checkout without `npm run build` gets an old UI (and, for example, an old API
call for snapshots).

**Fix.**
1. In `.gitignore`, change `server/public/` to `src/server/public/` (`dist/` and `release/` are already ignored).
2. Stop tracking the existing files without deleting them locally:
   `git rm -r --cached src/server/public`
3. Commit. After this, `npm run build` (or `scripts/package-release.ps1`) is the only thing that creates `src/server/public`.

**Notes.**
- Do this in its own commit: it deletes a large number of generated files from the index.
- Release packaging already builds the client first, so it does not depend on the committed copy.

## Remaining items from the code review

1. **Test on a real Windows PC:** WhatsApp desktop automation (timings, whether the text becomes a caption), headless
   Edge PDF rendering, the C# launcher/installer changes (they were not compiled here), and the PIN lock / forgot-PIN flow.
