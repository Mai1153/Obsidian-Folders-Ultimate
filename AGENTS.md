# AGENTS.md

**Folders Ultimate** is an Obsidian plugin for the file explorer: custom sorting, pinning and hiding
(based on Flexplorer) plus icons and colors for every folder and note.

## Stack

- TypeScript v6, React v19 (sort indicators only)
- Voicss (CSS-in-TS: `void \`css ...\`` blocks are collected into `styles.css`)
- tsdown (build), Bun (package management)

## Architecture

- `src/core/`: sorting, pinning, hiding, drag & drop, patches (from Flexplorer)
- `src/style/`: icons and colors: `style-manager.ts` resolves every item's look and decorates the explorer rows
- `src/ui/`: menus, modals, settings

## Scripts

- `bun dev` — development build in watch mode
- `bun run build` — production build
- `bun lint` — type check and linting
