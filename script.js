const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const levelEl = document.getElementById('level-display');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayMessage = document.getElementById('overlay-message');
const restartBtn = document.getElementById('restart-btn');

// --- CONSTANTS & CONFIG ---
const TILE_SIZE = 40; // Beaucoup plus gros
const COLS = 19; // Moins de colonnes pour un niveau plus court
const ROWS = 13; // Moins de lignes
const PACMAN_SPEED = 4; // Plus rapide
const GHOST_SPEED = 3;

// Colors
const COLOR_WALL = '#1a1a24';
const COLOR_WALL_BORDER = '#4ade80';
const COLOR_PELLET = '#facc15';
const COLOR_BG = '#000000';

// Emojis
const SPRITE_PLAYER = '🚜';
const SPRITE_ENEMY = ['🦠', '☠️', '🧪', '🦟'];
const SPRITE_PELLET = '🌽'; // Maïs, plus visible que la paille

// Game State
let score = 0;
let lives = 3;
let level = 1;
let gameRunning = false;
let animationId;
let map = [];

// --- MAP GENERATION ---

function generateMap() {
    // 1. Initialize full walls
    let newMap = [];
    for (let y = 0; y < ROWS; y++) {
        let row = [];
        for (let x = 0; x < COLS; x++) {
            row.push(1);
        }
        newMap.push(row);
    }

    // 2. Recursive Backtracker for Maze Generation
    // Start at 1,1
    const stack = [];
    const startX = 1;
    const startY = 1;
    newMap[startY][startX] = 0;
    stack.push({x: startX, y: startY});

    const dirs = [
        {x: 0, y: -2}, {x: 0, y: 2}, {x: -2, y: 0}, {x: 2, y: 0}
    ];

    while (stack.length > 0) {
        const current = stack[stack.length - 1];
        const validNeighbors = [];

        for (let d of dirs) {
            const nx = current.x + d.x;
            const ny = current.y + d.y;

            if (nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1 && newMap[ny][nx] === 1) {
                validNeighbors.push({x: nx, y: ny, dx: d.x/2, dy: d.y/2});
            }
        }

        if (validNeighbors.length > 0) {
            const chosen = validNeighbors[Math.floor(Math.random() * validNeighbors.length)];
            // Carve path
            newMap[chosen.y][chosen.x] = 0;
            newMap[current.y + chosen.dy][current.x + chosen.dx] = 0;
            stack.push({x: chosen.x, y: chosen.y});
        } else {
            stack.pop();
        }
    }

    // 3. Add some randomness/loops (remove some walls randomly)
    for (let i = 0; i < 15; i++) { // Moins de loops car carte plus petite
        const rx = Math.floor(Math.random() * (COLS - 2)) + 1;
        const ry = Math.floor(Math.random() * (ROWS - 2)) + 1;
        if (newMap[ry][rx] === 1) {
            let neighbors = 0;
            if (newMap[ry-1][rx] === 0) neighbors++;
            if (newMap[ry+1][rx] === 0) neighbors++;
            if (newMap[ry][rx-1] === 0) neighbors++;
            if (newMap[ry][rx+1] === 0) neighbors++;
            
            if (neighbors >= 2) newMap[ry][rx] = 0;
        }
    }

    // 4. Create central room for ghosts/spawn
    const centerRow = Math.floor(ROWS / 2);
    const centerCol = Math.floor(COLS / 2);
    for (let y = centerRow - 1; y <= centerRow + 1; y++) {
        for (let x = centerCol - 1; x <= centerCol + 1; x++) {
            if (x > 0 && x < COLS-1 && y > 0 && y < ROWS-1)
                newMap[y][x] = 0;
        }
    }

    // 5. Populate with pellets (2)
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            if (newMap[y][x] === 0) {
                newMap[y][x] = 2;
            }
        }
    }
    
    // Clear spawn area of pellets
    newMap[centerRow][centerCol] = 0;
    newMap[1][1] = 0; // Player start usually safe

    return newMap;
}

// --- CLASSES ---

class Entity {
    constructor(x, y, speed) {
        this.x = x;
        this.y = y;
        this.speed = speed;
        this.dir = { x: 0, y: 0 };
        this.nextDir = { x: 0, y: 0 };
    }

