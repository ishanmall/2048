// =========================================================================
// 1. CONSTANTS & CLASSIC 2048 PALETTE
// =========================================================================
const GRID_SIZE = 4;          // Classic 4x4 2048 board
const CELL_SPACING = 1.32;    // Distance between cell centers
const TILE_SIZE = 1.14;       // Width & depth of each 3D tile
const TILE_HEIGHT = 0.28;     // Thickness of each 3D tile

// Physics Constants
const SPRING_K = 240.0;       // Hooke's Law spring stiffness (N/m)
const DAMPING_ZETA = 0.76;    // Damping ratio (snappy slide)
const GRAVITY_Y = -28.0;      // Vertical gravity for merge hops & particles

const TILE_COLORS = {
  2:      { bg: '#eee4da', fg: '#776e65' },
  4:      { bg: '#ede0c8', fg: '#776e65' },
  8:      { bg: '#f2b179', fg: '#f9f6f2' },
  16:     { bg: '#f59563', fg: '#f9f6f2' },
  32:     { bg: '#f67c5f', fg: '#f9f6f2' },
  64:     { bg: '#f65e3b', fg: '#f9f6f2' },
  128:    { bg: '#edcf72', fg: '#f9f6f2' },
  256:    { bg: '#edcc61', fg: '#f9f6f2' },
  512:    { bg: '#edc850', fg: '#f9f6f2' },
  1024:   { bg: '#edc53f', fg: '#f9f6f2' },
  2048:   { bg: '#edc22e', fg: '#f9f6f2' },
  4096:   { bg: '#ff3b30', fg: '#ffffff' },
  8192:   { bg: '#e11d48', fg: '#ffffff' },
  16384:  { bg: '#be123c', fg: '#ffffff' },
};

// =========================================================================
// 2. THREE.JS 3D TABLETOP BOARD SCENE
// =========================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 8.6, 5.4);
camera.lookAt(0, -0.2, 0.2);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// Warm Tabletop Lighting
scene.add(new THREE.AmbientLight(0xffffff, 0.72));

const dirLight = new THREE.DirectionalLight(0xffffff, 0.65);
dirLight.position.set(5, 12, 7);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 1024;
dirLight.shadow.mapSize.height = 1024;
dirLight.shadow.camera.near = 2;
dirLight.shadow.camera.far = 25;
dirLight.shadow.camera.left = -5;
dirLight.shadow.camera.right = 5;
dirLight.shadow.camera.top = 5;
dirLight.shadow.camera.bottom = -5;
scene.add(dirLight);

const fillLight = new THREE.DirectionalLight(0xffe8c2, 0.3);
fillLight.position.set(-6, 6, -5);
scene.add(fillLight);

// Master 3D Board Group (tilts with torque physics!)
const boardGroup = new THREE.Group();
scene.add(boardGroup);

function gridToWorld(row, col) {
  const offset = (GRID_SIZE - 1) / 2;
  return new THREE.Vector3(
    (col - offset) * CELL_SPACING,
    TILE_HEIGHT / 2 + 0.04,
    (row - offset) * CELL_SPACING
  );
}

function build3DBoard() {
  const boardWidth = GRID_SIZE * CELL_SPACING + 0.45;

  // Main 3D Board Base
  const baseGeo = new THREE.BoxGeometry(boardWidth, 0.42, boardWidth);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xbbada0,
    roughness: 0.65,
    metalness: 0.05
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = -0.21;
  baseMesh.receiveShadow = true;
  boardGroup.add(baseMesh);

  // Subtle Outer Rim
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xa6988b, roughness: 0.7 });
  const rimThick = 0.14;
  const rimH = 0.12;
  const half = boardWidth / 2;

  const makeRim = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, rimH, d), rimMat);
    m.position.set(x, rimH / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    boardGroup.add(m);
  };
  makeRim(boardWidth, rimThick, 0, -half + rimThick / 2);
  makeRim(boardWidth, rimThick, 0, half - rimThick / 2);
  makeRim(rimThick, boardWidth, -half + rimThick / 2, 0);
  makeRim(rimThick, boardWidth, half - rimThick / 2, 0);

  // 16 Recessed Cell Slots
  const slotGeo = new THREE.BoxGeometry(TILE_SIZE + 0.04, 0.04, TILE_SIZE + 0.04);
  const slotMat = new THREE.MeshStandardMaterial({ color: 0xcdc1b4, roughness: 0.8 });

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const slot = new THREE.Mesh(slotGeo, slotMat);
      const pos = gridToWorld(r, c);
      slot.position.set(pos.x, 0.01, pos.z);
      slot.receiveShadow = true;
      boardGroup.add(slot);
    }
  }
}

