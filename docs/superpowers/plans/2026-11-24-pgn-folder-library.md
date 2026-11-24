# Local PGN Folder Library Implementation Plan

> **For agentic workers:** Use the executing-plans skill to implement each task with test-first steps and checkboxes.

**Goal:** Show the `.pgn` files in a user-selected local folder in the Import PGN dialog and refresh the list while the dialog is open.

**Architecture:** Use the browser directory picker for read-only access, keep the selected handle in app memory, and enumerate direct `.pgn` children. A small React library component owns permission, refresh, and selection state; selected files use the app's existing PGN import callback.

**Tech Stack:** React 19, TypeScript, File System Access API, Vitest, Testing Library.

**Spec:** `docs/superpowers/specs/2026-11-24-pgn-folder-library-design.md`

## Global Constraints

- Use read-only folder access; never write, delete, or upload local files.
- List direct `.pgn` children only, newest first; do not recurse into subfolders.
- Refresh every three seconds only while the Import PGN dialog is open, plus on tab focus.
- Keep paste and single-file import available as fallback.
- Explain permission and browser support limitations in the UI.

## Review Focus

- A folder with no PGNs shows a useful empty state; test empty enumeration.
- Uppercase `.PGN` files are included and non-PGN files are excluded; test extension filtering.
- Newer files sort first and ties sort by name, including locale-equivalent names; test deterministic ordering across input orders.
- A folder permission error keeps the dialog usable and offers both permission recovery and a different folder; test denied-permission state.
- Folder listing errors stay separate from permission errors and retain a usable refresh path.
- Folder scans discard results from a previous selection; stale file reads do not import after Cancel, folder change, or a newer manual import.
- A malformed PGN does not replace the current game; its error remains visible through background refresh and clears on a new import attempt.
- Automatic scans refresh every three seconds, when the document becomes visible, and when the window regains focus; overlapping scans coalesce.

---

### Task 1: Local PGN directory access

**Files:**
- Create: `src/utils/pgnFolder.ts`
- Test: `src/utils/pgnFolder.test.ts`

**Interfaces:**
- Produces `PgnFileEntry = { name: string; lastModified: number; size: number; handle: FileSystemFileHandle }`.
- Produces `choosePgnFolder(): Promise<PgnDirectoryHandle>` using `{ id: 'chess-traces-pgn-folder', mode: 'read', startIn: 'downloads' }`.
- Produces `listPgnFiles(folder: PgnDirectoryHandle): Promise<PgnFileEntry[]>`, `readPgnFile(file: FileSystemFileHandle): Promise<string>`, and `hasPgnFolderReadPermission(folder: PgnDirectoryHandle): Promise<boolean>`.

- [x] **Step 1: Write failing utility tests** named `lists direct PGN files newest first with a filename tie-breaker`, `returns an empty list when the folder has no PGNs`, `reads text from a selected PGN handle`, `starts folder picking in Downloads with read-only access`, and `reports missing read permission`. Assert that uppercase `.PGN` is included, non-PGN files and nested folders are omitted, and ties are alphabetical.
- [x] **Step 2: Run `npm test -- src/utils/pgnFolder.test.ts`** and confirm expected missing-export failures.
- [x] **Step 3: Implement picker, permission query, directory scan, and file read helpers.** Use only user-selected handles; propagate scan/read errors for UI display.
- [x] **Step 4: Run `npm test -- src/utils/pgnFolder.test.ts`** and confirm all utility assertions pass.
- [x] **Step 5: Commit** with message `feat: add local PGN directory access`.

### Task 2: Import dialog folder library

**Files:**
- Create: `src/components/PgnFolderLibrary.tsx`
- Create: `src/components/PgnFolderLibrary.test.tsx`
- Modify: `src/components/PgnImportDialog.tsx`
- Modify: `src/App.css`
- Modify: `README.md`

**Interfaces:**
- `PgnFolderLibrary` receives `folder: PgnDirectoryHandle | null`, `onFolderChange(folder: PgnDirectoryHandle | null): void`, and `onImport(pgn: string): string | null`; successful import closes the parent dialog through the existing callback, while a returned error remains visible.
- `PgnImportDialog` continues to own paste and single-file workflows and renders the folder library below them.

