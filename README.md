# Sudoku Duel

Realtime 2-player competitive Sudoku built as a TypeScript monorepo.

Two players race on the same generated puzzle. The first correct completion wins. Each player has a separate board state, a separate timer, notes mode, undo, erase, and a server-enforced mistake limit. Spectator mode and reconnect support are included.

## Architecture

### Stack

- Frontend: Next.js 15 App Router, React 19, Tailwind CSS, Zustand
- Backend: Node.js, Express, Socket.IO
- Shared package: Sudoku engine, symbols, schemas, protocol types
- Validation: Zod
- Deployment split:
  - `apps/web` on Vercel
  - `apps/server` on Railway or Render

### Why this stack

- Next.js gives fast routing, a clean deployment path, and a strong React App Router setup for responsive UI.
- Socket.IO handles room-based realtime sync, reconnects, and browser compatibility without custom protocol work.
- The backend is authoritative, which matters for competitive fairness:
  - puzzle solution never goes to the client
  - mistake counting is enforced server-side
  - win/loss/draw transitions happen once in one place
- The shared package avoids drift between frontend and backend for board symbols, room payloads, and Sudoku generation.

### System design

- Room system:
  - private room creation
  - join by room code
  - matchmaking by grid size + difficulty
  - spectator join by room code
- Player identity:
  - REST room endpoints return a session token
  - the client stores that token in local storage
  - Socket.IO resumes the session on reconnect
- Conflict handling:
  - players do not write to a shared board
  - each player has an isolated server-side board reducer
  - simultaneous actions are conflict-free and snapshots stay synchronized
- Game state sync:
  - REST is used for room/session creation
  - Socket.IO is used for snapshots, notifications, actions, and reconnect

## Features

- 9x9 and 16x16 boards
- Easy, Medium, Hard, Expert, Extreme
- Same generated puzzle for both players
- Immediate validation on every move
- Notes mode with visual ON/OFF state
- Undo and erase
- Mobile-friendly keypad
- Mistake elimination after the 4th wrong move
  - players may make up to 3 mistakes
  - if mistakes become greater than 3, that player loses
- Opponent decision flow after elimination
  - accept win immediately
  - continue solving
  - double-fail becomes draw
- Player timers
- End-game result screen
- Spectator mode
- Reconnect support
- Light and dark theme
- Lightweight notification sounds

## Folder structure

```text
.
├── apps
│   ├── server
│   │   └── src
│   │       ├── config.ts
│   │       ├── index.ts
│   │       └── match-manager.ts
│   └── web
│       ├── app
│       │   ├── room/[roomCode]/page.tsx
│       │   ├── globals.css
│       │   ├── layout.tsx
│       │   └── page.tsx
│       ├── components
│       ├── lib
│       └── stores
├── packages
│   └── shared
│       └── src
│           ├── protocol.ts
│           └── sudoku
│               ├── generator.ts
│               ├── index.ts
│               ├── solver.ts
│               └── utils.ts
├── .env.example
├── package.json
└── tsconfig.base.json
```

## How the game works

1. A player creates a room or enters matchmaking.
2. The server generates one Sudoku puzzle and keeps the solution private.
3. Each player gets the same givens board, but each player has an independent progress board.
4. Every move is sent to the server:
   - correct value: accepted
   - wrong value: left on the board, marked invalid, mistake counter increments
5. Undo reverts the last board/note change, but mistake history remains.
6. If a player exceeds 3 mistakes:
   - that player is marked failed
   - the opponent receives a realtime decision prompt
7. Match resolution:
   - first solved board wins
   - accepted win ends immediately
   - if both players fail, result is draw

## Sudoku engine

- Supports `9x9` and `16x16`
- Generates a valid solved board using randomized Sudoku-preserving permutations
- Removes clues while preserving uniqueness with a generic backtracking uniqueness check
- Difficulty is controlled by target clue counts per grid size
- Uses symbols:
  - `9x9`: `1-9`
  - `16x16`: `1-9`, `A-G`

## Environment variables

Create a root `.env` from `.env.example`.

| Variable | Used by | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_SERVER_URL` | web | Public backend URL used by the browser for REST and Socket.IO |
| `CLIENT_ORIGIN` | server | Allowed frontend origin for CORS and Socket.IO |
| `PORT` | server | Backend port |

Example:

```env
NEXT_PUBLIC_SERVER_URL=http://localhost:4000
CLIENT_ORIGIN=http://localhost:3000
PORT=4000
```

## Local setup

### Requirements

- Node.js `>= 20.11.1`
- npm `>= 10`

### Install

```bash
npm install
```

### Run in development

This runs:

- shared package build watcher
- Socket.IO/Express backend
- Next.js frontend

```bash
npm run dev
```

Open:

- web: `http://localhost:3000`
- server health: `http://localhost:4000/health`

## Build and production run

### Typecheck

```bash
npm run typecheck
```

### Full production build

```bash
npm run build
```

### Start only the backend

```bash
npm run start:server
```

### Start only the frontend

```bash
npm run start:web
```

## Deployment guide

### Recommended deployment split

Do not deploy the Socket.IO backend as a Vercel serverless function. This app needs a long-lived realtime server.

Use:

- Vercel for `apps/web`
- Railway or Render for `apps/server`

### 1. Push to GitHub

```bash
git init
git add .
git commit -m "Initial Sudoku Duel app"
git branch -M main
git remote add origin <your-repo-url>
git push -u origin main
```

### 2. Deploy backend on Railway or Render

Use the repo root as the project root.

Build command:

```bash
npm install && npm run build:server
```

Start command:

```bash
npm run start:server
```

Environment variables:

- `PORT=4000`
- `CLIENT_ORIGIN=https://your-vercel-domain.vercel.app`

After deploy, note the public backend URL, for example:

```text
https://sudoku-duel-api.up.railway.app
```

### 3. Deploy frontend on Vercel

Create a Vercel project from the same GitHub repo.

Recommended settings:

- Framework preset: `Next.js`
- Root directory: repo root
- Install command:

```bash
npm install
```

- Build command:

```bash
npm run build:web
```

Set:

- `NEXT_PUBLIC_SERVER_URL=https://your-backend-domain`

If you use a custom Vercel domain, update `CLIENT_ORIGIN` on the backend to match it.

### 4. Final CORS check

After both deploys:

- open the Vercel site
- create a room
- join from a second browser or device
- confirm both boards receive live updates

## Key design decisions

- Server-authoritative validation:
  - prevents leaking the full puzzle solution to the client
  - keeps mistakes and match resolution trustworthy
- REST + WebSocket split:
  - REST is better for room creation and shareable navigation
  - WebSocket is better for low-latency gameplay
- Shared package:
  - one source of truth for types and the Sudoku engine
- Reconnect support:
  - the browser stores a session token per room
  - Socket.IO can resume the same room identity after refresh/disconnect

## Verification completed

These checks were run successfully:

- `npm install`
- `npm run typecheck`
- `npm run build`
- Node runtime smoke test for shared puzzle generation
- backend startup + `/health` check

## Notes

- The repository may contain generated build output locally after running the build commands, but source files live only under `apps/` and `packages/`.
- `16x16` generation is intentionally conservative on clue counts so room creation stays fast while still preserving uniqueness.