build3DBoard();

// =========================================================================
// 3. TEXTURE CACHE & 3D TILE FACTORY
// =========================================================================
const textureCache = new Map();
const sharedTileGeo = new THREE.BoxGeometry(TILE_SIZE, TILE_HEIGHT, TILE_SIZE);

function getTileStyle(value, type) {
  if (type === 'obstacle') return { bg: '#3c3a32', fg: '#ff6b6b' };
  if (value < 0) return { bg: '#2e1065', fg: '#f472b6' };
  return TILE_COLORS[value] || { bg: '#ff1e42', fg: '#ffffff' };
}

function getTileTopTexture(value, type, unstableMoves) {
  const key = `${value}_${type}_${unstableMoves}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const style = getTileStyle(value, type);
  const label = type === 'obstacle' ? 'LOCK' : String(value);

  // Tile surface
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, 256, 256);

  // Border highlight (orange for radioactive unstable tiles)
  ctx.strokeStyle = unstableMoves > 0 ? '#f59e0b' : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = unstableMoves > 0 ? 18 : 10;
  ctx.strokeRect(8, 8, 240, 240);

  // Crisp number text
  ctx.fillStyle = style.fg;
  let fontSize = 112;
  if (label.length === 3) fontSize = 90;
  else if (label.length === 4) fontSize = 72;
  else if (label.length >= 5) fontSize = 54;

  ctx.font = `800 ${fontSize}px Segoe UI, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, unstableMoves > 0 ? 110 : 128);

  if (unstableMoves > 0) {
    ctx.fillStyle = '#b45309';
    ctx.font = '800 34px monospace';
    ctx.fillText(`☢ ${unstableMoves}`, 128, 200);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

function createTileMaterials(value, type, unstableMoves) {
  const style = getTileStyle(value, type);
  const sideMat = new THREE.MeshStandardMaterial({
    color: style.bg,
    roughness: 0.45,
    metalness: value < 0 ? 0.4 : 0.05
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: getTileTopTexture(value, type, unstableMoves),
    roughness: 0.35,
    metalness: value < 0 ? 0.35 : 0.05
  });
  // BoxGeometry face order: +x, -x, +y (top), -y (bottom), +z, -z
  return [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
}

// =========================================================================
// 4. MATH & PHYSICS FORMULAS (EASY START -> HARD LATER)
// =========================================================================
// Logistic Difficulty Curve: D(S) = 1 / (1 + e^(-k*(S - S0)))
function computeDifficulty(score) {
  return 1 / (1 + Math.exp(-0.0018 * (score - 1400)));
}

// Logarithmic Tile Mass: m = 1 + 0.16 * log2(|value|)
function computeMass(value, type) {
  if (type === 'obstacle') return 8.0;
  return 1.0 + 0.16 * Math.log2(Math.max(2, Math.abs(value)));
}

// Radioactive Decay Rate lambda
function computeDecayLambda(diff) {
  return diff < 0.45 ? 0 : (diff - 0.45) * 0.38;
}

// =========================================================================
// 5. GAME STATE, UNDO STACK & PARTICLES
// =========================================================================
let grid = [];
let tiles = [];
let particles = [];
let undoStack = [];
let score = 0;
let bestScore = Number(localStorage.getItem('3d2048_board_best') || 0);
let maxTile = 2;
let gameOver = false;
let lastKineticEnergy = 0;

// Board Torque Tilt Physics
let boardTiltX = 0, boardTiltZ = 0;
let boardTiltVelX = 0, boardTiltVelZ = 0;

// Tier 2+: Tabletop Gravity Tilt Pulse
const TILT_DIRS = [
  { dr: 1,  dc: 0,  name: 'South (▼)' },
  { dr: -1, dc: 0,  name: 'North (▲)' },
  { dr: 0,  dc: -1, name: 'West (◀)' },
  { dr: 0,  dc: 1,  name: 'East (▶)' }
];
let gravityCountdown = 7;
let nextGravity = TILT_DIRS[0];

function createTile(row, col, value, type = 'normal', unstableMoves = 0) {
  const mats = createTileMaterials(value, type, unstableMoves);
  const mesh = new THREE.Mesh(sharedTileGeo, mats);
  const worldPos = gridToWorld(row, col);
  mesh.position.copy(worldPos);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.scale.set(0.05, 0.05, 0.05);
  boardGroup.add(mesh);

  const tile = {
    row, col,
    value,
    type, // 'normal' | 'obstacle'
    unstableMoves,
    obstacleTTL: type === 'obstacle' ? 3 : 0,
    mesh,
    pos: worldPos.clone(),
    targetPos: worldPos.clone(),
    vel: new THREE.Vector3(),
    baseY: worldPos.y,
    mass: computeMass(value, type),
    scale: 0.05,
    scaleVel: 0,
    targetScale: 1.0
  };
  grid[row][col] = tile;
  tiles.push(tile);
  return tile;
}

function updateTileVisual(tile) {
  tile.mesh.material = createTileMaterials(tile.value, tile.type, tile.unstableMoves);
  tile.mass = computeMass(tile.value, tile.type);
}

function removeTile(tile) {
  boardGroup.remove(tile.mesh);
  tiles = tiles.filter(t => t !== tile);
}

// Projectile Particle Burst on Merge
const particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
function spawnExplosion(worldPos, colorHex, count = 12) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.set(worldPos.x, worldPos.y + 0.15, worldPos.z);
    boardGroup.add(mesh);

    const angle = Math.random() * Math.PI * 2;
    const speed = 1.8 + Math.random() * 3.2;
    const vel = new THREE.Vector3(
      Math.cos(angle) * speed,
      3.5 + Math.random() * 3.5,
      Math.sin(angle) * speed
    );
    particles.push({ mesh, vel, life: 0.55, maxLife: 0.55 });
  }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2200);
}