- [x] **Step 1: Write failing component tests** for unsupported browsers, folder selection, empty folders, permission checking/recovery, interval/visibility/focus refresh, PGN import, persistent malformed-PGN errors, stale reads, folder switching, enumeration errors, and Import PGN dialog integration.
- [x] **Step 2: Run `npm test -- src/components/PgnFolderLibrary.test.tsx`** and confirm expected missing-component failures.
- [x] **Step 3: Implement the folder connection controls and list.** Keep the handle in App state so closing/reopening the dialog during one browser session retains it; request permission only from a user action, rescan every three seconds while mounted, rescan on `visibilitychange`, and clean up the timer/listener on unmount. A page reload requires choosing the folder again.
- [x] **Step 4: Add responsive, accessible styles** consistent with the existing dark/light themes. Include filename, modified time, empty/loading/error states, and a labeled button for each PGN.
- [x] **Step 5: Run component tests and `npm run lint`** and confirm the list flow passes without source warnings.
- [x] **Step 6: Commit** with message `feat: show local PGN library in import dialog`.

### Task 3: Full verification and commit

**Files:**
- Verify: all changed project files.

- [x] **Step 1: Run `npm test`** and confirm all existing and new tests pass.
- [x] **Step 2: Run `npm run build` and `npm run lint`** and confirm both succeed.
- [x] **Step 3: Inspect `git diff --check`, `git status --short`, and the task commits**; confirm the feature code and approved design/plan docs are the only intended changes.
- [x] **Step 4: Commit the completed verification checklist and confirm `git status --short` is empty.**

### Task 4: First code-review remediation

**Files:**
- Modify: `src/components/PgnFolderLibrary.tsx`
- Modify: `src/components/PgnFolderLibrary.test.tsx`
- Modify: `src/components/PgnImportDialog.tsx`
- Modify: `src/utils/pgnFolder.ts`
- Modify: `src/utils/pgnFolder.test.ts`
- Modify: `src/App.css`, `README.md`, and this plan

- [x] **Step 1: Add failing regression tests** for errors cleared by scans, out-of-order imports, stale folder scans, focus refresh, permission-state loading, and deterministic ordering for locale-equivalent names.
- [x] **Step 2: Fix the review findings.** Keep folder and import errors separate; invalidate stale imports and scans; offer a different-folder action and refresh after scan failures; refresh on window focus; and add an exact filename tie-breaker.
- [x] **Step 3: Run focused tests, lint, and build**; confirm the regression tests pass and the source has no lint warnings.
- [x] **Step 4: Commit the review fixes** with message `fix: harden local PGN import races`.
- [x] **Step 5: Run the full suite, production build, lint, and `git diff --check`; request a fresh read-only review.** The reviewer found three additional edge cases; Task 5 addresses them.

### Task 5: Second code-review remediation

**Files:**
- Modify: `src/components/PgnImportDialog.tsx`
- Modify: `src/components/PgnFolderLibrary.tsx`
- Modify: `src/components/PgnFolderLibrary.test.tsx`
- Modify: this plan

- [x] **Step 1: Add failing regression tests** for the first malformed import under React StrictMode, a failed first scan masquerading as an empty folder, and a slow file read keeping the list disabled after a newer manual attempt.
- [x] **Step 2: Fix the findings.** Separate lifecycle cancellation from the import version, show an unavailable state until enumeration succeeds, and tie the pending row indicator to its import version.
- [x] **Step 3: Run focused tests, lint, and build**; confirm all pass without source warnings.
- [x] **Step 4: Commit the final fixes** with message `fix: correct import dialog error states`.
- [x] **Step 5: Run the full suite, production build, lint, and `git diff --check`; request a fresh read-only review.** The reviewer found one permission-recovery case that still displayed a false empty state; Task 6 addresses it.

### Task 6: Permission-recovery listing state

**Files:**
- Modify: `src/components/PgnFolderLibrary.tsx`
- Modify: `src/components/PgnFolderLibrary.test.tsx`
- Modify: this plan

- [x] **Step 1: Add a failing regression test** for a folder that starts without permission, grants access, then fails its first enumeration.
- [x] **Step 2: Keep listing state unknown until enumeration succeeds.** Permission loss clears the listing instead of storing a false empty list.
- [x] **Step 3: Run focused tests, lint, and build**; confirm all pass without source warnings.
- [x] **Step 4: Commit the final scan-state fix** with message `fix: distinguish folder access from empty listing`.
- [x] **Step 5: Run the full suite, production build, lint, and `git diff --check`; request a final read-only review.** The final review found no issues.
- [x] **Step 6: Record the review and verification results, commit the checklist, and confirm the working tree is clean.**

### Final verification record

- `npm test`: 9 test files passed, 43 tests passed.
- `npm run build`: passed.
- `npm run lint`: passed with no source warnings.
- `git diff --check 2b32b6c..HEAD`: passed.
- Final read-only review of `2b32b6c..b5a422f`: ready to merge, no findings.
