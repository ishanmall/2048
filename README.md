# 🎮 3D 2048 — Physics-Based Puzzle Game

**3D 2048** is an interactive three-dimensional puzzle game built using **JavaScript and Three.js**. It transforms the classic 2048 number-merging concept into a 3D tabletop experience with animated tiles, realistic lighting, physics-based movement and progressively challenging gameplay mechanics.

Merge matching numbered tiles, increase your score, and reach the highest possible tile while adapting to new obstacles and special mechanics.

## ✨ Features

### 🎲 3D Game Board
- Fully rendered 3D 4×4 puzzle board.
- Detailed tabletop design with metallic gold trim.
- Recessed tile slots and individual 3D number blocks.
- Vibrant tile colours with custom number textures.
- Perspective camera with responsive positioning.
- Real-time shadows, ambient lighting and atmospheric fog.

### 🔢 Classic 2048 Gameplay
- Combine two matching tiles to create a higher-value tile.
- Random generation of new tiles after valid moves.
- Score tracking and highest-tile tracking.
- Best score saved locally in the browser.
- Game-over detection when no valid moves remain.
- Restart and rematch functionality.

### ⚛️ Progressive Difficulty System

The game introduces additional mechanics as the score increases.

| Score | Difficulty | Gameplay Mechanics |
|---|---|---|
| Below 512 | Easy | Standard tile merging |
| 512–2047 | Medium | Periodic gravity-direction shifts |
| 2048–4095 | Hard | Radioactive tile decay |
| 4096 and above | Extreme | Anti-matter tiles and harmonic board sway |

### ☢️ Radioactive Tiles
- Special unstable tiles can appear as difficulty increases.
- Unstable tiles have a countdown displayed on their surfaces.
- When the countdown expires, they transform into locked obstacles.
- Locked obstacles temporarily block movement through their positions.
- Obstacles disappear after their limited lifetime.

### ⚡ Anti-Matter Mechanics
- Negative-value tiles are introduced at higher difficulty.
- Positive and negative tiles with equal absolute values can annihilate each other.
- Annihilation generates particle effects and bonus points.
- Special sound effects accompany the interaction.

### 🌍 Gravity & Board Physics
- Periodic directional gravity shifts at medium difficulty and above.
- Board tilt responds to player movement.
- Harmonic board sway activates at extreme difficulty.
- Tiles use spring-damper motion for smooth sliding.
- Merging tiles perform animated vertical hops.
- Tile scaling uses spring-based animation.
- Particle effects respond to gravity.

### 💥 Visual Effects & Animation
- Animated tile movement and merging.
- Particle explosions during special interactions.
- Dynamic tile scaling.
- Smooth board rotation and tilt.
- Custom canvas-generated tile textures.
- High-quality shadow rendering.
- ACES Filmic tone mapping.

### 🔊 Procedural Sound Effects
- Movement sound effects.
- Tile merge audio with pitch variation.
- Special interaction sound effects.
- Game-over audio sequence.

Sound effects are generated programmatically using the Web Audio API.

### ↩️ Undo & Game Controls
- Undo previous moves.
- Stores up to 15 previous game-state snapshots.
- Restart the current game.
- Play again after game over.
- Live score, best score and maximum tile display.
- Difficulty status indicator.

## 🎮 Controls

| Input | Action |
|---|---|
| `Arrow Up` / `W` | Move upward |
| `Arrow Down` / `S` | Move downward |
| `Arrow Left` / `A` | Move left |
| `Arrow Right` / `D` | Move right |
| `Z` | Undo |
| `R` | Restart |
| Mouse Drag | Move in the selected direction |
| Touch Swipe | Move in the selected direction |
| On-screen D-Pad | Move in any direction |

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Game structure |
| CSS3 | Interface and responsive styling |
| JavaScript | Game logic and mechanics |
| Three.js | 3D rendering and scene management |
| WebGL | Hardware-accelerated graphics |
| Web Audio API | Procedural sound generation |
| Canvas API | Dynamic tile textures |
| localStorage | Persistent best-score storage |

## 🧠 Technical Highlights

- Custom 3D scene construction using Three.js.
- Physics-inspired spring-damper tile movement.
- Mass-dependent movement calculations.
- Gravity-based tile hopping and particle simulation.
- Logistic difficulty progression.
- Radioactive decay probability calculations.
- Anti-matter annihilation mechanics.
- Snapshot-based undo system.
- Dynamic board torque and harmonic oscillation.
- Responsive camera framing for desktop and mobile screens.

## 🚀 Getting Started

### Run Locally

1. Clone the repository:

   ```bash
   git clone https://github.com/ishanmall/2048.git
   ```

2. Navigate to the project:

   ```bash
   cd 2048
   ```

3. Start a local web server:

   ```bash
   npx serve public
   ```

4. Open the local server URL in your browser.

Three.js is loaded through a CDN, so an internet connection is required for that dependency.

## 📁 Project Structure

```text
2048/
│
├── public/
│   ├── index.html
│   ├── script.js
│   └── style.css
│
├── firebase.json
├── .firebaserc
├── .gitignore
└── skills-lock.json
```

## 🎯 Objective

Reach the highest possible tile by merging matching numbers while surviving increasingly complex gameplay mechanics.

What begins as a familiar 2048 puzzle gradually becomes a physics-driven challenge involving gravity shifts, radioactive decay, locked obstacles and anti-matter interactions.

---

**Developed by Ishan Mall**

GitHub: https://github.com/ishanmall

Repository: https://github.com/ishanmall/2048