// =========================================================================
// 6. CORE 4x4 2048 LOGIC + PROGRESSIVE DIFFICULTY
// =========================================================================
function getEmptyCells() {
  const empty = [];
  for (let r = 0; r < GRID_SIZE; r++)
    for (let c = 0; c < GRID_SIZE; c++)
      if (!grid[r][c]) empty.push([r, c]);
  return empty;
}

function spawnRandomTile() {
  const empty = getEmptyCells();
  if (empty.length === 0) return;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const diff = computeDifficulty(score);

  // Easy start: 90% -> 2, 10% -> 4
  let value = Math.random() < (0.90 - diff * 0.2) ? 2 : 4;
  let unstableMoves = 0;

  // Tier 3 (Score >= 2048): Radioactive Decay P = 1 - e^(-lambda)
  const lambda = computeDecayLambda(diff);
  if (score >= 2048 && Math.random() < (1 - Math.exp(-lambda))) {
    unstableMoves = Math.max(4, Math.round(7 - diff * 2));
  }

  // Tier 4 (Score >= 4096): Anti-Matter tiles (-2 or -4)
  if (score >= 4096 && Math.random() < 0.12) {
    value = -value;
    unstableMoves = 0;
  }

  createTile(r, c, value, 'normal', unstableMoves);
}

function saveUndoSnapshot() {
  const snap = {
    score,
    maxTile,
    gravityCountdown,
    cells: grid.map(row => row.map(t => t ? {
      value: t.value,
      type: t.type,
      unstableMoves: t.unstableMoves,
      obstacleTTL: t.obstacleTTL
    } : null))
  };
  undoStack.push(snap);
  if (undoStack.length > 15) undoStack.shift();
}

function undoMove() {
  if (undoStack.length === 0) return;
  const snap = undoStack.pop();
  clearBoardTiles();

  score = snap.score;
  maxTile = snap.maxTile;
  gravityCountdown = snap.gravityCountdown;
  gameOver = false;
  document.getElementById('overlay').classList.remove('show');

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const cell = snap.cells[r][c];
      if (cell) {
        const t = createTile(r, c, cell.value, cell.type, cell.unstableMoves);
        t.obstacleTTL = cell.obstacleTTL;
      }
    }
  }
  updateHUD();
}

