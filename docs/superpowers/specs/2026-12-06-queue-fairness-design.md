# Queue fairness and reliability (2026-12-06)

Agreed in chat after the queue audit of the Nov 24 and Dec 1 sessions (24 hand swaps / no-shows; the live DB had no broken state), then revised after a design review.

Shipped as two releases so a change in who plays can be told apart from bug fixes.

## Release A: reliability (does not change who plays)
1. **Stable Up Next ids.** A rebuild keeps unchanged auto cards (same id). Tapping Start on a card that changed says "Up Next just changed. Check the players on the card and tap Start again."
2. **Live views catch up.** The line, courts and Up Next re-read on every realtime (re)subscribe and when the screen becomes visible again.
3. **No-show keeps their place.** The no-show goes on a break with their place in line unchanged; on "I'm back" they are at the front again.
4. **Game-start record.** Every `game_started` event says how the game was started: `source` = `card` | `chosen` | `call_next` | `fill`, plus `cardId` and `cardAuto` when it came from a card. A start that fails is logged as a `game_start_failed` event (source, court, card, error code), shown in the admin audit only, not in the players' feed.

4b. **Admins can pick an on-break player.** In Choose Players, Replace and Fill slot, on-break players are listed (marked "On a break"). Picking one asks "{name} is on a break. Put them in anyway?" (Put in / Cancel); yes ends the break and puts them in, in one step. Still refused: a player on another court or not in the line. Undo of a Replace / Fill puts them back on their break. Up Next cards still hold waiting players only.

## Release B: fairness (changes who plays)

0. **Admin actions always win.** The automatic rules (rest in turn, replay check, fixed cards, refills, Call next) only shape what the app picks by itself. They never change a hand-edited card, never block Choose Players, Replace, Fill or line moves, and a hand-edited card is started as it is. Tests pin this.
5. **Games waited.** For each waiting player: the number of games started in this session since they joined the line, not counting games they were in. Derived from `joined_at` and the session's game start times, never stored, so manual moves stay consistent automatically. Session start = 0 for everyone.
6. **Rest in turn.** A match may not leave out a waiting player who has waited more games than one of the players it picks. Among the options left, the ones within 0.5 of the best arrival-adjusted fairness score (the existing games-ahead measure) are kept; ratings, repeats and the mode's own rules then choose and split teams. It never blocks a court: when no option obeys (pairs), the unfiltered options are used.
7. **No same-four replay.** A match of exactly the four players whose latest game was together is chosen only when there's no other option.
8. **One rule table.** Each game mode lists whether it uses rest in turn and the replay check. On: balanced, social_mixer, mixed_doubles, club_wars, winners_losers, fifo. Off: skill_separated, skill_courts (they hold for skill), king_queen, winners_stay (winners stay by rule). A new mode can't be added without its row. The rule can be turned off per session with the description tag `[rest_rule:off]`.
9. **One picker.** Up Next cards, slot refills, live-court Auto-pick and its preview all choose by the same rules.
10. **Cards stay fixed.** A built auto card keeps its players until one stops waiting; then only the empty slot is refilled (by the one picker). If nobody suitable is waiting, the card is dropped. New cards are built after the kept ones; court-bound (King/Queen) cards are built only for courts without one. A kept same-four replay card is rebuilt once others are waiting. Rebuild still redraws all auto cards.
11. **Call next uses the cards.** The court monitor's Call next starts the court's Up Next card (its bound card, else the first full unbound card). Cards are the only way players are picked automatically.
12. **Session simulation test.** Simulated sessions (14 players / 3 courts, 20 / 3; 40 games) must keep: games played within 2 of each other, nobody waits through more than 2 starts (14/3) or 3 starts (20/3) in a row, no same-four replay while others wait.
13. **Real position on phones.** "You're in match {n} on Up Next" when on a card ({n} = the card's Up Next number, as the admin panel shows it); otherwise "You're #{n} in line after the Up Next matches", counting only waiting players not on a card. With no cards, the current "#{n} in line" text stays.
14. **Resting hint (admin console, live session).** "{r} resting per game · everyone rests about every {n} games", r = active players − 4 × the session's court count, n = round(active ÷ r). Hidden when r ≤ 0 or r ≥ 4. Information only.

## Shipping
Migrations go to the live database only with the owner's OK, outside a session. Release B starts after Release A has run in at least one real session.

## Known debt (not in scope)
`loadOpenCourtIds` lists every court in the database, not the session's; fine with one venue, wrong with two concurrent sessions.
