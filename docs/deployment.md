# Deployment

Visitors of <https://ecadforge.app/> get one complete release at every moment, also
while a new one is being uploaded. The site runs on shared hosting with Apache, PHP,
and FTP (ProFTPD, with TLS on request); there is no SSH access.

## Layout on the server

| Path | Content |
| --- | --- |
| `/.htaccess` | Names the active release and maps the public URLs to it. Replacing this one file switches the site. |
| `/package.json` | Manifest of the active release, read by `/api/app-meta` |
| `/releases/<id>/` | One complete release. The id is the version and a hash of the content, for example `1.13.118-0123456789ab`. |
| `/releases/<id>/root.htaccess` | The root `.htaccess` that activates this release |
| `/releases/history.json` | When releases became active and when they were replaced |
| `/releases/legacy/` | `.htaccess` and `package.json` of the layout before 1.13.118, whose files lie directly in the document root |
| `/api/`, `/docs/` | PHP endpoints and documentation, shared by all releases |
| `/.usage-data/` | Counters of the [server statistics](server-statistics.md), shared by all releases |

`npm run build:static` writes the same layout into `.deploy-src/`.

Scripts, styles, workers, translations, and sample files are addressed
below `/releases/<id>/`. A page therefore never loads a module of another release: a
page that was opened before a switch keeps loading its own files after it. The page
notices the switch within 15 seconds: without an open file it loads the new release, and
with open files it stays on its own release and offers the new one in the footer. Pages,
app routes, `favicon.svg`, `robots.txt`, `sitemap.xml`, `llms.txt`, and `/og/` keep
their root URL. The HTML and PHP files below `/releases/` and the stored
`root.htaccess` answer 404 when they are requested directly, so search engines see each
page once and server files have no public address. There is no service worker.

## Link previews

The home page and eight public landing pages share `/og/ecad-forge-3d.png`.
The artwork combines a 3D render of the [KiCad demo](../src/demo/NOTICE.md)
with a drawing of its copper layer from the same camera angle. The static
build copies the finished PNG. It needs no rendering tools.

When replacing this image, use a new filename so caches can distinguish it.
Keep the Open Graph and Twitter tags, the landing page images and
`SeoStructuredDataBuilder` in sync. Run `npm run sync:structured-data`
before checking the deployment.

## Few files, kept by the browser

One interrupted HTTP/2 connection can take several module requests down with it.
A browser remembers failed module imports for the lifetime of the page.
`StaticModuleBundler` joins the modules and styles of a release with esbuild.

- Pages, workers, and modules that the app loads by their address keep that address, for
  example `main.mjs`, `workers/ecad-parser.worker.mjs`, and
  `node_modules/three/build/three.module.js`. Code that several of them use lies once in
  `chunks/`. A start needs at most 40 distinct modules.
- The bundler resolves modules from the import map and the URLs in the release, as a
  browser does. The build stops when a module is missing. The bundled pages need no
  import map.
- The STEP importer is joined like the other libraries. Its worker keeps the address
  `node_modules/trislate/src/browser/import-worker.mjs`, and its license files lie in
  `node_modules/trislate/`. The worker starts with a few small files and loads the reader of
  a model format when it needs it.
- Large shared modules used to make the browser repeat a download of about 2 MB
  after a dropped connection. For startup files over 384 KiB and other shared chunks over 1 MiB,
  the build looks for a group of
  static dependencies that accounts for between a quarter and three quarters of
  the bytes. It asks esbuild to split as close to half as possible, keeping each
  module intact. If no such group exists the chunk stays together. The release
  tests check both the sizes and the number of files the import worker can load.
- When a dynamic import needs two or more new modules of at least 256 KiB,
  `StaticModuleDownloads` orders their native imports by static dependency.
  The browser finishes each large file before requesting the next and loads
  the requested entry last. The STEP, IGES and BREP readers share these files.
  Opening the page alone does not load a reader.
- The browser can request large STEP companions from the Git Blobs API
  on `api.github.com` with `Accept: application/vnd.github.raw+json`. The
  browser negotiates and decodes HTTP compression. GitHub chooses the encoding.
  No server proxy, repository changes or access token are needed. Allow both
  this API and `raw.githubusercontent.com` for direct downloads.
- When a hosted board opens directly in 3D and references STEP companions,
  the page can read the large STEP reader chunks into the HTTP cache while
  the models download. The build obtains their order from the reader entry
  in the module graph and keeps `data-step-modules` outside the startup list.
  These requests are sequential and low priority. A failed transfer leaves
  the import worker free to load the reader normally.
- Source maps lie next to the files, browsers load them for the developer tools only.
- `npm start` serves the single modules, nothing is bundled there.

