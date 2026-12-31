# Interface guide

## Idea

A tournament table: a grey room, a green vinyl board, green baize. Red belongs to the clock flag. It marks a flagged move, high severity or a loss, and is not used for decoration.

## Flow

```
Entry (/) ── Lichess sign-in or demo ──> Home
Home ── "the position that cost you most" ──> Game review, at that move
Game review ── replay the moment ──> Replay ── compare your move ──> Spar against Maia
Games ── filter by phase and size ──> Game review
Practice ── Daily puzzle · Openings · Form
Signature ── Overview (with records) · Blind spots · Rivalries · Style match
Account ── Sync games · Analyse games · Game sources · Theme · Sign out
```

One action on each screen is primary. Every flagged move, wherever it is listed, opens the board at that move.

## Screens

```
Desktop (sidebar)                     Phone (bottom bar)
+--------+--------------------------+ +----------------+
| Home   | Title                    | | Title          |
| Games  | +----------+ +---------+ | | +------------+ |
| Practice | | board  | | detail  | | | |   board    | |
| Signature| |        | | actions | | | +------------+ |
|        | +----------+ +---------+ | | strip          |
|        | game strip               | | detail         |
| you    |                          | | [H][G][P][S]   |
+--------+--------------------------+ +----------------+
```

- The sidebar shows from 64rem. Below that the bottom bar takes over.
- A phone held sideways gets the two-column layout, with the board sized to the screen height (`board-fit`).
- All sizes are in rem and the root size grows with the window, so large displays scale up as a whole.

## Tokens

Defined in `app/globals.css`, with light and dark values.

| Token | Use |
| --- | --- |
| `paper`, `sheet`, `well` | Page, raised surface, inset surface |
| `ink`, `ink-2`, `ink-3` | Main text, supporting text, small notes |
| `baize` | Actions and selection |
| `flag` | Flagged move, high severity, loss |
| `warn` | Medium severity, problems |
| `steel` | Low severity, Stockfish |
| `plum` | Maia |

Type is Archivo throughout. The `.notation` class uses its narrow cut for moves and numbers.

## Shared parts

- `components/ui/GameStrip.tsx`: a whole game as one line, with a flag on every costly move.
- `components/ui/Overlay.tsx`: every dialog. Escape closes it and focus stays inside.
- `components/ui/BoardTransition.tsx`: the board moves from Home into the review instead of reloading.
- `components/board3d/`: the 3D board. It loads only when shown, and falls back to the flat board without WebGL.

## Less on each screen

- A fact lives on one page. Lists that have their own page are not repeated on Home or the Signature overview.
- Detail that most visits skip sits behind a heading that opens in place (`components/ui/Disclosure.tsx`), or behind "Show all".
- A choice that is not available yet is left out instead of shown greyed.

## Motion

One curve and three lengths, all in `app/globals.css`: 140ms for touch, 260ms for things that move within a page, 340ms for the board.

- The marker in the navigation moves as soon as a link is clicked (`lib/ui/useCurrentPath.ts`, `lib/ui/useGlide.ts`).
- The current page stays until the next one is ready. A loading frame shows only after 450ms (`lib/ui/useHold.ts`).
- The board travels between Home and the review.
- With reduced motion switched on, everything changes in place and the opening game does not play by itself.

## Where the backend begins

The engine, sync and analysis are the team's, taken from the `NoAI` branch. Three things were corrected there:

- `lib/email/magicLink.ts`: without a mail key, a public site handed the sign-in link to whoever asked for it. It now refuses.
- `app/api/account/email`: attached an address nobody had confirmed. It is off in production until it sends a confirmation link.
- `prisma/migrations/20261231000000_email_login_and_findability`: creates a table and a column the schema had but no migration did.

What the interface needs on top lives in files of its own:

| File | Why |
| --- | --- |
| `app/api/position/route.ts` | Read-only: the position before one of your own moves, for Home |
| `lib/ui/session.ts` | Session reads for pages |
| `lib/ui/gameCurves.ts` | Scores for the game strips |
| `lib/ui/analyseGames.ts` | The "Analyse games" button |
| `lib/ui/useMaia.ts` | Asks Maia one question at a time |
| `lib/demo/`, `app/api/demo/` | Sample data, switched in by `next.config.ts` only when `DEMO_LOGIN=1` |

## Keys in game review

Left and right step through moves, Home and End jump to the ends, F and Shift+F go to the next and previous flag.
