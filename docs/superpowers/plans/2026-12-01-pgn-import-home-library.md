# PGN Import and Home Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Make pasted PGNs queueable, distinguish text from file import, save queued text games into the connected folder when permitted, and keep that folder's game list available on the main page.

**Architecture:** App owns the in-memory PGN queue and active session. The import dialog owns only its selected mode and current textarea/file input. A shared queue panel appears in both the dialog and the main page. Saving is explicit per queue entry; the local folder library remains mounted on the main page, while pgnFolder utilities handle permission requests and unique file writes. The app stays frontend-only.

**Tech Stack:** React 19, TypeScript, Vite, chess.js, browser File System Access API.

**Spec:** docs/superpowers/specs/2026-12-01-pgn-import-home-library-design.md

## Global Constraints

- Edit the current ChessTraces checkout at C:\Users\sunio\Documents\GitHub\chess-traces.
- Do not add a backend or package dependency.
- Queue entries and the selected folder handle live only for the current page session; reconnect after reload.
- Treat each pasted PGN as one game. Do not split multi-game text.
- Removing a queue entry must not delete a saved local file.
- Never overwrite an existing local PGN file.
- Validate edited PGN text before changing queue or disk contents; keep edits to a saved queue entry linked to its original folder and file.
- Do not add or run tests unless the user asks to test or verify implementation.

## Review Focus

- Invalid PGN text must fail before queue insertion or file writing, with an inline error and no active-session replacement.
- If write permission is denied or the folder is unavailable, keep a valid game in the temporary queue and clearly show that it was not saved.
- A filename collision must select a new unique filename rather than overwrite.
- A failed local file import must leave the active game unchanged and keep the library usable.
- Folder switching or permission loss must not display stale file rows from the previously selected folder.

---

### Task 1: Add safe local PGN writes

**Files:**
- Modify: src/utils/pgnFolder.ts

**Interfaces:**
- Consumes: existing PgnDirectoryHandle, choosePgnFolder, and folder permission helpers.
- Produces: savePgnFile(folder: PgnDirectoryHandle, pgn: string, title: string): Promise<string>, returning the created filename or throwing a user-displayable error.

- [x] Extend the directory permission types to support checking and requesting read/write access when a save is attempted.
- [x] Implement savePgnFile to sanitize a title into a .pgn filename, inspect existing names, add a numeric suffix on collision, write the PGN with createWritable(), and close the writer before returning the filename.
- [x] Preserve the read-only folder-listing behavior until the user explicitly saves a pasted game and grants write access.

**Checkable result:** A saved PGN uses a unique filename and reports a clear failure when permission or writing fails.

### Task 2: Add page-session queue and distinct import modes

**Files:**
- Modify: src/App.tsx
- Modify: src/components/PgnImportDialog.tsx
- Create: src/utils/pgnQueue.ts
- Create: src/components/PgnQueuePanel.tsx

**Interfaces:**
- Consumes: savePgnFile from Task 1 and createGameSession from src/chess/GameSession.ts.
- Produces: PgnQueueEntry with id, original validated PGN, display title, saved filename (nullable), and save message (nullable); App callbacks addPgnToQueue, saveQueuedPgn, openQueuedPgn, and removeQueuedPgn.

- [x] Define the queue entry type and a small title helper in src/utils/pgnQueue.ts, using PGN headers with a readable fallback.
- [x] Keep queue state in App so closing the import dialog does not discard entries.
- [x] Implement addPgnToQueue to validate and append the valid game to the queue without showing a success alert or writing a file.
- [x] Add a per-entry save action that writes the original PGN to the connected folder, updates its saved status, and refreshes the local library.
- [x] Change the dialog to clearly separated **Paste PGN** and **Choose PGN file** modes. Paste mode uses **Add to queue**; file mode reads one selected file and imports it directly.
- [x] Make queued-game details clickable to open the game, keeping **Save to local folder** (or **Connect local folder**) and **Remove** as separate actions.
- [x] Keep the modal open for further queue additions; close it when the user opens a queued game or imports a file.

**Checkable result:** Multiple pasted games appear in the dialog and on the home page, open by clicking their title, save individually, and can be removed without replacing the active game until explicitly opened.

### Task 3: Keep the local library on the main page

**Files:**
- Modify: src/App.tsx
- Modify: src/components/PgnFolderLibrary.tsx
- Modify: src/App.css

**Interfaces:**
- Consumes: existing folder selection/list/open behavior and save filename result from Task 1.
- Produces: a main-page pasted-game queue above the **Your games** local folder list, where queued PGNs can be saved into the connected folder.

- [x] Mount the shared pasted-game queue and PgnFolderLibrary on the main page below the page heading and above the review workspace; include **Import PGN**, scroll-to-board on open, and **Back to games** navigation.
- [x] Remove dialog-only import-version props and stale modal coupling while retaining request sequencing, permission recovery, and error handling.
- [x] Keep periodic scanning and focus/visibility refresh active while the page is open; refresh promptly after a successful text save.
- [x] Give each local PGN a clear **Open** action and retain empty, unsupported-browser, unreadable-folder, and missing-permission states.
- [x] Update responsive styles so the library stays compact, scrollable for large folders, and usable on narrow screens.

**Checkable result:** The connected folder remains visible after the import dialog closes, and any listed file can replace the active review game.

### Task 4: Edit queued and local games

**Files:**
- Modify: src/App.tsx
- Modify: src/App.css
- Modify: src/utils/pgnFolder.ts
- Modify: src/utils/pgnQueue.ts
- Modify: src/components/PgnQueuePanel.tsx
- Modify: src/components/PgnFolderLibrary.tsx
- Modify: src/components/PgnImportDialog.tsx
- Create: src/components/PgnEditDialog.tsx

**Interfaces:**
- Consumes: queue entries, selected-folder handles, existing PGN validation, and local file read/write access.
- Produces: a shared filename-and-PGN editor for the queue and local library.

- [x] Remove the game title/date card from the review page heading.
- [x] Add accessible pencil buttons for queue rows and local-library files.
- [x] Validate edited PGN before updating queue state or writing a local file.
- [x] Remember a requested filename for an unsaved queue entry; use it when the user saves that entry to the connected folder.
- [x] Write changes to a saved queue entry's linked file and refresh the library after updates.
- [x] Write local-library edits to the selected folder, rejecting destination name collisions and reporting partial rename failures.

**Checkable result:** Both game lists open the same editor; saved queue edits persist to their file, unsaved queue edits remain queued, and local-library edits appear in the chosen folder.

### Task 5: Review the completed implementation

**Files:**
- Review all files listed in Tasks 1–4.

**Interfaces:**
- Consumes: the completed feature.
- Produces: a buildable, lint-clean implementation matching the approved design.

- [x] Run `npm run build` and resolve any type or bundler errors.
- [x] Run `npm run lint` and resolve any lint errors.
- [x] Compare the final implementation against every acceptance item in the approved design document without running the test suite.

---

## Self-Review

- Spec coverage: distinct text/file import, queue behavior, and explicit queue saving are in Task 2; safe saving is in Task 1; the home-page queue, local library, and refresh behavior are in Task 3; session boundaries are preserved in Tasks 2 and 3.
- Interfaces: Task 1 returns a filename string; Task 2 stores that value as savedFileName after an explicit save; Task 3 refreshes the mounted library after a successful save.
- Scope: no backend, dependencies, multi-game parsing, or file deletion were added to the plan.
- Verification: build and lint passed; automated tests were not run, per the project instruction for this task.
