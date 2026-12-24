# FirstUPCJax MediaShare

MediaShare 1.7 sends the selected slide to FUPCJ Server immediately. Once you see
**Slide saved**, you can close the page or choose **New drop**. Qwen runs on the
PC and the title will appear in History. Use **Save drop** for optional text
and later date changes. Use the pencil to correct a completed title.

History distinguishes a queued scan, a scan in progress, a failed scan and a
completed scan with no title. The updated PC retries failures automatically
after 1, 3 and 10 minute delays. If a scan still fails, open it in History and
choose **Retry scan**. This reads the saved image without changing the drop's
original time, image, notes or service assignment. **Replace slide** changes the
image and cancels its old scan. Deleting a drop also cancels its scan.

Install the [FUPCJ Server update](https://github.com/JRDN-R/vision/blob/main/vision-pc/README.md#mediashare-title-scans)
to enable automatic retries and the Retry scan button. Existing failed drops
in the server's editing window can be retried individually. No old drops are
automatically republished.

Requires the companion Vision `media_share.py` integration and Livestream Manager.
Deploy their coordinated availability-date and selection changes before this UI.
The FUPCJ server owns model standby and reports actual worker readiness; a browser
status label alone does not prove that OBS keeps the model loaded. New drops use one supported slide (JPEG/PNG/WebP/still GIF,
50 MB maximum), normalized by title-eyes. Existing multi-image history still opens.

The browser uses this app's existing Firebase anonymous sign-in. No Vision login,
private API token or external cloud OCR account is embedded in the site. The
server accepts this Firebase project only on its MediaShare routes.

A replacement image has a new image key. Completed titles and manual corrections
are tied to that key, so late old results cannot overwrite it. Use New drop for
a separate item, or Replace slide from history to change an existing item. Titles
and images update the active stream through the manager's background watcher.

Run `node --test tests/auto-title.test.cjs` for offline client/UI tests. Deployment
uses the repository's existing GitHub Pages setup. Real browser, server, Firebase,
OBS and destination checks are required after the coordinated rollout.

## Compact desktop composer

The extracted title is the drop heading above the image. Its existing animation
lands in that field using live coordinates. The preview retains its original
width (636px maximum) and uncropped 16:9 frame. The date and Sunday AM/PM controls
sit below it; the redundant New drop heading is removed.

Help and model/upload details open on hover, keyboard focus, or click. Click pins
a popover; Escape or an outside click closes it. **Text** opens the optional-text
editor and shows a dot when text is included. Save drop and New drop remain
visible. Failed/paused title analysis shows an attention indicator with details.

The composer targets square desktop content areas of 640×640 and larger without
page scrolling, including analysis progress and Sunday choices. Smaller windows,
accessibility zoom, and long legacy history records retain normal scrolling so
controls are never clipped. Browser tests cover Chromium and WebKit with mocked
Firebase/server responses and no live records.

This is a website update: the existing native MediaShare 2.0 app loads it after
GitHub Pages deployment and quit/reopen. No new native ZIP, icon, or server update
is required specifically for this layout. Earlier coordinated server/Manager
updates are still required for the service-targeting and livestream features.

Desktop and phone controls share a 40px height, consistent corners and aligned
content edges. The optional date field is at most 180px wide, leaving room for
Sunday AM/PM checkbox toggles on the same row even on a 375px-wide phone. Its
label emphasizes **Optional**. An empty field shows a gray example date; this is
presentation only and never sets or submits a date. Focus exposes the native date
editor, and clearing/restoring/resetting the date keeps the hint in sync. Explicit
border-box sizing and minimum-width rules prevent Safari's native date control
from extending beyond its column.

## Optional service date

The upload interface offers **Optional — Service Date** before the slide is
selected. A chosen date targets only that service day in **America/New_York**;
it is no longer a starting date that permits later-day fallback. This also
applies to dates already stored on older slides. Blank/missing dates remain
unrestricted: the newest unused undated slide is the fallback when no exact
service-day match exists. Clear a saved date explicitly to make a slide general.

The selected `availableStartingDate` is sent as a `YYYY-MM-DD` calendar string in
the initial upload, so a future restriction is stored before the new slide can be
selected. The same field is saved through the server's revision-checked PATCH
when **Save drop** is used. Replacements preserve the current date unless cleared;
reopening a received upload restores its saved date. Background title polling
cannot discard a date edit still waiting to be saved. New drop clears the picker.
The date also appears with the slide in history's detail view.

The server must persist this field in its database and published drop metadata,
and the manager must enforce it during selection. Deploy those components first:
older servers and managers do not enforce this new restriction. Client tests use
mocks and do not establish that a deployed server accepts or enforces the field.

## Sunday service preference

Selecting a Sunday reveals AM and PM checkboxes. They are mutually exclusive;
choose one before uploading or saving. Other dates hide and clear the choice.
The saved `targetServicePeriod` is `am`, `pm`, or empty, and is transmitted with
the image/date and retained through replacement, polling, and receipt recovery.
Existing Sunday slides without a period match either period on that date only.

Selection prefers the newest exact date/period match, then a matching date-only
slide, then the newest eligible unused **undated** upload. Slides dated for any
other day, or the other Sunday period, are excluded. Upload time decides newest;
completion or editing of text never promotes an older image. Text stays bound to
the selected image while extraction completes. No matching or undated unused
slide means the checker waits explicitly; it does not reuse other-day content.
The Manager’s live **Choose slide** control can explicitly override a date while
retaining exclusive service ownership; **Check now** returns to these automatic
rules. Deploy the companion Vision server reservation guard and Manager **1.4.1** before
this website update. The existing MediaShare 2.0 Mac wrapper needs only reopening
after Pages deployment. The wire key `availableStartingDate` is retained for
compatibility; its meaning is now the exact service date.

## Interrupted upload receipts

While **Uploading** is visible, keep the tab open. An active service worker
can continue an in-flight transfer if the tab closes. This is best effort.
Exiting the browser, an interrupted connection or a device suspending the
worker can still prevent delivery before the server confirms receipt. Browsers
without an active worker upload directly. The worker handles only slide POSTs
and never stores files or sign-in tokens. Reopening the page automatically
checks an unconfirmed receipt for several minutes without resending the image.

If an upload response is lost, **Retry pending upload** checks for the server's
receipt before sending again. Any retry uses the original request ID, file,
availability date, and replacement revision. New drop, Save drop, and switching
to another history item remain unavailable while that receipt is unresolved.
A newly selected different slide cannot silently become the pending request.
If the earlier upload is recovered, the page explicitly says that the newly
selected file was not uploaded.

The request ID and a SHA-256 fingerprint are saved in browser storage before the
POST. The original file stays in memory for an immediate retry. After reopening
the page, a missing receipt requires selecting the original file again; its bytes
must match before the same request can be retried. Files are not stored in browser
storage. Explicit non-transient 4xx rejections clear pending state; temporary
errors keep the original request available for retry. This complements server
idempotency and prevents lost responses from producing another drop.

## Zoom and orientation

Page gestures (pinch/double-tap), Ctrl/Cmd +/- and Ctrl+wheel zoom are suppressed.
Normal scrolling and text selection remain available, and editable fields use
16px text to avoid iPhone focus zoom. Browser-menu zoom, OS accessibility zoom,
and browser settings that override website restrictions remain user-controlled.
Ctrl/Cmd+0 remains available to reset any existing browser zoom.

On touch-first devices the page requests portrait orientation where the browser
permits it. The web app manifest also requests portrait when launched as an
installed app. Orientation locking is browser-dependent and often requires an
installed app or fullscreen; this page never forces fullscreen. iPhone Safari
cannot be reliably locked by a website: enable Portrait Orientation Lock in
Control Center for a guaranteed portrait screen. Unsupported/rejected lock
requests do not interrupt uploads or editing.

Run `node --test tests/*.test.cjs` for client unit tests. With Playwright and
its browsers installed, run `python tests/desktop-layout.py chromium` and
`python tests/upload-lifetime.py chromium`, then repeat both with `webkit`.
The latter closes the only tab during a 12 MiB transfer between two loopback
origins, then verifies receipt recovery and a single upload.

## Slide preview and intake

The selected slide fills the intake area in a 16:9 frame with the whole image
visible. Other aspect ratios are letterboxed, never cropped. The scanning
feedback stays over this full-size preview. Once the slot is occupied, drag,
paste, and normal file selection cannot replace it. A blocked drag shows a
red highlight. Remove the slide, use New drop, or explicitly choose Replace
slide in history. Failed replacements restore the previous preview. Accepted
slides are recovered from published history when the page is reopened.

## Shimmer title recognition

A selected image dims to 50% brightness during upload, queueing, and processing.
A broad, tapered shimmer travels **left to right**, returning the image toward
its original brightness with a gentle 1.25px blur only beneath the moving light.
The feathered fade has no lens, rim, rounded glass shape, or hard edges. The sweep
stops when the text handoff begins, and normal image brightness returns when it
finishes or processing stops. Reduced motion keeps the dimmed image without a sweep.
The loader fills from 0 to 100% and shows the current stage. During server work,
the percentage is labeled **Estimated**, initially using the observed 78-second
upload-to-result average. After three uninterrupted uploads, this browser adapts
to its recent durations, keeping warm, cold, and unknown starts separate. The
bar never moves backward or loops; estimates stop at 92% until the server returns
a result. The reveal/format/place steps advance to 100% only when the title lands.
Blank titles and reduced motion also finish at 100%. No elapsed timer is shown.

Updated servers include a small worker-status snapshot in each drop response.
MediaShare shows whether the model is ready, warming, or waiting, and identifies
temporary warm standby when active. Older servers show “Model status unavailable”
and still support estimated progress. Schedule configuration alone is not proof
of a loaded model; the church PC must have the server update installed.

An optional Tesseract.js 6.0.1 worker locates English words and letters on a resized copy
**in the browser** while the server processes the image. Its pinned JS/WASM and
language assets load from jsDelivr; image pixels are not sent to that CDN. The
worker is terminated after a pass, on cancellation, or after a 20-second budget.
It adds temporary client CPU/memory use, not another resident FUPCJ Server model.
The server alone still decides the title and article casing. The local pass
cannot populate the title field or downstream destinations.

When all confirmed title words match confident local positions, individual
letters glow at their actual positions and sizes on the slide. The local OCR's
binary mask removes the background from each crop, preserving the original
letter shapes without floating image rectangles. Letters lift slightly, dissolve
into sans-serif, take the server's casing, gather, and fly into Auto Title at the
input's actual font size. Unambiguous words can match in a different reading order
to support scattered layouts. A fast server response allows up to 1.2 seconds
for a pending local layout pass before falling back.

This is a visual handoff after the server result, not live model-token streaming
or an exact vector-outline morph. Reliable word positions remain usable when
individual letter positions are missing. Stylized, rotated, or non-English text,
unmatched/ambiguous words, a slow/unavailable layout helper, or blocked CDN assets
use a centered reveal of the confirmed title instead.
No title means no invented text or flight. Existing completed history opens
without replaying the animation. Reduced-motion preferences skip the worker and
flight; scrolling/resizing or leaving the page settles an active flight safely.

The feature is a frontend-only update and works with the existing server API.
Run `node --test tests/*.test.cjs` for client, geometry, matching, and timing checks.
