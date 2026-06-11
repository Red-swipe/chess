# Chess Website

My attempt to build a chess website.

A fully functional chess application with Player vs Player and Player vs Bot modes, built with vanilla JavaScript.

## Features

- **Player vs Player** — Play against a friend on the same device
- **Player vs Bot** — Play against an AI opponent with adjustable difficulty (Easy / Medium / Hard / Custom ELO)
- **Move History** — Scrollable move log with captured pieces display
- **AI Opponent** — Custom chess engine with configurable ELO rating (0–3000)
- **Hint Mode** — Toggle AI move suggestions during gameplay (PvB only)
- **Chess Clock** — Optional timer with configurable time controls
- **Sound Effects** — Audio feedback for moves, captures, checks, and game end
- **Dark Mode** — Toggle between light and dark themes
- **Responsive Design** — Adapts to desktop and mobile viewports
- **Confirmation Guardrails** — Confirm before destructive actions (Reset, Resign, Draw)
- **HOME+ Menu** — Resign, Draw, and Menu options grouped in a dropdown

## How to Play

1. Open `index.html` in a browser
2. Click **Play** for a local 2-player game, or **Play with Bot** to face the AI
3. For bot games, select a difficulty level and choose your side (White/Black)
4. Click a piece to select it, then click a highlighted square to move

## Tech Stack

- **Vanilla JavaScript** — Game logic, AI engine, UI rendering
- **CSS** — Minimalist design system with glassmorphism panels, CSS Grid layout
- **HTML5** — Semantic markup with wizard-based game setup

## Project Structure

```
chess-app/
├── index.html          — Main entry point
├── style.css           — All styles (light/dark themes, layout, components)
├── script.js           — Game UI, controls, settings, interactions
├── engine/
│   ├── board.js        — Board state management
│   ├── moves.js        — Move generation & validation
│   ├── ai.js           — AI opponent with configurable ELO
│   └── evaluator.js    — Position evaluation & best move search
└── README.md
```