    canMove(dx, dy) {
        const nextX = this.x + dx * this.speed;
        const nextY = this.y + dy * this.speed;
        
        const margin = 2;
        const points = [
            { x: nextX + margin, y: nextY + margin },
            { x: nextX + TILE_SIZE - margin, y: nextY + margin },
            { x: nextX + margin, y: nextY + TILE_SIZE - margin },
            { x: nextX + TILE_SIZE - margin, y: nextY + TILE_SIZE - margin }
        ];

        for (let p of points) {
            const col = Math.floor(p.x / TILE_SIZE);
            const row = Math.floor(p.y / TILE_SIZE);
            if (map[row] && map[row][col] === 1) return false;
        }
        return true;
    }

    move() {
        if (this.nextDir.x !== 0 || this.nextDir.y !== 0) {
            const centerX = Math.floor((this.x + TILE_SIZE/2) / TILE_SIZE) * TILE_SIZE;
            const centerY = Math.floor((this.y + TILE_SIZE/2) / TILE_SIZE) * TILE_SIZE;
            
            const dist = Math.abs(this.x - centerX) + Math.abs(this.y - centerY);

            if (dist < this.speed * 1.5) {
                if (this.canMove(this.nextDir.x, this.nextDir.y)) {
                    this.x = centerX;
                    this.y = centerY;
                    this.dir = { ...this.nextDir };
                    this.nextDir = { x: 0, y: 0 };
                }
            }
        }

        if (this.canMove(this.dir.x, this.dir.y)) {
            this.x += this.dir.x * this.speed;
            this.y += this.dir.y * this.speed;
        }

        if (this.x > canvas.width) this.x = -TILE_SIZE;
        if (this.x < -TILE_SIZE) this.x = canvas.width;
    }
}

class Player extends Entity {
    constructor() {
        let startX = TILE_SIZE * 1;
        let startY = TILE_SIZE * 1;
        super(startX, startY, PACMAN_SPEED);
        this.dir = { x: 0, y: 0 };
        this.nextDir = { x: 0, y: 0 };
    }

    draw() {
        ctx.save();
        ctx.translate(this.x + TILE_SIZE/2, this.y + TILE_SIZE/2);
        if (this.dir.x === 1) ctx.scale(-1, 1);
        ctx.font = '32px Arial'; // Bigger font for bigger tiles
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = '#4ade80';
        ctx.shadowBlur = 15;
        ctx.fillText(SPRITE_PLAYER, 0, 4);
        ctx.restore();
    }
}

class Enemy extends Entity {
    constructor(x, y, typeIndex) {
        super(x, y, GHOST_SPEED);
        this.sprite = SPRITE_ENEMY[typeIndex % SPRITE_ENEMY.length];
        this.dir = { x: 0, y: 0 };
        this.changeDirTimer = 0;
    }

    updateAI() {
        this.changeDirTimer++;
        if (this.changeDirTimer > 45 || (this.dir.x === 0 && this.dir.y === 0) || !this.canMove(this.dir.x, this.dir.y)) {
            this.changeDirTimer = 0;
            const dirs = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
            const validDirs = dirs.filter(d => this.canMove(d.x, d.y));
            
            if (validDirs.length > 0) {
                const reverse = { x: -this.dir.x, y: -this.dir.y };
                const forwardDirs = validDirs.filter(d => d.x !== reverse.x || d.y !== reverse.y);
                
                if (forwardDirs.length > 0) {
                     this.dir = forwardDirs[Math.floor(Math.random() * forwardDirs.length)];
                } else {
                     this.dir = validDirs[Math.floor(Math.random() * validDirs.length)];
                }
            } else {
                this.dir = { x: 0, y: 0 };
            }
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x + TILE_SIZE/2, this.y + TILE_SIZE/2);
        ctx.font = '30px Arial'; // Bigger font
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 10;
        ctx.fillText(this.sprite, 0, 4);
        ctx.restore();
    }
}

// --- GAME LOGIC ---

let player;
let enemies = [];

function initGame(resetLives = true) {
    if (resetLives) {
        score = 0;
        lives = 3;
        level = 1;
    }
    
    scoreEl.textContent = score;
    livesEl.textContent = lives;
    levelEl.textContent = level;
    
    startLevel();
}