The build lists the static dependencies of the marked entry points once in
`data-startup-modules` and moves the entry addresses to `data-src`. This keeps the
browser from requesting the entire graph as soon as it sees the script tags.
`StartupGuard.mjs` reads up to three responses at a time, including their bodies.
As soon as a response body finishes, the next file can start even when an
earlier response is still in flight. Each attempt has 25 seconds. If a
connection breaks or the server returns 408 or 5xx, the guard stops taking
new files and lets the active requests finish. It retries interrupted files
in list order, up to three times each with increasing delays, and downloads
the remaining files one at a time. If the transfer keeps failing,
the page offers a manual reload.

The first entry in the viewer, `startGitProject.mjs`, is marked `data-early`.
The build lists every static dependency before the corresponding entry.
Once the guard has received all bodies through this first entry, it can run
that module while the rest of the queue continues. A page with an explicit
public GitHub link can then begin the normal project download. The module
does not wait for GitHub or start the UI.

Once all files have arrived, the guard starts the remaining native modules
in document order with their exact release URLs. With HTTP caching enabled, the browser
can serve these imports and shared worker dependencies from its cache.
A missing release, script loading error or failed stylesheet can still trigger
one automatic reload. The guard records that attempt in session storage
until both the page and its entry modules finish loading. It waits at most
25 seconds for the release cache before that reload.

The build writes scripts marked with `data-inline` into the page, so the guard cannot get
lost with the files it watches. A new script or style that a start needs gets
`data-startup`.

Bundled examples and the home page preview use `DemoFileDownload`. To allow a
download to resume, serve the uncompressed file with a strong ETag, a known
length and `Accept-Ranges: bytes`. A resumed request sends `If-Range` and the
first unread offset. A 206 response must match the ETag and the entire remaining
range. A 200 response replaces the partial download. Other files restart after
a transfer error. Each file has at most three retries without progress and a
limit of twelve requests in total.

Files below `/releases/<id>/` are sent with `Cache-Control: public, max-age=31536000,
immutable`: the id contains a hash of the content, so a changed file has a new address.
Pages, `/api/`, the files with a root URL, and every error answer stay without this
lifetime, so a switch and a rollback take effect at once.
Only the address the browser asked for decides about it. With content negotiation Apache
finds `/privacy` through a `privacy.html` in the root directory and runs the rules again
with the address in the release; such a page must not get the lifetime of a release file.

## Upload and switch

A push to `main` starts the workflow `Deploy to FTP (main)`. `npm run deploy:static`
then works in this order:

1. Upload the release into its own directory over several FTP connections. An upload
   that was cancelled continues with the missing files.
2. List the directory and compare the size of every file. Missing or short files are
   sent again, up to three times.
3. Replace the PHP endpoints in `/api/`, each by renaming a finished upload.
4. Ask the web server for one new module.
5. Upload the new `.htaccess` under another name and rename it. This is the switch.
   `package.json` follows.
6. Ask the site for its release: the start page, a page with and without `.html`, and
   `/api/app-meta`. If an answer is wrong, the previous release becomes active again
   and the workflow fails.
7. Remove old releases. The last three stay, and every release that was active within
   the last 24 hours, because open pages load the 3D view and workers later.

A failure before step 5 changes nothing for visitors. Every response carries the active
release in the header `X-App-Release`:

```bash
curl -sI https://ecadforge.app/ | grep -i x-app-release
```

## Return to an earlier release

In GitHub Actions, open `Deploy to FTP (main)`, choose `Run workflow`, and run
`rollback`. Without a release id it returns to the release that was replaced last. A
release id such as `1.13.118-0123456789ab` selects one of the releases that are still on
the server. The rollback takes seconds, it only replaces the two root files. The next
push to `main` publishes the new release as usual.

The endpoints in `/api/` are not part of a release and keep their current version.

## The first release with this layout

The first deployment stores the old root files as release `legacy` and leaves the old
modules in the document root, so open pages go on working and `rollback` with the id
`legacy` returns to them. Once this is no longer needed, run `remove-legacy` once. It
removes the files that the former workflow recorded in `.ftp-deploy-src-state.json` and
nothing else.

Return to `legacy` before going back to a workflow from before 1.13.118. That workflow
takes its recorded state for the state of the server and would leave the new `.htaccess`
in place.

## Settings

| Variable | Meaning |
| --- | --- |
| `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` | Repository secrets. The account ends in the document root. |
| `FTP_PROTOCOL` | `ftp`, or `ftps` for a connection with TLS. The host name must then match the certificate `*.kasserver.com`. |
| `FTP_CONNECTIONS` | Parallel connections, 4 by default. If the host allows fewer, the upload uses these. |
| `SITE_URL` | Address of the checks in steps 4 and 6 |
