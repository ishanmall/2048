// =========================================================================
// 1. CONSTANTS & CONFIGURATION
// =========================================================================
const GRID_SIZE = 3;          // 3x3x3 = 27 cells (clear 3D visibility)
const CELL_SPACING = 1.45;    // Distance between cell centers
const TILE_SIZE = 0.96;       // Cube edge length
const SPRING_K = 190.0;       // Hooke's Law spring stiffness (N/m)
const DAMPING_ZETA = 0.72;    // Slightly underdamped for snappy physics
const PARTICLE_G = -14.0;     // Projectile gravity (m/s^2)

const TILE_COLORS = {
  2:    { bg: '#2b3a67', fg: '#ffffff' },
  4:    { bg: '#3b5998', fg: '#ffffff' },
  8:    { bg: '#008080', fg: '#ffffff' },
  16:   { bg: '#00a878', fg: '#ffffff' },
  32:   { bg: '#d97706', fg: '#ffffff' },
  64:   { bg: '#ea580c', fg: '#ffffff' },
  128:  { bg: '#dc2626', fg: '#ffffff' },
  256:  { bg: '#c026d3', fg: '#ffffff' },
  512:  { bg: '#7c3aed', fg: '#ffffff' },
  1024: { bg: '#2563eb', fg: '#7df9ff' },
  2048: { bg: '#facc15', fg: '#111111' },
};

// =========================================================================
// 2. THREE.JS SCENE & SPHERICAL ORBIT CAMERA MATH
// =========================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// Lighting
scene.add(new THREE.AmbientLight(0xffffff, 0.65));
const dirLight1 = new THREE.DirectionalLight(0xffffff, 0.85);
dirLight1.position.set(8, 12, 10);
scene.add(dirLight1);
const dirLight2 = new THREE.DirectionalLight(0x7df9ff, 0.4);
dirLight2.position.set(-8, -6, -8);
scene.add(dirLight2);

// Master board group (allows harmonic oscillation in Tier 4)
const boardGroup = new THREE.Group();
scene.add(boardGroup);

// Build 3x3x3 wireframe grid + XYZ colored axes
function buildGridFrame() {
  const half = ((GRID_SIZE - 1) * CELL_SPACING) / 2;
  const outerSize = GRID_SIZE * CELL_SPACING;

  // Outer bounding box
  const boxGeo = new THREE.BoxGeometry(outerSize, outerSize, outerSize);
  const edges = new THREE.EdgesGeometry(boxGeo);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x3b4d7a, transparent: true, opacity: 0.55 });
  boardGroup.add(new THREE.LineSegments(edges, lineMat));

  // Subtle inner cell markers
  const dotGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x4b6299, transparent: true, opacity: 0.45 });
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.copy(gridToWorld(x, y, z));
        boardGroup.add(dot);
      }
    }
  }

  // Colored Axis Indicators along bottom-left-back corner
  const origin = new THREE.Vector3(-half - 0.85, -half - 0.85, -half - 0.85);
  const axisLen = outerSize + 0.5;
  const makeAxis = (dir, color) => {
    const pts = [origin, origin.clone().addScaledVector(dir, axisLen)];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color });
    boardGroup.add(new THREE.Line(geo, mat));
  };
  makeAxis(new THREE.Vector3(1, 0, 0), 0xff6b6b); // +X Red
  makeAxis(new THREE.Vector3(0, 1, 0), 0x50fa7b); // +Y Green
  makeAxis(new THREE.Vector3(0, 0, 1), 0x66b2ff); // +Z Blue
}

function gridToWorld(x, y, z) {
  const offset = (GRID_SIZE - 1) / 2;
  return new THREE.Vector3(
    (x - offset) * CELL_SPACING,
    (y - offset) * CELL_SPACING,
    (z - offset) * CELL_SPACING
  );
}

buildGridFrame();

// Spherical Coordinate Camera Controller
// x = r * sin(phi) * cos(theta), y = r * cos(phi), z = r * sin(phi) * sin(theta)
const camState = {
  radius: 9.2,
  theta: Math.PI / 4,
  phi: Math.PI / 3,
  dragging: false,
  lastX: 0,
  lastY: 0
};

