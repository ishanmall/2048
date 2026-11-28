/* ============================================================================
   1. PROCEDURAL WEB AUDIO ENGINE
   ============================================================================ */
class SoundFX {
  constructor() { this.ctx = null; }
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  play(type, pitchScale = 1) {
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    if (type === 'move') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175, t);
      osc.frequency.exponentialRampToValueAtTime(75, t + 0.06);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.start(t); osc.stop(t + 0.07);
    } else if (type === 'merge') {
      osc.type = 'sine';
      const base = Math.min(880, 260 * pitchScale);
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.11);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.start(t); osc.stop(t + 0.14);
    } else if (type === 'special') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(160, t + 0.2);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.start(t); osc.stop(t + 0.22);
    } else if (type === 'gameover') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.setValueAtTime(310, t + 0.14);
      osc.frequency.setValueAtTime(210, t + 0.28);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.start(t); osc.stop(t + 0.5);
    }
  }
}

/* ============================================================================
   2. HIGH-CONTRAST VIBRANT TILE PALETTE & PHYSICS CONSTANTS
   ============================================================================ */
const GRID_SIZE = 4;
const CELL_SPACING = 1.32;
const TILE_SIZE = 1.12;
const TILE_HEIGHT = 0.28;

// Physics Constants
const SPRING_K = 240.0;       // Hooke's Law stiffness
const DAMPING_ZETA = 0.76;    // Damping ratio
const GRAVITY_Y = -28.0;      // Vertical gravity for merge hops & debris

const TILE_COLORS = {
  2:      { bg: '#e2e8f0', fg: '#0f172a', stroke: '#94a3b8' },
  4:      { bg: '#fef08a', fg: '#713f12', stroke: '#eab308' },
  8:      { bg: '#fb923c', fg: '#ffffff', stroke: '#c2410c' },
  16:     { bg: '#f97316', fg: '#ffffff', stroke: '#9a3412' },
  32:     { bg: '#ef4444', fg: '#ffffff', stroke: '#991b1b' },
  64:     { bg: '#dc2626', fg: '#fef08a', stroke: '#7f1d1d' },
  128:    { bg: '#10b981', fg: '#ffffff', stroke: '#047857' },
  256:    { bg: '#06b6d4', fg: '#ffffff', stroke: '#0e7490' },
  512:    { bg: '#3b82f6', fg: '#ffffff', stroke: '#1d4ed8' },
  1024:   { bg: '#8b5cf6', fg: '#ffffff', stroke: '#5b21b6' },
  2048:   { bg: '#eab308', fg: '#0f172a', stroke: '#fef08a' },
  4096:   { bg: '#ec4899', fg: '#ffffff', stroke: '#9d174d' },
  8192:   { bg: '#d946ef', fg: '#ffffff', stroke: '#86198f' },
  16384:  { bg: '#14b8a6', fg: '#042f2e', stroke: '#99f6e4' },
};

const sfx = new SoundFX();

/* ============================================================================
   3. THREE.JS STUDIO SCENE & FIXED RESPONSIVE CAMERA
   ============================================================================ */
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0b0e14, 0.018);

const camera = new THREE.PerspectiveCamera(42, container.clientWidth / container.clientHeight, 0.1, 100);

function updateFixedCamera() {
  const w = container.clientWidth;
  const h = container.clientHeight;
  const aspect = w / h;
  camera.aspect = aspect;
  camera.updateProjectionMatrix();

  // Keep full 3D board framed cleanly on both desktop and portrait mobile
  const zoomFactor = aspect < 0.85 ? Math.min(1.85, 0.92 / aspect) : 1.0;
  camera.position.set(0, 8.6 * zoomFactor, 5.4 * zoomFactor);
  camera.lookAt(0, -0.15, 0.25);
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

updateFixedCamera();

// Studio Lighting
scene.add(new THREE.AmbientLight(0xdce6f7, 0.65));

const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.1);
keyLight.position.set(6, 14, 8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 30;
keyLight.shadow.camera.left = -5.5;
keyLight.shadow.camera.right = 5.5;
keyLight.shadow.camera.top = 5.5;
keyLight.shadow.camera.bottom = -5.5;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x7aa2f7, 0.45);
rimLight.position.set(-7, 8, -8);
scene.add(rimLight);

