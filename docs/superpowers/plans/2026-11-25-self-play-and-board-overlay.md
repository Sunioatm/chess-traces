# Self-Play and Board Overlay Implementation Plan

> **For agentic workers:** Execute this plan task by task in the current repository.

**Goal:** Add a blank self-play game whose moves appear in a scrollable game score, and keep chessboard overlays behind dialogs.

**Architecture:** Create a fresh standard-position `GameSession` from the existing chess.js model. Treat a move as mainline when it extends the current mainline leaf; keep deviations from existing mainline positions as variations. Derive a full navigation line from the cursor, add the New Game action in the current top bar, scroll only the move list when the current move changes, and isolate the chessboard stacking context in CSS.

**Tech Stack:** React 19, TypeScript, chess.js, CSS, Vite.

**Spec:** `docs/superpowers/specs/2026-11-25-self-play-and-board-overlay-design.md`

## Global Constraints

- No multiplayer, clocks, game archive, or PGN export is added.
- Starting a new game replaces the active session, as importing a PGN does today.
- Moves played from an imported game remain variations when they depart from that game's main line.
- The current six-turn sample remains the default review game.
- No backend is added; the active session continues to use browser storage.

## Review Focus

- A fresh game must persist and reload with its played main line using the existing saved-session validation; check by starting a game, playing several moves, and reloading.
- Playing a different move before an imported game's mainline continuation must still create an explored variation; check by importing a short PGN and deviating at an earlier ply.
- Extending the mainline leaf must add rows beyond the current six-turn sample; check with a self-play line longer than the sidebar's visible height.
- Navigating backward and forward through a long game must retain the full line length, reach later moves, and bring the active row into view; check with the existing board controls and keyboard arrows.
- Replacing a session at the standard starting FEN must restart engine analysis after the prior result is cleared.
- A best-move arrow and piece-drag overlay must remain below the import dialog; check by opening Import PGN during each overlay state.

---

### Task 1: Support blank games and mainline continuation

**Files:**
- Modify: `src/chess/GameSession.ts`
- Modify: `src/chess/MoveTree.ts`

- [x] Add a `createNewGameSession` helper that creates a standard-position session with self-play headers, a valid PGN snapshot, an empty move tree, and the root as the current node.
- [x] In `appendMove`, mark a new child as mainline only when its parent is on the mainline and has no existing mainline child. Keep other additions as variations.
- [x] Add a navigation-line helper that starts with the path to the cursor, then follows the mainline child where available or the selected branch's first child otherwise.
- [x] Review the model paths: a fresh game extends its mainline, an imported game's deviation remains a variation, and extending the imported mainline leaf remains mainline.

### Task 2: Add New Game and keep the active score visible

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/ChessboardPanel.tsx`
- Modify: `src/components/MoveHistory.tsx`
- Modify: `src/App.css`

- [x] Add a New Game top-bar action that replaces the active session with `createNewGameSession` and clears analysis, classifications, and pending promotion state; cancel an active review first.
- [x] Increment a session revision on import and New Game, and include it in the position-analysis effect so same-FEN sessions start analysis again.
- [x] Use the full navigation line for the move counter, first/previous/next/last controls, and ArrowLeft/ArrowRight handlers.
- [x] Attach a ref to the move row containing `currentNodeId` and adjust only `.moves-scroll.scrollTop` when that row crosses the list's visible bounds.
- [x] Set the move list flex item to `min-height: 0` while retaining `overflow-y: auto`, so it can shrink within the move panel's maximum height.
- [x] Add `isolation: isolate` to `.chessboard-frame` so the chessboard library's absolute overlays remain inside the board stacking layer.
- [x] Keep the existing first/previous/next/last move controls and keyboard navigation unchanged in appearance.

### Task 3: Validate the user flows

**Files:**
- No additional files expected.

- [ ] Manually start New Game, play a line longer than six turns, and confirm every move appears in Game Score, the count updates, and the active row stays visible.
- [ ] Manually step backward in a long line and confirm Next, Last, and ArrowRight can still reach later moves and the counter retains the full line length.
- [ ] Manually start New Game after the standard-position engine result exists and confirm the engine analyzes the new session again.
- [ ] Manually confirm imported PGN mainlines and explored variations retain their current behavior.
- [ ] Manually open Import PGN while a board arrow is visible and while dragging a piece; confirm neither overlay covers the dialog.
- [x] Run `npm run build` and `npm run lint` to catch TypeScript, bundling, and lint errors. Do not add or run automated tests unless requested.
