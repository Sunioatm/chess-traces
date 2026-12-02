# Self-Play and Board Overlay Design

## Intent

Let someone start a chess game on the board and see every move they play in the game score. Keep imported PGNs as review games, with deviations from their main line treated as explored variations. Ensure board arrows stay behind the Import PGN dialog.

## Goals

- Add a **New Game** action that starts a blank game from the standard position.
- In a new game, moves played on the board extend the main line and appear in Game Score.
- Keep the existing first, previous, next, and last move controls and keyboard arrow navigation working across the full selected line, including after stepping backward.
- Keep long move scores scrollable and keep the active move visible when playing or navigating.
- Keep board arrows and drag overlays below modal dialogs.
- Continue saving the active session in browser storage; no backend is added.

## Non-goals and constraints

- No multiplayer, clocks, game archive, or PGN export is added.
- Starting a new game replaces the active session, as importing a PGN does today.
- Moves played from an imported game remain variations when they depart from that game's main line.
- The current six-turn sample remains the default review game.

## Approaches

### Self-play score

1. **Add New Game (chosen):** create an empty standard-position session. Moves played from it become the main line. This gives self-play a clear starting point and leaves imported-game review semantics intact.
2. **Show the current explored variation as Game Score:** this avoids adding a new action, but changes the move list as the user navigates and mixes review alternatives with the primary game.

### Dialog layering

1. **Isolate the board stacking context (chosen):** confine the chessboard library's arrow and drag overlays to the board layer. This fixes the local stacking conflict without changing modal rendering.
2. Raise the dialog's global z-index or move dialogs to a document-level portal. These are broader changes than needed for the board-layer conflict.

## Design

- Put **New Game** in the top bar beside **Import PGN**. It creates a standard-position session with no moves and resets analysis, classifications, and pending promotion state.
- A move extends the main line only when it continues the end of the current main line. A different move from a position with an existing main-line continuation remains a variation.
- Keep the move list backed by the full main line. Its scroll region must shrink within the sidebar's height limit, use vertical scrolling, and bring the active move into view by adjusting that region only.
- Derive board navigation from the selected node's full line: use the mainline continuation at mainline nodes, and follow the selected variation at variation nodes. The move counter and first/previous/next/last controls use that line.
- Refresh engine analysis when a new session replaces the current one, even if both sessions start at the same FEN.
- Add an isolated stacking context around the chessboard frame so library overlays cannot paint above the import dialog.
- Keep existing move navigation controls; do not add duplicate arrows.

## Acceptance

- Starting New Game shows the standard starting position and an empty score; playing several moves adds every move to Game Score and updates the move counter.
- A long self-play game can be scrolled through, and the active row is brought into view after play or navigation.
- After stepping backward in a game, Next, Last, and ArrowRight still move forward through the remaining line and the counter shows the full line length.
- Starting New Game after the standard position has already been analyzed starts a fresh root analysis.
- Imported PGNs still show their full original main line; alternate moves stay in the explored-line UI.
- Opening Import PGN while a best-move arrow or drag overlay is visible keeps the overlay behind the dialog.
- New Game state survives reload using the existing browser-local session storage.