function handleMove(dr, dc, isGravityPulse = false) {
  if (gameOver) return;

  // Apply physical torque impulse to the 3D board in the swipe direction
  boardTiltVelX += dr * 1.15;
  boardTiltVelZ -= dc * 1.15;

  if (!isGravityPulse) saveUndoSnapshot();

  let moved = false;
  let moveKineticEnergy = 0;

  for (let line = 0; line < GRID_SIZE; line++) {
    // Build coordinates from LEADING edge (destination) to TRAILING edge
    const coords = [];
    for (let i = 0; i < GRID_SIZE; i++) {
      let r, c;
      if (dr !== 0) {
        r = dr > 0 ? GRID_SIZE - 1 - i : i;
        c = line;
      } else {
        r = line;
        c = dc > 0 ? GRID_SIZE - 1 - i : i;
      }
      coords.push([r, c]);
    }

    // Split line by any locked obstacle tiles
    let segStart = 0;
    while (segStart < GRID_SIZE) {
      const [sr, sc] = coords[segStart];
      if (grid[sr][sc] && grid[sr][sc].type === 'obstacle') {
        segStart++;
        continue;
      }
      let segEnd = segStart;
      while (segEnd < GRID_SIZE) {
        const [er, ec] = coords[segEnd];
        if (grid[er][ec] && grid[er][ec].type === 'obstacle') break;
        segEnd++;
      }

      const segTiles = [];
      for (let k = segStart; k < segEnd; k++) {
        const [cr, cc] = coords[k];
        if (grid[cr][cc]) {
          segTiles.push(grid[cr][cc]);
          grid[cr][cc] = null;
        }
      }

      const result = [];
      for (let i = 0; i < segTiles.length; i++) {
        const curr = segTiles[i];
        const next = segTiles[i + 1];

        if (next && curr.value === next.value) {
          // Standard 2048 Merge
          curr.value *= 2;
          curr.unstableMoves = 0;
          score += Math.abs(curr.value);
          if (curr.value > maxTile) maxTile = curr.value;

          // Kinetic Energy: Ek = 0.5 * m * v^2
          const vImpact = 4.2 + Math.log2(Math.abs(curr.value));
          moveKineticEnergy += 0.5 * (curr.mass + next.mass) * vImpact * vImpact;

          // Physical 3D Hop upward on merge!
          curr.vel.y = 5.4;
          curr.scaleVel = 5.5;
          updateTileVisual(curr);
          removeTile(next);
          result.push({ tile: curr, merged: true, color: getTileStyle(curr.value, 'normal').bg });
          i++;
          moved = true;
        } else if (next && curr.value + next.value === 0) {
          // Anti-Matter Annihilation
          const bonus = Math.abs(curr.value) * 4;
          score += bonus;
          moveKineticEnergy += 120.0;
          const mid = curr.pos.clone().lerp(next.pos, 0.5);
          spawnExplosion(mid, '#f472b6', 20);
          removeTile(curr);
          removeTile(next);
          showToast(`⚡ ANNIHILATION! +${bonus} E=mc² Bonus`);
          i++;
          moved = true;
        } else {
          result.push({ tile: curr, merged: false });
        }
      }

      for (let k = 0; k < result.length; k++) {
        const [nr, nc] = coords[segStart + k];
        const item = result[k];
        const t = item.tile;
        if (t.row !== nr || t.col !== nc) moved = true;
        t.row = nr;
        t.col = nc;
        t.targetPos.copy(gridToWorld(nr, nc));
        grid[nr][nc] = t;
        if (item.merged) {
          spawnExplosion(t.targetPos, item.color, 10);
        }
      }

      segStart = segEnd;
    }
  }

  if (!moved) {
    if (!isGravityPulse) undoStack.pop();
    return;
  }

  if (moveKineticEnergy > 0) lastKineticEnergy = moveKineticEnergy;

  // Update Radioactive Decay & Locked Obstacles
  const toRemove = [];
  for (const t of tiles) {
    if (t.type === 'obstacle') {
      t.obstacleTTL--;
      if (t.obstacleTTL <= 0) toRemove.push(t);
    } else if (t.unstableMoves > 0) {
      t.unstableMoves--;
      if (t.unstableMoves === 0) {
        t.type = 'obstacle';
        t.value = 0;
        t.obstacleTTL = 3;
        spawnExplosion(t.pos, '#3c3a32', 10);
        showToast('☢ Tile decayed into a Locked Block!');
      }
      updateTileVisual(t);
    }
  }
  for (const t of toRemove) {
    grid[t.row][t.col] = null;
    spawnExplosion(t.pos, '#bbada0', 8);
    removeTile(t);
  }

  spawnRandomTile();

  // Tier 2+: Periodic Tabletop Tilt Gravity
  if (!isGravityPulse && score >= 512) {
    gravityCountdown--;
    if (gravityCountdown <= 0) {
      const g = nextGravity;
      const diff = computeDifficulty(score);
      gravityCountdown = Math.max(4, Math.round(8 - diff * 3));
      nextGravity = TILT_DIRS[Math.floor(Math.random() * TILT_DIRS.length)];
      showToast(`⚖️ BOARD TILT GRAVITY: ${g.name}`);
      setTimeout(() => handleMove(g.dr, g.dc, true), 260);
    }
  }

  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem('3d2048_board_best', bestScore);
  }

  updateHUD();
  checkGameOver();
}