function updateCameraPosition() {
  const { radius, theta, phi } = camState;
  camera.position.set(
    radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  camera.lookAt(0, 0, 0);
}
updateCameraPosition();

container.addEventListener('pointerdown', (e) => {
  camState.dragging = true;
  camState.lastX = e.clientX;
  camState.lastY = e.clientY;
});
window.addEventListener('pointerup', () => (camState.dragging = false));
window.addEventListener('pointermove', (e) => {
  if (!camState.dragging) return;
  const dx = e.clientX - camState.lastX;
  const dy = e.clientY - camState.lastY;
  camState.lastX = e.clientX;
  camState.lastY = e.clientY;
  camState.theta += dx * 0.008;
  camState.phi = Math.max(0.2, Math.min(Math.PI - 0.2, camState.phi - dy * 0.008));
  updateCameraPosition();
});
container.addEventListener('wheel', (e) => {
  camState.radius = Math.max(5.5, Math.min(16, camState.radius + e.deltaY * 0.005));
  updateCameraPosition();
}, { passive: true });

// =========================================================================
// 3. TEXTURE CACHE & TILE MESH FACTORY
// =========================================================================
const textureCache = new Map();
const sharedBoxGeo = new THREE.BoxGeometry(TILE_SIZE, TILE_SIZE, TILE_SIZE);
const sharedEdgeGeo = new THREE.EdgesGeometry(sharedBoxGeo);

function getTileTexture(value, type, unstableMoves) {
  const key = `${value}_${type}_${unstableMoves}`;
  if (textureCache.has(key)) return textureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  let bg = '#334155', fg = '#ffffff', label = String(value);

  if (type === 'obstacle') {
    bg = '#11131a';
    fg = '#ff5555';
    label = 'DARK';
  } else if (value < 0) {
    bg = '#1e0b36';
    fg = '#ff79c6';
    label = String(value);
  } else {
    const style = TILE_COLORS[value] || { bg: '#facc15', fg: '#000000' };
    bg = style.bg;
    fg = style.fg;
  }

  // Rounded tile face
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  // Border
  ctx.strokeStyle = unstableMoves > 0 ? '#ffb86c' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = unstableMoves > 0 ? 18 : 10;
  ctx.strokeRect(8, 8, 240, 240);

  // Value text
  ctx.fillStyle = fg;
  const fontSize = label.length >= 4 ? 76 : label.length === 3 ? 96 : 116;
  ctx.font = `800 ${fontSize}px Segoe UI, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, unstableMoves > 0 ? 112 : 128);

  // Decay countdown sub-label
  if (unstableMoves > 0) {
    ctx.fillStyle = '#ffb86c';
    ctx.font = '700 34px monospace';
    ctx.fillText(`☢ ${unstableMoves}`, 128, 200);
  } else if (type === 'obstacle') {
    ctx.fillStyle = '#ff6b6b';
    ctx.font = '700 30px monospace';
    ctx.fillText('LOCKED', 128, 198);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

// =========================================================================
// 4. MATH & PHYSICS FORMULAS
// =========================================================================
// Logistic Difficulty Curve: D(S) = 1 / (1 + e^(-k*(S - S0)))
function computeDifficulty(score) {
  return 1 / (1 + Math.exp(-0.0038 * (score - 550)));
}

// Logarithmic Mass Formula: m = 1 + 0.18 * log2(|value|)
function computeMass(value, type) {
  if (type === 'obstacle') return 10.0;
  return 1.0 + 0.18 * Math.log2(Math.max(2, Math.abs(value)));
}

// Radioactive Decay Probability: P = 1 - e^(-lambda * t)
function computeDecayLambda(difficulty) {
  return difficulty < 0.45 ? 0 : (difficulty - 0.45) * 0.42;
}

// =========================================================================
// 5. GAME STATE & PARTICLE SYSTEM
// =========================================================================
let grid = [];
let tiles = [];
let particles = [];
let score = 0;
let bestScore = Number(localStorage.getItem('3d2048_best') || 0);
let moves = 0;
let maxTile = 2;
let gameOver = false;
let lastKineticEnergy = 0;

// Gravity Pulse State (Tier 2+)
const GRAV_DIRS = [
  { vec: [0, -1, 0], name: '-Y (Down)' },
  { vec: [0, 1, 0],  name: '+Y (Up)' },
  { vec: [-1, 0, 0], name: '-X (Left)' },
  { vec: [1, 0, 0],  name: '+X (Right)' },
  { vec: [0, 0, -1], name: '-Z (Back)' },
  { vec: [0, 0, 1],  name: '+Z (Front)' }
];
let gravityCountdown = 6;
let nextGravity = GRAV_DIRS[0];

function createTile(x, y, z, value, type = 'normal', unstableMoves = 0) {
  const tex = getTileTexture(value, type, unstableMoves);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.35,
    metalness: value < 0 ? 0.6 : 0.15,
    transparent: true,
    opacity: type === 'obstacle' ? 0.92 : 0.96
  });
  const mesh = new THREE.Mesh(sharedBoxGeo, mat);
  const worldPos = gridToWorld(x, y, z);
  mesh.position.copy(worldPos);
  mesh.scale.set(0.05, 0.05, 0.05); // Spawn pop-in

  // Glowing wireframe for unstable or anti-matter tiles
  let wire = null;
  if (unstableMoves > 0 || value < 0) {
    const wireMat = new THREE.LineBasicMaterial({
      color: value < 0 ? 0xff79c6 : 0xffb86c
    });
    wire = new THREE.LineSegments(sharedEdgeGeo, wireMat);
    wire.scale.set(1.06, 1.06, 1.06);
    mesh.add(wire);
  }

  boardGroup.add(mesh);

  const tile = {
    x, y, z,
    value,
    type, // 'normal' | 'obstacle'
    unstableMoves,
    obstacleTTL: type === 'obstacle' ? 4 : 0,
    mesh,
    wire,
    pos: worldPos.clone(),
    targetPos: worldPos.clone(),
    vel: new THREE.Vector3(),
    mass: computeMass(value, type),
    scale: 0.05,
    scaleVel: 0,
    targetScale: 1.0
  };
  grid[x][y][z] = tile;
  tiles.push(tile);
  return tile;
}

function updateTileVisual(tile) {
  tile.mesh.material.map = getTileTexture(tile.value, tile.type, tile.unstableMoves);
  tile.mesh.material.needsUpdate = true;
  tile.mass = computeMass(tile.value, tile.type);

  if (tile.wire) {
    tile.mesh.remove(tile.wire);
    tile.wire.material.dispose();
    tile.wire = null;
  }
  if (tile.unstableMoves > 0 || tile.value < 0) {
    const wireMat = new THREE.LineBasicMaterial({
      color: tile.value < 0 ? 0xff79c6 : 0xffb86c
    });
    tile.wire = new THREE.LineSegments(sharedEdgeGeo, wireMat);
    tile.wire.scale.set(1.06, 1.06, 1.06);
    tile.mesh.add(tile.wire);
  }
}

function removeTile(tile) {
  boardGroup.remove(tile.mesh);
  tile.mesh.material.dispose();
  tiles = tiles.filter(t => t !== tile);
}

// Projectile Particle Burst: p(t) = p0 + v0*t + 0.5*g*t^2
const particleGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
function spawnExplosion(worldPos, colorHex, count = 14) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.copy(worldPos);
    boardGroup.add(mesh);

    // Random spherical impulse velocity
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const speed = 2.5 + Math.random() * 4.5;
    const vel = new THREE.Vector3(
      speed * Math.sin(phi) * Math.cos(theta),
      speed * Math.cos(phi) + 2.0,
      speed * Math.sin(phi) * Math.sin(theta)
    );
    particles.push({ mesh, vel, life: 0.65, maxLife: 0.65 });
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
// 6. CORE 3D 2048 SLIDE & MERGE ENGINE
// =========================================================================
function getEmptyCells() {
  const empty = [];
  for (let x = 0; x < GRID_SIZE; x++)
    for (let y = 0; y < GRID_SIZE; y++)
      for (let z = 0; z < GRID_SIZE; z++)
        if (!grid[x][y][z]) empty.push([x, y, z]);
  return empty;
}

function spawnRandomTile() {
  const empty = getEmptyCells();
  if (empty.length === 0) return;
  const [x, y, z] = empty[Math.floor(Math.random() * empty.length)];
  const diff = computeDifficulty(score);

  // Easy start: 92% -> 2, 8% -> 4
  let value = Math.random() < (0.92 - diff * 0.25) ? 2 : 4;
  let unstableMoves = 0;

  // Tier 3 (Score >= 512): Radioactive decay probability P = 1 - e^(-lambda)
  const lambda = computeDecayLambda(diff);
  if (score >= 512 && Math.random() < (1 - Math.exp(-lambda))) {
    unstableMoves = Math.max(4, Math.round(8 - diff * 3));
  }

  // Tier 4 (Score >= 1024): Anti-Matter tiles (-2 or -4)
  if (score >= 1024 && Math.random() < 0.14) {
    value = -value;
    unstableMoves = 0;
  }

  createTile(x, y, z, value, 'normal', unstableMoves);
}

function handleMove(dx, dy, dz, isGravityPulse = false) {
  if (gameOver) return;

  let moved = false;
  let moveKineticEnergy = 0;

  // Traverse all 9 lines parallel to the movement axis
  for (let a = 0; a < GRID_SIZE; a++) {
    for (let b = 0; b < GRID_SIZE; b++) {
      // Build coordinates along the line from LEADING edge (destination) to TRAILING edge
      const lineCoords = [];
      for (let i = 0; i < GRID_SIZE; i++) {
        let x, y, z;
        if (dx !== 0) {
          x = dx > 0 ? GRID_SIZE - 1 - i : i;
          y = a; z = b;
        } else if (dy !== 0) {
          x = a;
          y = dy > 0 ? GRID_SIZE - 1 - i : i;
          z = b;
        } else {
          x = a; y = b;
          z = dz > 0 ? GRID_SIZE - 1 - i : i;
        }
        lineCoords.push([x, y, z]);
      }

      // Split line into segments separated by immovable Dark Matter obstacles
      let segStart = 0;
      while (segStart < GRID_SIZE) {
        const [sx, sy, sz] = lineCoords[segStart];
        if (grid[sx][sy][sz] && grid[sx][sy][sz].type === 'obstacle') {
          segStart++;
          continue;
        }
        let segEnd = segStart;
        while (segEnd < GRID_SIZE) {
          const [ex, ey, ez] = lineCoords[segEnd];
          if (grid[ex][ey][ez] && grid[ex][ey][ez].type === 'obstacle') break;
          segEnd++;
        }

        // Collect movable tiles in this segment
        const segTiles = [];
        for (let k = segStart; k < segEnd; k++) {
          const [cx, cy, cz] = lineCoords[k];
          if (grid[cx][cy][cz]) {
            segTiles.push(grid[cx][cy][cz]);
            grid[cx][cy][cz] = null;
          }
        }

        // Merge logic within segment
        const result = [];
        for (let i = 0; i < segTiles.length; i++) {
          const curr = segTiles[i];
          const next = segTiles[i + 1];

          if (next && curr.value === next.value) {
            // Standard 2048 Merge
            curr.value *= 2;
            curr.unstableMoves = 0; // Merging stabilizes radioactive tiles
            score += Math.abs(curr.value);
            if (curr.value > maxTile) maxTile = curr.value;

            // Kinetic energy of collision: Ek = 0.5 * m * v^2
            const vImpact = 4.5 + Math.log2(Math.abs(curr.value));
            moveKineticEnergy += 0.5 * (curr.mass + next.mass) * vImpact * vImpact;

            curr.scaleVel = 6.5; // Elastic bounce pop
            updateTileVisual(curr);
            removeTile(next);
            result.push({ tile: curr, merged: true, color: (TILE_COLORS[curr.value]?.bg) || '#7df9ff' });
            i++;
            moved = true;
          } else if (next && curr.value + next.value === 0) {
            // Anti-Matter Annihilation: E = m * c^2 bonus!
            const bonus = Math.abs(curr.value) * 4;
            score += bonus;
            moveKineticEnergy += 99.9;
            const midPos = curr.pos.clone().lerp(next.pos, 0.5);
            spawnExplosion(midPos, 0xff79c6, 22);
            removeTile(curr);
            removeTile(next);
            showToast(`⚡ ANNIHILATION! +${bonus} E=mc² Bonus`);
            i++;
            moved = true;
          } else {
            result.push({ tile: curr, merged: false });
          }
        }

        // Place resulting tiles back into grid
        for (let k = 0; k < result.length; k++) {
          const [nx, ny, nz] = lineCoords[segStart + k];
          const item = result[k];
          const t = item.tile;
          if (t.x !== nx || t.y !== ny || t.z !== nz) moved = true;
          t.x = nx; t.y = ny; t.z = nz;
          t.targetPos.copy(gridToWorld(nx, ny, nz));
          grid[nx][ny][nz] = t;
          if (item.merged) {
            spawnExplosion(t.targetPos, item.color, 12);
          }
        }

        segStart = segEnd;
      }
    }
  }

  if (!moved) return;

  if (!isGravityPulse) moves++;
  if (moveKineticEnergy > 0) lastKineticEnergy = moveKineticEnergy;

  // Update Radioactive Decay & Dark Matter TTL
  const toRemove = [];
  for (const t of tiles) {
    if (t.type === 'obstacle') {
      t.obstacleTTL--;
      if (t.obstacleTTL <= 0) toRemove.push(t);
    } else if (t.unstableMoves > 0) {
      t.unstableMoves--;
      if (t.unstableMoves === 0) {
        // Decayed into Dark Matter obstacle
        t.type = 'obstacle';
        t.value = 0;
        t.obstacleTTL = 4;
        spawnExplosion(t.pos, 0xff5555, 10);
        showToast('☢ Tile decayed into Dark Matter Block!');
      }
      updateTileVisual(t);
    }
  }
  for (const t of toRemove) {
    grid[t.x][t.y][t.z] = null;
    spawnExplosion(t.pos, 0x7df9ff, 8);
    removeTile(t);
  }

  spawnRandomTile();

  // Tier 2+: Periodic Gravity Pulse
  if (!isGravityPulse && score >= 128) {
    gravityCountdown--;
    if (gravityCountdown <= 0) {
      const g = nextGravity;
      const diff = computeDifficulty(score);
      gravityCountdown = Math.max(3, Math.round(7 - diff * 3));
      nextGravity = GRAV_DIRS[Math.floor(Math.random() * GRAV_DIRS.length)];
      showToast(`🌌 GRAVITY PULSE: ${g.name}`);
      setTimeout(() => handleMove(g.vec[0], g.vec[1], g.vec[2], true), 260);
    }
  }

  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem('3d2048_best', bestScore);
  }

  updateHUD();
  checkGameOver();
}

function checkGameOver() {
  if (getEmptyCells().length > 0) return;

  // Check all 3D orthogonal neighbors for any possible merge or annihilation
  const dirs = [[1,0,0],[0,1,0],[0,0,1]];
  for (let x = 0; x < GRID_SIZE; x++) {
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        const t = grid[x][y][z];
        if (!t || t.type === 'obstacle') continue;
        for (const [dx, dy, dz] of dirs) {
          const nx = x + dx, ny = y + dy, nz = z + dz;
          if (nx < GRID_SIZE && ny < GRID_SIZE && nz < GRID_SIZE) {
            const n = grid[nx][ny][nz];
            if (n && n.type !== 'obstacle' && (n.value === t.value || n.value + t.value === 0)) {
              return; // Valid move exists
            }
          }
        }
      }
    }
  }

  gameOver = true;
  document.getElementById('overlay-title').textContent = maxTile >= 2048 ? '2048 ACHIEVED!' : 'SYSTEM COLLAPSE';
  document.getElementById('overlay-msg').textContent = `Final Score: ${score} | Max Tile: ${maxTile} | Moves: ${moves}`;
  document.getElementById('overlay').classList.add('show');
}

function updateHUD() {
  const diff = computeDifficulty(score);
  const lambda = computeDecayLambda(diff);

  document.getElementById('score').textContent = score;
  document.getElementById('best').textContent = bestScore;
  document.getElementById('max-tile').textContent = maxTile;
  document.getElementById('moves').textContent = moves;

  document.getElementById('tel-diff').textContent = diff.toFixed(3);
  document.getElementById('tel-ke').textContent = `${lastKineticEnergy.toFixed(1)} J`;
  document.getElementById('tel-decay').textContent = lambda.toFixed(3);

  const gravEl = document.getElementById('tel-grav');
  if (score < 128) {
    gravEl.textContent = 'OFF (Easy)';
  } else {
    gravEl.textContent = `${nextGravity.name} in ${gravityCountdown}`;
  }

  const badge = document.getElementById('tier-badge');
  badge.className = 'tier-badge';
  if (score < 128) {
    badge.textContent = 'TIER 1: EASY — Pure 3D Spring Physics';
  } else if (score < 512) {
    badge.classList.add('warn');
    badge.textContent = 'TIER 2: MEDIUM — 3D Gravity Pulses Active';
  } else if (score < 1024) {
    badge.classList.add('warn');
    badge.textContent = 'TIER 3: HARD — Radioactive Decay Active';
  } else {
    badge.classList.add('danger');
    badge.textContent = 'TIER 4: EXTREME — Harmonic Torque & Anti-Matter';
  }
}

function resetGame() {
  for (const t of tiles) {
    boardGroup.remove(t.mesh);
    t.mesh.material.dispose();
  }
  for (const p of particles) {
    boardGroup.remove(p.mesh);
    p.mesh.material.dispose();
  }
  tiles = [];
  particles = [];
  grid = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null))
  );

  score = 0;
  moves = 0;
  maxTile = 2;
  gameOver = false;
  lastKineticEnergy = 0;
  gravityCountdown = 6;
  nextGravity = GRAV_DIRS[0];
  boardGroup.rotation.set(0, 0, 0);

  document.getElementById('overlay').classList.remove('show');
  spawnRandomTile();
  spawnRandomTile();
  updateHUD();
}

// =========================================================================
// 7. KEYBOARD INPUT
// =========================================================================
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  switch (e.key.toLowerCase()) {
    case 'a': case 'arrowleft':  handleMove(-1, 0, 0); break;
    case 'd': case 'arrowright': handleMove(1, 0, 0);  break;
    case 'w':                    handleMove(0, 0, -1); break;
    case 's':                    handleMove(0, 0, 1);  break;
    case 'e': case 'arrowup':    handleMove(0, 1, 0);  break;
    case 'q': case 'arrowdown':  handleMove(0, -1, 0); break;
    case 'r':                    resetGame();          break;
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

  // 1. Update Tiles via Hooke's Law + Viscous Damping:
  //    F = -k * (x - x_target) - c * v, where c = 2 * zeta * sqrt(k * m)
  for (const t of tiles) {
    const c = 2 * DAMPING_ZETA * Math.sqrt(SPRING_K * t.mass);

    const fx = -SPRING_K * (t.pos.x - t.targetPos.x) - c * t.vel.x;
    const fy = -SPRING_K * (t.pos.y - t.targetPos.y) - c * t.vel.y;
    const fz = -SPRING_K * (t.pos.z - t.targetPos.z) - c * t.vel.z;

    t.vel.x += (fx / t.mass) * dt;
    t.vel.y += (fy / t.mass) * dt;
    t.vel.z += (fz / t.mass) * dt;

    t.pos.x += t.vel.x * dt;
    t.pos.y += t.vel.y * dt;
    t.pos.z += t.vel.z * dt;
    t.mesh.position.copy(t.pos);

    // Scale spring animation (pop on spawn/merge)
    const fScale = -220 * (t.scale - t.targetScale) - 18 * t.scaleVel;
    t.scaleVel += fScale * dt;
    t.scale = Math.max(0.05, t.scale + t.scaleVel * dt);
    t.mesh.scale.setScalar(t.scale);
  }

  // 2. Update Explosion Particles via Projectile Kinematics
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      boardGroup.remove(p.mesh);
      p.mesh.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    p.vel.y += PARTICLE_G * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    p.mesh.rotation.x += 5 * dt;
    p.mesh.rotation.y += 5 * dt;
    p.mesh.material.opacity = p.life / p.maxLife;
  }

  // 3. Tier 4 Harmonic Oscillation: theta(t) = A * sin(omega * t)
  if (score >= 1024) {
    const amp = Math.min(0.32, 0.1 + (score - 1024) * 0.00015);
    boardGroup.rotation.y = amp * Math.sin(elapsed * 1.1);
    boardGroup.rotation.x = (amp * 0.6) * Math.cos(elapsed * 0.85);
  } else {
    boardGroup.rotation.y *= 0.92;
    boardGroup.rotation.x *= 0.92;
  }

  renderer.render(scene, camera);
}

// Start Game
resetGame();
requestAnimationFrame(animate);