# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

German-speaking Magic: The Gathering Commander players who own a physical collection, export it from
ManaBox and build 100-card decks from it. Mostly at a PC (confirmed by the owner, 2026-12-30); phone and
tablet are used as well, for example next to the binders or at the table.

## Jobs

All four are equally frequent (confirmed by the owner, 2026-12-30: "Alle Punkte"). The first screen after
signing in has to serve all of them:

1. Continue building one of my decks.
2. Start a new deck from cards I own.
3. Find out which deck new cards improve, and what comes out for them.
4. Play with friends, or test a deck alone.

## Purpose and mechanism

The tool knows the player's real cards: how many copies exist, in which binder or deck each copy sits, and
which ones are free. Every suggestion separates "you own it, it lies here" from "you would have to buy it".

## Success

A player understands at first sight what a page is for and what to do next (owner's request, 2026-12-30).

## Capabilities

Collection upload (ManaBox CSV), collection browser, decks and drafts, deck editor, deck analysis with
swaps, new-card check, commander search and themes (EDHREC), deck questionnaire, chat building, game table
for several players, booster draft, exports, friends' collections (only marked, never mixed in).

## Constraints

- Card data comes from Scryfall and EDHREC, never from memory.
- Budget means the total purchase value of a deck.
- Decks from ManaBox are never overwritten; edits are saved as a draft.
- Saved data and running games must keep working after any change.
- No Wizards of the Coast logos, official mana symbols, or look copied from an existing game.
- MTG Commander Arena (`/regeltisch/`) is a separate project and not part of this product's design.

## Terminology

German interface with the real German card types (Kreaturen, Spontanzauber, Hexereien, Artefakte,
Verzauberungen, Länder). English game terms players use stay English (Commander, Deck, Draft).

## Accessibility

Text contrast at least 4.5:1, touch targets at least 40 px, light and dark.

## Open decisions

- Whether the current look, "Kartenstube" and "Modern" stay selectable in the settings.
- Whether the editor's layout and the game table itself stay as they are.