function checkGameOver() {
  if (getEmptyCells().length > 0) return;

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const t = grid[r][c];
      if (!t || t.type === 'obstacle') continue;
      if (r + 1 < GRID_SIZE) {
        const down = grid[r + 1][c];
        if (down && down.type !== 'obstacle' && (down.value === t.value || down.value + t.value === 0)) return;
      }
      if (c + 1 < GRID_SIZE) {
        const right = grid[r][c + 1];
        if (right && right.type !== 'obstacle' && (right.value === t.value || right.value + t.value === 0)) return;
      }
    }
  }

  gameOver = true;
  document.getElementById('overlay-title').textContent = maxTile >= 2048 ? '2048 REACHED!' : 'GAME OVER';
  document.getElementById('overlay-msg').textContent = `Final Score: ${score} | Max Tile: ${maxTile}`;
  document.getElementById('overlay').classList.add('show');
}

function updateHUD() {
  const diff = computeDifficulty(score);
  const lambda = computeDecayLambda(diff);

  document.getElementById('score').textContent = score;
  document.getElementById('best').textContent = bestScore;
  document.getElementById('max-tile').textContent = maxTile;

  document.getElementById('tel-diff').textContent = diff.toFixed(3);
  document.getElementById('tel-ke').textContent = `${lastKineticEnergy.toFixed(1)} J`;
  document.getElementById('tel-decay').textContent = lambda.toFixed(3);

  const gravEl = document.getElementById('tel-grav');
  gravEl.textContent = score < 512 ? 'OFF (Easy)' : `${nextGravity.name} in ${gravityCountdown}`;

  const badge = document.getElementById('tier-badge');
  badge.className = 'tier-badge';
  if (score < 512) {
    badge.textContent = 'TIER 1: EASY — Pure 3D Spring Physics';
  } else if (score < 2048) {
    badge.classList.add('warn');
    badge.textContent = 'TIER 2: MEDIUM — Board Tilt Gravity Active';
  } else if (score < 4096) {
    badge.classList.add('warn');
    badge.textContent = 'TIER 3: HARD — Radioactive Decay Active';
  } else {
    badge.classList.add('danger');
    badge.textContent = 'TIER 4: EXTREME — Harmonic Sway & Anti-Matter';
  }
}

function clearBoardTiles() {
  for (const t of tiles) boardGroup.remove(t.mesh);
  for (const p of particles) boardGroup.remove(p.mesh);
  tiles = [];
  particles = [];
  grid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
}

function resetGame() {
  clearBoardTiles();
  undoStack = [];
  score = 0;
  maxTile = 2;
  gameOver = false;
  lastKineticEnergy = 0;
  gravityCountdown = 7;
  nextGravity = TILT_DIRS[0];
  boardTiltX = 0; boardTiltZ = 0;
  boardTiltVelX = 0; boardTiltVelZ = 0;

  document.getElementById('overlay').classList.remove('show');
  spawnRandomTile();
  spawnRandomTile();
  updateHUD();
}

