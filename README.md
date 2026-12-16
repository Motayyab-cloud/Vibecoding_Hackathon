# Dino Run – Classic

A complete, high-performance, minimalist 2D endless runner inspired by the classic offline browser dinosaur game. Built with HTML5 Canvas, modern CSS3, and vanilla JavaScript with zero external dependencies.

---

## Features

- **Pure Canvas Graphics**: 100% procedurally drawn pixel-art dinosaur, cactus clusters, flying birds (pterodactyls with flapping wings), clouds, and terrain.
- **Accurate Jump & Duck Physics**:
  - Variable jump height (release jump early for short hops).
  - Fast-fall mechanic (press Down in mid-air to land quickly).
  - Ducking hitbox reduction to dodge low-flying birds.
- **Progressive Difficulty**: Dynamic speed scaling that increases with survival time up to a tuned maximum velocity.
- **Procedural Obstacle Spawning**: Single and clustered cacti, plus multi-altitude flying birds (low, mid, and high flyovers).
- **Day / Night Transition**: Smooth cycle between classic monochrome day and dark night mode every 700 points with stars and crescent moon.
- **Synthesized Retro Audio**: Zero external audio files; uses Web Audio API for jump sound, 100-point milestone chime, and game-over crash with instant mute toggle (`M`).
- **Responsive Controls**:
  - Desktop keyboard controls (`SPACE`, `UP`, `DOWN`, `P`, `M`).
  - Mobile touch controls (Tap canvas to jump, on-screen hold-to-duck and tap-to-jump pads).
- **High Score Persistence**: Best score automatically saved and loaded via `localStorage`.
- **Performance Optimized**:
  - Unified `requestAnimationFrame` loop driven by delta time (`dt`).
  - Device Pixel Ratio (DPR) crisp canvas scaling.
  - Automatic pause on browser tab visibility change.

---

## Controls

| Action | Desktop Keyboard | Mobile Touch |
| :--- | :--- | :--- |
| **Start / Jump / Restart** | <kbd>SPACE</kbd> or <kbd>&uarr;</kbd> or <kbd>W</kbd> | Tap Canvas or Tap <kbd>JUMP</kbd> |
| **Duck / Fast Fall** | <kbd>&darr;</kbd> or <kbd>S</kbd> | Hold <kbd>DUCK</kbd> button |
| **Pause / Resume** | <kbd>P</kbd> or Top Pause Button | Top Pause Button |
| **Toggle Mute** | <kbd>M</kbd> or Top Sound Button | Top Sound Button |

---

## Project Structure

```text
dino-run/
├── index.html        # Clean, accessible semantic HTML5 app shell
├── style.css         # Retro pixel styling, overlays & responsive layout
├── game.js           # Self-contained game engine, physics & canvas renderer
├── README.md         # Documentation & instructions
└── firebase.json     # Firebase Hosting static deployment configuration
```

---

## Local Development

You can run the game with any static HTTP server or open `index.html` directly in any modern browser:

### Using Python:
```bash
python -m http.server 8080
```
Then navigate to `http://localhost:8080`.

### Using Node.js:
```bash
npx serve .
```

---

## Firebase Hosting Deployment

The project is structured as a static site ready for Firebase Hosting:

1. Log in to Firebase CLI:
   ```bash
   firebase login
   ```
2. Initialize or select project:
   ```bash
   firebase use <PROJECT_ID>
   ```
3. Deploy:
   ```bash
   firebase deploy --only hosting
   ```
