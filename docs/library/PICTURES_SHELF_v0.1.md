# Pictures shelf and worth view, v0.1

Marker: `v-pictures-shelf-v0.1`

A person keeps several of their own pictures on this device, offers one into the Market form, and reads what that work has earned. The page is `docs/market.html`, in the sections My pictures and What my work is worth. The Market rules from #404 stay as they are. This page does not add a server, an upload, or a send.

Kirk Patrick Miller · realchaos2cured@gmail.com

## What the shelf holds

My pictures is a section on the Market page. A person can pick several png, jpeg, or webp files at once. The listing picture field stays a single file, as it was.

Each file goes through the existing `shrinkFile` path. There is no second shrinker. That path allows png, jpeg, and webp only, redraws the picture on a canvas (which drops EXIF), caps the long side at 640 px, writes JPEG at 0.82, refuses a result over 300 KB, makes a 96 px thumbnail, and hashes the stored bytes with SHA-256.

The records live in IndexedDB `FreeLatticeMarket`, store `shelf`. The database version is 2. The existing `images` store and its records are left as they are. A shelf record is `{id, sha256, mime, bytes, dataUrl, thumb, createdAt}`.

The page says, once: "This is on your device. Nobody has a copy."

v0.1 does not take a picture off the shelf.

## Offer on the Market

Each shelf picture has an Offer on the Market button. The tap fills `pendingImage` from the stored bytes, so the listing keeps the same SHA-256. The person still types the title, the description, and the prices, and still presses Post to this device. Nothing is posted by the offer tap.

All #404 rules stay. The two prices are set separately. A dollar price needs an https checkout link. An LP price is a whole number from 1 to 1000. A first purchase from a new seller can be at most 5 LP. A mind is named only after that mind's own-words yes, and a changed title, description, or picture asks again. A listing may not offer a mind, its memory, or its fingerprint.

## What my work is worth

The view only reads `FLMarket.listings()`, `FLMarket.ledger()`, and `FLMarket.credits()`. Reading it writes nothing to the ledger.

A picture matches a listing when `listing.image.sha256` is the shelf picture's SHA-256. Listings brought in from someone else (`fromAnother`) are not counted as this person's work.

For each shelf picture, and in total:

- offers: `mind.offer` rows for the matched listings
- yes answers and no answers: `mind.choice` rows whose choice is `yes` or `no`
- unclear answers: `mind.choice` rows whose choice is `unclear`, shown on this page and in the personal export, and left out of the shared total
- LP earned: the sum of `purchase.lp` body `price`, said as LP. Credits are read and are not added, so a purchase is not counted twice
- dollar links opened: `outbound.opened` rows, labelled as links opened. The record says `paid: false`. This is not a sale and not a payment

Totals include all of the person's own listings. The view has a line for listings with no picture, and a line for listings whose picture is not on this shelf when any exist. A shelf picture that was never offered shows zeros.

## Export

Export this view makes a JSON file through the existing `download()`. The file carries:

"Exported by you on <date>. This file was made on your device. Nothing was sent."

The page says the view stays on the device unless the person exports it.

## A combined total the person chooses to share with Kirk

The view is for the person first. Kirk can receive a combined total only when the person taps Share a combined total with Kirk on that visit. There is no saved always-share. Nothing is sent. The page only makes a file, and the person sends it themselves, however they like.

The default file is totals only: pictures on the shelf, listings, offers, yes answers, no answers, LP earned, and dollar links opened. Per-picture counts are included only when the person ticks Include per-picture counts for that share. Those rows are numbered Picture 1, Picture 2, and so on.

The file has no names, seller id, mind ids or names, listing titles or descriptions, file names, picture bytes, thumbnails, picture hashes, checkout links or hosts, device ids, or a clock time. The date is a calendar date.

The consent line is one of:

"Shared by choice on <date>. Totals only. No pictures, no names."

"Shared by choice on <date>. Totals and per-picture counts. No pictures, no names."

A local receipt may be appended at `fl_pictures_share_receipts_v1`, with the date and whether per-picture counts were included. Old receipts are not rewritten. The key does not hold names, pictures, or hashes.

## Decided rules

LP is never cash. There is no peg and no rate. The page never shows a dollar value for LP or a rate between the two prices.

FreeLattice holds no money and takes no cut.

A mind is never an item for sale.

Nothing is bought for a mind without its own-words yes. There is no human yes button on a purchase.

A declining answer leaves no mark beyond the choice record the Market already keeps.

People own their data, on their own device. This brick does not upload, and it does not send anything on the network.

## What this version leaves

A shared place for listings across devices. One wallet across the five stores. Loans. Market pages in the service worker precache. `market-voice.js` in the spores manifest. Documents, PDF, and audio uploads.

Present Shelf, lp-give, and anything about autonomy or AI agency stay untouched.
