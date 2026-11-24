# Local PGN Folder Library

## Intent

Show the user the PGN games already saved in a local PC folder, especially Downloads, from the existing Import PGN dialog. When a new PGN is saved while ChessTraces is open, it should appear in the list without requiring another file picker action.

## Goals

- Let the user choose a local folder through the browser's directory picker.
- List `.pgn` files from that folder, newest first, with filename and modified time.
- Refresh the listing periodically while the import dialog is open and when the tab becomes active again.
- Let the user open a listed PGN into the existing review flow.
- Keep the selected folder handle in app memory for the current browser session; check permission and offer a reconnect action when permission is unavailable.
- Keep the current manual file picker and paste workflows as fallbacks.

## Non-goals

- Read arbitrary folders without the user's explicit selection and browser permission.
- Write, delete, move, or upload files.
- Monitor the folder while ChessTraces is closed.
- Support non-PGN downloads as chess games.

## Approaches considered

1. **Browser folder picker with periodic scanning (selected).** The user chooses Downloads or another folder. ChessTraces keeps the directory handle in app memory for the current page session, lists PGNs, and rescans while the dialog is open. This fits the existing web app and provides automatic updates without packaging a desktop app.
2. **Desktop application with a native file watcher.** This can watch a configured path while the app is closed, but requires a Windows desktop package and installation workflow beyond the requested in-app list.
3. **Manual file selection only.** This is the current behavior and cannot show the existing folder contents or update after a download without another picker action.

## Behavior and constraints

- Start the directory picker in Downloads where supported, but allow selecting another folder.
- Use read-only access. Only `.pgn` files are listed; subfolders are not traversed.
- Refresh approximately every three seconds while the dialog is open; rescan immediately when the tab regains focus.
- Clicking a list item loads it through the existing PGN parser and closes the dialog on success. Invalid PGNs show an error and keep the dialog open.
- If directory picking is unavailable, retain paste and single-file import and explain that folder listing is unsupported in this browser.
- If a folder scan fails, show the error while keeping refresh and choose-another-folder actions available; do not mistake a read failure for a permission denial.
- Browser access depends on explicit user permission. The folder must be selected again after a page reload.

## Acceptance checks

- A selected folder's existing PGNs appear newest first.
- Non-PGN files and nested folders are omitted.
- A new PGN added to the selected folder appears after the next scan.
- Selecting a listed valid PGN opens that game; invalid PGN content reports an error without replacing the current game.
- Missing/denied permission, unsupported picker, and an empty folder have clear UI states.
- Existing paste and manual file import continue working.