// =========================================================================
// 7. KEYBOARD & TOUCH SWIPE CONTROLS
// =========================================================================
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  switch (e.key.toLowerCase()) {
    case 'arrowleft':  case 'a': handleMove(0, -1); break;
    case 'arrowright': case 'd': handleMove(0, 1);  break;
    case 'arrowup':    case 'w': handleMove(-1, 0); break;
    case 'arrowdown':  case 's': handleMove(1, 0);  break;
    case 'z':                    undoMove();        break;
    case 'r':                    resetGame();       break;
  }
});

let touchStartX = 0, touchStartY = 0;
container.addEventListener('pointerdown', (e) => {
  touchStartX = e.clientX;
  touchStartY = e.clientY;
});
container.addEventListener('pointerup', (e) => {
  const dx = e.clientX - touchStartX;
  const dy = e.clientY - touchStartY;
  if (Math.hypot(dx, dy) < 30) return;
  if (Math.abs(dx) > Math.abs(dy)) {
    handleMove(0, dx > 0 ? 1 : -1);
  } else {
    handleMove(dy > 0 ? 1 : -1, 0);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// =========================================================================
// 8. PHYSICS INTEGRATION LOOP (SEMI-IMPLICIT EULER)
// =========================================================================
let lastTime = performance.now();
let elapsed = 0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  elapsed += dt;

  // 1. Tile Spring-Damper Sliding (X, Z) + Vertical Gravity Hop (Y)
  for (const t of tiles) {
    const c = 2 * DAMPING_ZETA * Math.sqrt(SPRING_K * t.mass);

    const fx = -SPRING_K * (t.pos.x - t.targetPos.x) - c * t.vel.x;
    const fz = -SPRING_K * (t.pos.z - t.targetPos.z) - c * t.vel.z;

    t.vel.x += (fx / t.mass) * dt;
    t.vel.z += (fz / t.mass) * dt;
    t.pos.x += t.vel.x * dt;
    t.pos.z += t.vel.z * dt;

    // Vertical hop under gravity: y(t) = y0 + vy*t + 0.5*g*t^2
    if (t.pos.y > t.baseY || t.vel.y > 0) {
      t.vel.y += GRAVITY_Y * dt;
      t.pos.y += t.vel.y * dt;
      if (t.pos.y < t.baseY) {
        t.pos.y = t.baseY;
        t.vel.y = 0;
      }
    }
    t.mesh.position.copy(t.pos);

    // Elastic scale pop
    const fScale = -240 * (t.scale - t.targetScale) - 18 * t.scaleVel;
    t.scaleVel += fScale * dt;
    t.scale = Math.max(0.05, t.scale + t.scaleVel * dt);
    t.mesh.scale.setScalar(t.scale);
  }

  // 2. Explosion Particles under Gravity
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      boardGroup.remove(p.mesh);
      p.mesh.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.vel.y += GRAVITY_Y * 0.6 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.rotation.x += 6 * dt;
    p.mesh.rotation.z += 6 * dt;
    p.mesh.material.opacity = p.life / p.maxLife;
  }

  // 3. 3D Board Spring Torque Tilt + Tier 4 Harmonic Sway
  const swayX = score >= 4096 ? 0.08 * Math.sin(elapsed * 1.4) : 0;
  const swayZ = score >= 4096 ? 0.08 * Math.cos(elapsed * 1.1) : 0;

  boardTiltVelX += (-65 * (boardTiltX - swayX) - 10 * boardTiltVelX) * dt;
  boardTiltVelZ += (-65 * (boardTiltZ - swayZ) - 10 * boardTiltVelZ) * dt;
  boardTiltX += boardTiltVelX * dt;
  boardTiltZ += boardTiltVelZ * dt;

  boardGroup.rotation.x = boardTiltX;
  boardGroup.rotation.z = boardTiltZ;

  renderer.render(scene, camera);
}

// Initialize
resetGame();
requestAnimationFrame(animate);