function startLevel() {
    map = generateMap();
    player = new Player();
    enemies = [];
    const centerX = Math.floor(COLS/2) * TILE_SIZE;
    const centerY = Math.floor(ROWS/2) * TILE_SIZE;
    
    const enemyCount = 3 + Math.floor(level / 2); // Un peu moins d'ennemis au début car carte petite
    
    for(let i=0; i<enemyCount; i++) {
        enemies.push(new Enemy(centerX, centerY, i));
    }
    
    overlayTitle.textContent = `NIVEAU ${level}`;
    levelEl.textContent = level; // Update header display
    overlayMessage.innerHTML = "Prêt ?<br><br><span style='font-size: 1.5em; font-weight: bold; color: #4ade80; animation: pulse 1.5s infinite'>APPUIE SUR ESPACE</span>";
    overlay.classList.remove('hidden');
    restartBtn.classList.add('hidden');
    gameRunning = false;
}

function drawMap() {
    ctx.fillStyle = COLOR_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
            const tile = map[row][col];
            const x = col * TILE_SIZE;
            const y = row * TILE_SIZE;

            if (tile === 1) {
                ctx.fillStyle = COLOR_WALL;
                ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
                ctx.strokeStyle = COLOR_WALL_BORDER;
                ctx.lineWidth = 0.5;
                ctx.strokeRect(x, y, TILE_SIZE, TILE_SIZE);
            } else if (tile === 2) {
                ctx.font = '24px Arial'; // Bigger pellets
                ctx.fillStyle = COLOR_PELLET;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(SPRITE_PELLET, x + TILE_SIZE/2, y + TILE_SIZE/2);
            }
        }
    }
}

function checkCollisions() {
    const pRow = Math.floor((player.y + TILE_SIZE/2) / TILE_SIZE);
    const pCol = Math.floor((player.x + TILE_SIZE/2) / TILE_SIZE);

    if (map[pRow] && map[pRow][pCol] === 2) {
        map[pRow][pCol] = 0;
        score += 10;
        scoreEl.textContent = score;
        
        if (!map.some(row => row.includes(2))) {
            levelComplete();
        }
    }

    for (let enemy of enemies) {
        const dx = player.x - enemy.x;
        const dy = player.y - enemy.y;
        const distance = Math.sqrt(dx*dx + dy*dy);
        
        if (distance < TILE_SIZE * 0.7) {
            handleDeath();
        }
    }
}

function levelComplete() {
    gameRunning = false;
    level++;
    startLevel();
}

function handleDeath() {
    lives--;
    livesEl.textContent = lives;
    if (lives <= 0) {
        gameOver();
    } else {
        // Reset positions but keep map
        player.x = TILE_SIZE;
        player.y = TILE_SIZE;
        player.dir = {x:0, y:0};
        player.nextDir = {x:0, y:0};
        
        const centerX = Math.floor(COLS/2) * TILE_SIZE;
        const centerY = Math.floor(ROWS/2) * TILE_SIZE;
        enemies.forEach(e => {
            e.x = centerX;
            e.y = centerY;
        });
    }
}

function gameOver() {
    gameRunning = false;
    cancelAnimationFrame(animationId);
    overlay.classList.remove('hidden');
    restartBtn.classList.remove('hidden');
    
    overlayTitle.textContent = "GAME OVER";
    overlayTitle.style.color = "#ef4444";
    overlayMessage.textContent = `Score Final: ${score} - Niveau Atteint: ${level}`;
}

function update() {
    if (!gameRunning) return;

    player.move();
    enemies.forEach(e => {
        e.updateAI();
        e.move();
    });

    checkCollisions();
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawMap();
    player.draw();
    enemies.forEach(e => e.draw());
}

function loop() {
    if (gameRunning) {
        update();
        draw();
        animationId = requestAnimationFrame(loop);
    }
}

document.addEventListener('keydown', (e) => {
    if (!gameRunning && e.code === 'Space') {
        // If button is visible, it means game over, so full reset
        if (!restartBtn.classList.contains('hidden')) {
            initGame(true);
        } else {
            // Just start the level
            gameRunning = true;
            loop();
            overlay.classList.add('hidden');
        }
        return;
    }

    switch(e.key) {
        case 'ArrowUp': player.nextDir = { x: 0, y: -1 }; break;
        case 'ArrowDown': player.nextDir = { x: 0, y: 1 }; break;
        case 'ArrowLeft': player.nextDir = { x: -1, y: 0 }; break;
        case 'ArrowRight': player.nextDir = { x: 1, y: 0 }; break;
    }
});

restartBtn.addEventListener('click', () => {
    initGame(true);
    gameRunning = true;
    loop();
    overlay.classList.add('hidden');
});

// Initial load
initGame(true);
draw();