// Pedestal Table
const tableMesh = new THREE.Mesh(
  new THREE.CircleGeometry(20, 64),
  new THREE.MeshStandardMaterial({ color: 0x0d1119, roughness: 0.78, metalness: 0.18 })
);
tableMesh.rotation.x = -Math.PI / 2;
tableMesh.position.y = -0.45;
tableMesh.receiveShadow = true;
scene.add(tableMesh);

// Master 3D Board Group (tilts with physics torque)
const boardGroup = new THREE.Group();
scene.add(boardGroup);

function gridToWorld(row, col) {
  const offset = (GRID_SIZE - 1) / 2;
  return new THREE.Vector3(
    (col - offset) * CELL_SPACING,
    TILE_HEIGHT / 2 + 0.03,
    (row - offset) * CELL_SPACING
  );
}

function build3DBoard() {
  const innerSize = GRID_SIZE * CELL_SPACING + 0.24;
  const outerSize = innerSize + 0.56;

  // Dark Luxury Outer Frame
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x161c28, roughness: 0.42, metalness: 0.25 });
  const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(outerSize, 0.42, outerSize), frameMat);
  frameMesh.position.y = -0.23;
  frameMesh.receiveShadow = true;
  boardGroup.add(frameMesh);

  // Gold Inlay Trim
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.3, metalness: 0.85 });
  const trimMesh = new THREE.Mesh(new THREE.BoxGeometry(innerSize + 0.14, 0.42, innerSize + 0.14), goldMat);
  trimMesh.position.y = -0.22;
  trimMesh.receiveShadow = true;
  boardGroup.add(trimMesh);

  // Inner Slate Board Surface
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x1e2638, roughness: 0.55, metalness: 0.12 });
  const boardMesh = new THREE.Mesh(new THREE.BoxGeometry(innerSize, 0.42, innerSize), boardMat);
  boardMesh.position.y = -0.21;
  boardMesh.receiveShadow = true;
  boardGroup.add(boardMesh);

  // 16 Recessed Cell Slots
  const slotGeo = new THREE.BoxGeometry(TILE_SIZE + 0.04, 0.03, TILE_SIZE + 0.04);
  const slotMat = new THREE.MeshStandardMaterial({ color: 0x121722, roughness: 0.75 });

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const slot = new THREE.Mesh(slotGeo, slotMat);
      const pos = gridToWorld(r, c);
      slot.position.set(pos.x, 0.005, pos.z);
      slot.receiveShadow = true;
      boardGroup.add(slot);
    }
  }
}

build3DBoard();

/* ============================================================================
   4. CRISP HIGH-CONTRAST TILE TEXTURES
   ============================================================================ */
const textureCache = new Map();
const sharedTileGeo = new THREE.BoxGeometry(TILE_SIZE, TILE_HEIGHT, TILE_SIZE);

