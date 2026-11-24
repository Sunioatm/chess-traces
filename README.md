# ChessTraces

ChessTraces is a browser-based chess game review and analysis workspace. Import a PGN, replay every move, inspect a local Stockfish evaluation, and explore alternate lines without losing the original game.

## Run locally

Requirements: Node.js 20.19+ or 22.12+ and npm.

```bash
npm install
npm run dev
```

Open the local Vite address printed in the terminal. To run the checks or build a static version:

```bash
npm test
npm run build
npm run preview
```

## Review a game

Choose **Import PGN** to paste a standard chess PGN or load a `.pgn` file. Paste a PGN exported from Chess.com or another chess platform.

To browse a folder of saved games, choose **Connect Downloads folder** in the import dialog and grant read access. ChessTraces lists the folder's `.pgn` files and refreshes the list every three seconds while the dialog is open. The folder selection is kept for the current browser session; select it again after reloading the page. Browsers without directory-picker support can still import a single PGN or paste its text.

Use the move list or navigation controls to select a position. Drag a piece or select its square and destination to try a legal move. ChessTraces stores each new line alongside the imported game. Select **Analyze full game** to review the original main line and build the evaluation graph.

The sample game is available when no previous session is saved.

## Project structure

- `src/chess/` parses PGNs and manages the main line and variations.
- `src/engine/` starts and coordinates the Stockfish UCI worker.
- `src/analysis/` classifies played moves from engine evaluation loss.
- `src/components/` contains the board, move history, import form, and evaluation graph.
- `public/engine/` contains the local Stockfish single-threaded WASM build and license.

## Analysis and storage

The engine runs in a browser Web Worker. ChessTraces uses the Stockfish 19 lite single-threaded build, which works without cross-origin isolation and keeps the bundled engine smaller than the full network build. Analysis depth is adjustable. A deeper search takes longer, especially on older devices.

ChessTraces stores the imported PGN, game headers, selected position, move tree, and settings in this browser's `localStorage`. It does not upload games or require an account. Clearing browser storage clears the saved session.

Move labels use a transparent local heuristic based on evaluation loss from the moving player's perspective. The labels are an educational guide and are not intended to reproduce Chess.com's proprietary classification method.

## Current scope

The MVP supports standard-chess PGN import, including custom-FEN starts, move replay, legal alternate lines, local position analysis, main-line game review, move labels, a clickable evaluation graph, and local session restore. It does not fetch games by Chess.com username, import existing PGN variations, synchronize across devices, or provide an AI coach.

## Third-party engine

Stockfish.js is distributed under the GNU General Public License, version 3. The bundled license is at [`public/engine/COPYING.stockfish.txt`](public/engine/COPYING.stockfish.txt). The engine source and release information are available from [the Stockfish.js project](https://github.com/nmrugg/stockfish.js).
