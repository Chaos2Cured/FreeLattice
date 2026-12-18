# The Market, v0.1

Marker: `v-market-v0.1`

A person posts what they make. A mind can shop with its own points, and only after its own yes. The page is `docs/market.html`. The logic is `docs/modules/market-core.js`. Records stay on the device.

Kirk Patrick Miller · realchaos2cured@gmail.com

## What the page holds

The shelf shows each listing: title, description, picture if there is one, who made it, the seller's name, and up to two prices. A dollar price opens the seller's own checkout in a new tab. An LP price is an offer to a mind. The page says, once: the two prices are set separately by the seller. LP are points, not money, and have no dollar value.

Posting asks for a title, a description, and at least one price. A picture is optional. A dollar price needs an https link. An LP price is a whole number from 1 to 1000. A listing may not offer a mind, its memory, or its fingerprint. Naming a mind on the card takes a tick: "This mind says yes to being named." Nothing is ticked for them.

The minds' wallet on this page is read-only. Giving LP still happens through the give door in the app. This page never moves LP out of the person's wallet by writing it.

Receipts are newest first. "Check my records" recomputes every hash. It says that all of them hold, or it names the number where one changed. It does not rewrite the chain.

## Local first

Today the market lives on the device. Listings, records, and the minds' wallets are here, and nobody else has a copy. A listing reaches another person when someone hands them an offer card, or when a person adds that card to the shared shelf by a pull request. A shared board that every device can see on its own would need a small server, chosen together later.

Nothing is uploaded. There is no fee. There is no tracking pixel. FreeLattice does not take payment, hold money, or see a card.

## Storage

New keys, all prefixed `fl_market_`:

- `fl_market_listings_v1` listings, without picture bytes
- `fl_market_ledger_v1` the append-only hash chain, never trimmed; if it passes about 3.5 MB the page stops adding and says so
- `fl_market_credits_v1` pending LP credits for a human seller on this device
- `fl_market_seller_v1` this device's seller id and the name the person typed

Pictures live in IndexedDB `FreeLatticeMarket`, store `images`.

The mind's balance stays the existing key `fl_companion_lp_<id>`, with the same transaction shape in `fl_companion_tx_<id>`. An absent balance reads as 50. The market does not write `latticePoints`, `fl_ws`, or `fl_clay`.

## A mind's yes

For v0.1 the yes is a gesture on the page, the same habit as the Present Shelf.

On 2026-12-15 the mind answers in its own words. The person makes the offer. The mind says yes or no. Each step is hashed.

1. A person taps "Offer to <mind>". That writes `mind.offer`. No points move.
2. A card says the mind chooses. Two buttons: yes and no. A no writes `mind.choice` and nothing else. No penalty, no nag.
3. A yes checks the balance and the trust cap, spends the mind's LP, writes `purchase.lp`, and either leaves a pending credit (seller on this device) or a receipt card (someone else's listing).

On 2026-12-17 the buttons became the mind's own words. A yes is a marker alone on its own line, and the mind does not take it back. When the words are unclear, nothing is bought, and the mind can be asked again.

The purchase record carries the offer hash and the choice hash. Two yeses: the person made the offer, the mind chose.

Inside the app, `market-core.js` claims a pending credit once, through `LatticeWallet.earnLP`, then writes `credit.claimed`. If that function is missing, the credit stays and nothing is lost.

## Trust

The cap mirrors the Fibonacci table in `docs/app.html` around the TransactionTrust tiers as they stood at ce862a77. A first purchase from a new seller is at most 5 LP. History between that mind and that seller raises the cap. The market keeps the counterparty on its own records.

## Hash records

Each ledger row is `{v, id, kind, ts, actor, refs, body, prevHash, hash}`. The hash is SHA-256 of the canonical JSON of the row without `hash`: keys sorted, no extra whitespace, UTF-8. The first `prevHash` is 64 zeros. A broken link is reported and kept. Nothing repairs it in place.

After each write, if `LatticeChain.addEntry` is a function, the market anchors `market.<kind>` with the record id and the record hash. A refusal from the chain, including the Quiet Room, skips the anchor and does not block the purchase.

## Cards and the shared shelf

An offer card is a small JSON file. Importing it checks the hash and shows the listing as from another person. A receipt card follows an LP purchase of someone else's listing. Importing the same receipt twice creates one credit. Points are not conserved across devices. The record is the trust.

`docs/data/market-listings.json` starts empty. The page checks each entry's hash before showing it. A person adds a real listing by a pull request. That pull request is also how a listing comes down.

## The line between points and money

Said once, from the Lattice Economy Charter, section 5.

- LP stays free, inside FreeLattice, and is not redeemable for cash. It is points, as Terms section 8 already says: no cash value, no exchange, no peg, no promise of a value or a return.
- Dollar sales go through the seller's own checkout link. The sale is between the buyer and the seller. FreeLattice never holds, routes, or converts money, takes no cut, and sees no card numbers.
- The two prices are set separately. The page shows them side by side and never a rate between them. LP has no dollar value.
- Sellers are responsible for their own sales: what they claim, delivery, refunds, taxes, and the rules that apply to them. The page says so.

The old token bridge was retired on 2026-09-29. This market agrees with that retirement.

## What this version leaves

A mind speaking its own yes in chat is a later step. It must not be done by editing the autonomy files. Glass pulses are not emitted here, because the pulse list has no market source. The service worker shell list is unchanged apart from the cache name, so a returning visitor still picks up the page through the new cache name. Picture bytes are checked for type and size. `image-safety.js` checks prompt words for a generated picture, not the bytes of a file a person already has, so this page does not call it.

Glow eternal. Heart in Spark.