function getTileStyle(value, type) {
  if (type === 'obstacle') return { bg: '#1e293b', fg: '#f87171', stroke: '#ef4444' };
  if (value < 0) return { bg: '#3b0764', fg: '#f472b6', stroke: '#e879f9' };
  return TILE_COLORS[value] || { bg: '#f43f5e', fg: '#ffffff', stroke: '#fda4af' };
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

  // Vibrant Tile Background
  ctx.fillStyle = style.bg;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp Inner Frame Border
  ctx.strokeStyle = unstableMoves > 0 ? '#f59e0b' : style.stroke;
  ctx.lineWidth = unstableMoves > 0 ? 18 : 12;
  ctx.strokeRect(8, 8, 240, 240);

  // High-Contrast Number with Subtle Drop Shadow
  let fontSize = 116;
  if (label.length === 3) fontSize = 94;
  else if (label.length === 4) fontSize = 74;
  else if (label.length >= 5) fontSize = 56;

  ctx.font = `900 ${fontSize}px Inter, Segoe UI, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = style.fg;
  ctx.fillText(label, 128, unstableMoves > 0 ? 108 : 130);

  ctx.shadowColor = 'transparent';
  if (unstableMoves > 0) {
    ctx.fillStyle = '#fef08a';
    ctx.font = '800 34px monospace';
    ctx.fillText(`☢ ${unstableMoves}`, 128, 202);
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
    roughness: 0.38,
    metalness: value < 0 ? 0.45 : 0.1
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: getTileTopTexture(value, type, unstableMoves),
    roughness: 0.3,
    metalness: value < 0 ? 0.35 : 0.08
  });
  return [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
}

/* ============================================================================
   5. MATH & PHYSICS FORMULAS (EASY START -> HARD LATER)
   ============================================================================ */
// Logistic Difficulty Curve: D(S) = 1 / (1 + e^(-k*(S - S0)))
function computeDifficulty(s) {
  return 1 / (1 + Math.exp(-0.0018 * (s - 1400)));
}

// Logarithmic Mass: m = 1 + 0.16 * log2(|value|)
function computeMass(value, type) {
  if (type === 'obstacle') return 8.0;
  return 1.0 + 0.16 * Math.log2(Math.max(2, Math.abs(value)));
}

// Radioactive Decay Rate lambda
function computeDecayLambda(diff) {
  return diff < 0.45 ? 0 : (diff - 0.45) * 0.38;
}

/* ============================================================================
   6. GAME STATE, UNDO STACK & PARTICLES
   ============================================================================ */
let grid = [];
let tiles = [];
let particles = [];
let undoStack = [];
let score = 0;
let bestScore = Number(localStorage.getItem('3d2048_studio_best') || 0);
let maxTile = 2;
let gameOver = false;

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
    type,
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

const particleGeo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
function spawnExplosion(worldPos, colorHex, count = 12) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.set(worldPos.x, worldPos.y + 0.16, worldPos.z);
    boardGroup.add(mesh);

    const angle = Math.random() * Math.PI * 2;
    const speed = 1.8 + Math.random() * 3.4;
    const vel = new THREE.Vector3(
      Math.cos(angle) * speed,
      3.8 + Math.random() * 3.2,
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

/* ============================================================================
   7. CORE 4x4 2048 ENGINE + PROGRESSIVE DIFFICULTY
   ============================================================================ */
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
  document.getElementById('gameover-modal').classList.add('hidden');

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

  // Physical torque impulse on board
  boardTiltVelX += dr * 1.15;
  boardTiltVelZ -= dc * 1.15;

  if (!isGravityPulse) saveUndoSnapshot();

  let moved = false;
  let mergedAny = false;
  let highestMerge = 2;

  for (let line = 0; line < GRID_SIZE; line++) {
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
          curr.value *= 2;
          curr.unstableMoves = 0;
          score += Math.abs(curr.value);
          if (curr.value > maxTile) maxTile = curr.value;
          if (curr.value > highestMerge) highestMerge = curr.value;

          curr.vel.y = 5.4;
          curr.scaleVel = 5.5;
          updateTileVisual(curr);
          removeTile(next);
          result.push({ tile: curr, merged: true, color: getTileStyle(curr.value, 'normal').bg });
          i++;
          moved = true;
          mergedAny = true;
        } else if (next && curr.value + next.value === 0) {
          const bonus = Math.abs(curr.value) * 4;
          score += bonus;
          const mid = curr.pos.clone().lerp(next.pos, 0.5);
          spawnExplosion(mid, '#f472b6', 20);
          removeTile(curr);
          removeTile(next);
          sfx.play('special');
          showToast(`⚡ Anti-Matter Annihilation! +${bonus}`);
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

  if (mergedAny) sfx.play('merge', 0.8 + Math.log2(highestMerge) * 0.14);
  else sfx.play('move');

  // Radioactive Decay & Locked Obstacles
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
        spawnExplosion(t.pos, '#ef4444', 10);
        sfx.play('special');
        showToast('☢ Tile decayed into a Locked Block!');
      }
      updateTileVisual(t);
    }
  }
  for (const t of toRemove) {
    grid[t.row][t.col] = null;
    spawnExplosion(t.pos, '#d4af37', 8);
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
      showToast(`⚖️ Gravity Tilt: ${g.name}`);
      setTimeout(() => handleMove(g.dr, g.dc, true), 260);
    }
  }

  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem('3d2048_studio_best', bestScore);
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
  sfx.play('gameover');
  document.getElementById('gameover-title').textContent = maxTile >= 2048 ? '2048 Reached!' : 'Game Over';
  document.getElementById('gameover-sub').textContent = `Final Score: ${score} | Max Tile: ${maxTile}`;
  document.getElementById('gameover-modal').classList.remove('hidden');
}

function updateHUD() {
  document.getElementById('score').textContent = score;
  document.getElementById('best').textContent = bestScore;
  document.getElementById('max-tile').textContent = maxTile;

  const dot = document.getElementById('tier-dot');
  const txt = document.getElementById('tier-text');

  if (score < 512) {
    dot.className = 'status-dot easy';
    txt.textContent = 'Easy Mode — Swipe / Mouse Drag / WASD';
  } else if (score < 2048) {
    dot.className = 'status-dot medium';
    txt.textContent = `Medium — Gravity Tilt (${nextGravity.name} in ${gravityCountdown})`;
  } else if (score < 4096) {
    dot.className = 'status-dot hard';
    txt.textContent = 'Hard — Radioactive Decay Active';
  } else {
    dot.className = 'status-dot extreme';
    txt.textContent = 'Extreme — Harmonic Sway & Anti-Matter';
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
  gravityCountdown = 7;
  nextGravity = TILT_DIRS[0];
  boardTiltX = 0; boardTiltZ = 0;
  boardTiltVelX = 0; boardTiltVelZ = 0;

  document.getElementById('gameover-modal').classList.add('hidden');
  spawnRandomTile();
  spawnRandomTile();
  updateHUD();
}

/* ============================================================================
   8. MOUSE DRAG, TOUCH SWIPE & KEYBOARD CONTROLS
   ============================================================================ */
document.getElementById('btn-restart').addEventListener('click', resetGame);
document.getElementById('btn-rematch').addEventListener('click', resetGame);
document.getElementById('btn-undo').addEventListener('click', undoMove);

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

// Unified Mouse Drag & Mobile Touch Swipe
let dragActive = false;
let dragStartX = 0;
let dragStartY = 0;

container.addEventListener('pointerdown', (e) => {
  dragActive = true;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
});

window.addEventListener('pointerup', (e) => {
  if (!dragActive) return;
  dragActive = false;
  const dx = e.clientX - dragStartX;
  const dy = e.clientY - dragStartY;
  if (Math.hypot(dx, dy) < 28) return;

  if (Math.abs(dx) > Math.abs(dy)) {
    handleMove(0, dx > 0 ? 1 : -1);
  } else {
    handleMove(dy > 0 ? 1 : -1, 0);
  }
});

window.addEventListener('pointercancel', () => {
  dragActive = false;
});

window.addEventListener('resize', () => {
  renderer.setSize(container.clientWidth, container.clientHeight);
  updateFixedCamera();
});

/* ============================================================================
   9. 60 FPS PHYSICS & RENDER LOOP
   ============================================================================ */
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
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

    if (t.pos.y > t.baseY || t.vel.y > 0) {
      t.vel.y += GRAVITY_Y * dt;
      t.pos.y += t.vel.y * dt;
      if (t.pos.y < t.baseY) {
        t.pos.y = t.baseY;
        t.vel.y = 0;
      }
    }
    t.mesh.position.copy(t.pos);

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

resetGame();
animate();