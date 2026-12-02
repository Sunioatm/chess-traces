# PGN Import and Home Library Design

## Intent

Make it clear whether a game is being pasted or opened from a file, keep pasted games in a manageable queue, and let the user open another saved game from the main page after reviewing the current one.

## Goals

- Separate **Paste PGN** and **Choose PGN file** into distinct import modes.
- Let the user add one pasted PGN game at a time to a temporary queue, open any queued game, and remove queue entries.
- Show the pasted-game queue in both the import dialog and on the home page without displaying a success alert after each addition.
- Show the connected local folder's PGN files on the main page so another game can be opened without reopening the import dialog.
- Let the user explicitly save an unsaved queued game into the connected local folder.
- Let the user edit the file name and PGN for queued games and local-library files.
- Remove the active game title/date card from the page heading.
- Keep all parsing, queue state, and folder access in the browser; no backend is added.

## Non-goals and constraints

- The queue clears when the page is closed or reloaded.
- A queue removal only removes the queue entry. It does not delete a PGN file already saved in the local folder.
- The current PGN parser handles one game per entry; this change does not split a multi-game PGN automatically.
- The browser can only access a folder the user chooses and permits. The folder handle remains in app memory for the current page session; after a reload the user reconnects it.
- The app does not monitor the folder while closed and does not delete or move local files.

## Approaches considered

1. **Keep the review page and add a home-page queue and library (recommended).** Share the pasted-game queue between the import modal and main page, then list connected-folder games below it. This uses the existing single-page structure and makes local games available without adding navigation.
2. **Create a separate library screen and review screen.** This gives the library more room, but adds navigation and a new page state to an app that currently reviews games on one page.
3. **Put the library in the review sidebar.** This avoids another page section, but crowds the existing move history and engine controls, especially on narrow screens.

## Design

- **Import modal:** Provide two clearly named mode controls: **Paste PGN** and **Choose PGN file**. Paste mode has a labeled PGN text area and an **Add to queue** action. File mode has a single-file .pgn picker and imports that file directly into the active review.
- **Text queue:** Show each queued game's identifying title in the import dialog and on the home page. Clicking its title opens it in the active review; keep **Save to local folder** and **Remove** as separate row actions. Queue entries exist for the current page session. Adding a game shows it in the queue without a separate success alert.
- **Saving pasted games:** Adding a pasted PGN only adds it to the temporary queue. Each unsaved entry has a **Save to local folder** action. Do not overwrite an existing file. Request browser write permission for the selected folder when needed. If no folder is connected, the entry offers **Connect local folder**, which closes the dialog if needed and takes the user to the folder controls. Show save success on the entry without a separate success alert; keep failures on the entry so saving can be retried.
- **Home-page library:** Show the pasted-game queue below the page heading, with an **Import PGN** action in its heading. Keep the local folder list in a **Your games** section directly below the queue and above the review workspace. Keep both lists bounded and vertically scrollable for long lists. Each local file has an **Open** action; selecting one replaces the active review using the existing PGN parser. Opening any game scrolls the board into view; **Back to games** scrolls back to the queue.
- **Refresh and access:** Continue scanning the chosen folder while ChessTraces is open, refresh on focus/visibility changes, and refresh immediately after writing a PGN. Keep folder errors, missing permission, unsupported picker, and empty folder states visible with a recovery action.
- **Session boundary:** Closing or reloading the page clears the pasted queue and the selected folder handle. Saved PGN files remain on disk; the user reconnects the folder to list them again.
- **Editing games:** A pencil button opens a labeled editor for the file name and PGN. Validate the PGN before saving. An unsaved queued game is updated in memory and keeps its requested filename for a later save. Editing a saved queue entry updates its linked file too; editing a local-library row writes to that selected file. A rename checks for a destination collision and never intentionally overwrites another file. If the browser writes the new name but cannot remove the old name, show the error and refresh the library so both files remain visible. Remove the title/date card to keep the heading focused on the review action.

## Acceptance

- Paste and file import are visually distinct and expose only the controls relevant to the selected mode.
- A valid pasted game is quietly queued and shown in both the dialog and home page; clicking its title loads the board and scrolls the review into view; **Back to games** returns to the queue.
- Saving an unsaved queued game with a writable connected folder creates a new .pgn file without overwriting another file, and the file appears in the main-page library.
- Without a connected folder, the game remains usable in the current-session queue and its **Connect local folder** action leads to the folder controls.
- The local library remains available after the import modal closes and can open another game after the active review is finished.
- Empty, unsupported, unreadable, and permission-denied folder states provide a clear next action.
- The queue clears on page reload; saved files remain in the chosen folder and can be listed again after reconnecting.
- Queued and local-library games expose a pencil action that edits both filename and PGN; valid edits appear in the queue or local folder, and saved queue edits update the linked local file.
- The page heading no longer shows the active game's title/date card.
