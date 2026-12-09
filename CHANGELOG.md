# Changelog

All notable changes to Nashir are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.4.2] - 2026-12-09

### Added

- **Command palette** (Ctrl+P or Ctrl+K, or the button in the title bar): run any command, jump to a heading, switch to an open document or open a recent file by typing a few letters.
- README, website and shortcut docs describe editing.

## [0.4.1] - 2026-12-09

### Changed

- **Editor interface:** view switcher with icons (Read, Split, Edit), a status chip (saved / unsaved / not saved yet), a Save button that turns primary when there is something to save, an icon formatting toolbar, wider comfortable text margins and a word / character / line count.
- **Speed:** the preview is refreshed after a longer pause (and when you leave the editor) instead of re-rendering the whole document while you type; the title bar no longer shows a duplicate icon.

## [0.4.0] - 2026-12-09

### Added

- **Editing.** Nashir is no longer read-only: create a **new document** (Ctrl+N), **paste Markdown from the clipboard** as a document (Ctrl+Shift+V), or switch any file to **Edit** or **Split** (live preview) view (Ctrl+E). A formatting toolbar (bold, italic, headings, lists, tasks, quote, code, link, image, table, diagram, divider), **Save / Save as** (Ctrl+S, Ctrl+Shift+S), an unsaved-changes marker on the tab, and a "Save changes?" prompt when closing. Unsaved edits are kept as drafts and restored on the next start.

### Fixed

- **Diagrams:** dragging now moves a diagram at any zoom, with no tool to switch on; diagrams are no longer cut off in the page (the frame grows with the diagram); the full-window view is a framed card with a clear **Close** button (and Esc) that no longer sits under the window's own buttons.

## [0.3.1] - 2026-12-03

### Changed

- **Diagrams:** the decorative motion (fade-in, flowing connectors) is removed. A **hand tool** now lets you drag a diagram that does not fit its frame, in the page and in the full-window view; zoom, fit and Ctrl + wheel stay.
- **Settings:** font choices sit on their own line instead of wrapping beside the label; the last row of each card no longer shows a stray divider; the side menu shows the version.

### Fixed

- A black vertical line beside the outline and the settings menu (logical border colors are not applied by the text renderer; the hairline is now a drawn element).

## [0.3.0] - 2026-12-03

Right-to-left lists fixed at the root, automatic updates, redesigned settings and a better diagram viewer.

### Added

- **Updates:** Nashir checks GitHub Releases at start-up (at most every 6 hours, can be turned off) and shows a banner with *Update now*, *What's new*, *Skip this version* and *Later*. The installer is downloaded, checked against the release's published SHA-256 and, on an installed Windows copy, run silently so the app restarts updated. Portable copies open the download page. *Help → Check for updates…* and the Updates settings page check on demand.
- **Settings:** a side menu with icons (tabs along the top on a phone) with pages General, Appearance, Reading, Documents, Diagrams, Updates, Privacy and About. New options: status bar, number of recent files, file-change notifications, diagram fit, automatic updates.
- **Diagrams:** fit to width (now the default, switchable), Ctrl + wheel and pinch zoom, a full-window view with drag-to-move, a fit button.

### Fixed

- Bullets and quote bars of right-to-left lists were drawn at the left edge (the text view positions them physically); they now sit on the right, covered by a geometry test.

## [0.2.0] - 2026-12-03

Native Shell 0.8, correct direction for lists, more diagrams, a phone-ready layout and a redesigned website.

### Added

- **Mermaid:** timeline, quadrant chart and XY chart (bars and lines); flowchart `classDef`, `class`, `:::name` and `style` colors, also in SVG export. 13 diagram types in total.
- **Window:** opens maximized by default; a setting chooses maximized, full screen or normal size; F11 toggles full screen.
- **Responsive layout:** below 820 points the outline becomes a drawer, below 560 the chrome tightens; touch targets grow to 44 points on touch devices; safe-area insets are respected. Headless tests cover a 390×844 phone. Android and iOS builds are not yet verified.
- **Website:** redesigned landing page with live release information, checksums, installation steps, FAQ and the new diagrams.

### Changed

- Built on **Native Shell 0.8.0** (was 0.4.0).
- A list, quote or table whose direction differs from the text around it gets its own section, so bullets, numbers and quote bars sit on the correct side.

### Fixed

- Arabic lists after English passages were laid out left to right, with markers on the wrong side.

## [0.1.0] - 2026-11-09

The first release of Nashir (ناشر), a native Markdown reader for Windows built on Native Shell 0.4.

### Added

- **Reading:** CommonMark + GitHub Markdown (tables, task lists, alerts, strikethrough, autolinks, footnotes), math, highlighted code with a copy action, local images (inlined by the native module), remote images on request, YAML front matter shown as a metadata card.
- **Arabic & RTL:** per-section direction detection, `writingDirection: auto` per paragraph, code blocks kept left-to-right, Arabic interface by default with English and French; interface language independent from document direction.
- **Mermaid:** native layout and drawing of flowchart, sequence, class, state, ER, Gantt, pie, mindmap, gitGraph and journey diagrams; Arabic labels; zoom, expanded view with panning, copy source, SVG export (light/dark); clear message and source for unsupported types.
- **Navigation:** outline sidebar with the current section highlighted and filtering, bookmarks per document, previous/next heading, links to anchors and to other Markdown files.
- **Search:** Arabic-aware (diacritics, tatweel, hamza forms, alef maqsura, taa marbuta, Eastern digits) and case-insensitive, on a background thread, with result count, snippets, highlighted matches and F3 / Shift+F3 navigation.
- **Tabs & session:** multiple documents in tabs, pinning, close others, reopen closed, restore last session and reading positions, recent documents.
- **Files:** open dialog, drag and drop, file association arguments, `.md` `.markdown` `.mdown` `.mkd` (and more), file validation (size limit, binary detection), UTF-8/UTF-16/Windows-1256 decoding, change detection with a reload banner, clear error screens with retry.
- **Reading settings:** themes (system, light, paper, dark), text size, line spacing, content width, reading and code fonts, comfort reading mode, full screen.
- **Windows:** custom title bar with native caption buttons, application menu, Inno Setup installer with Start menu/desktop shortcuts and file associations, portable zip, optional code signing in CI.
- **Brand:** the ن (noon) mark, app icons 16–1024, Windows `.ico`, wordmark, social preview, brand guide.
- **Quality:** 55 engine unit tests, 12 headless UI tests of the real `App.tsx` on NSH's engine, strict TypeScript checking against NSH's generated declarations, a 100 KB–50 MB benchmark, CI on every push.
- **Website:** bilingual landing page deployed to GitHub Pages.

[Unreleased]: https://github.com/thabetrighi/nashir/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/thabetrighi/nashir/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/thabetrighi/nashir/releases/tag/v0.1.0
