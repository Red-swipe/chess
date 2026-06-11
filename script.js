(function () {
'use strict';

/* ═══════════════════════════════════════════════════════════════
   PIECE SYMBOLS
═══════════════════════════════════════════════════════════════ */
const PIECE_SYMBOLS = {
    wK:'♔',wQ:'♕',wR:'♖',wB:'♗',wN:'♘',wP:'♙',
    bK:'♚',bQ:'♛',bR:'♜',bB:'♝',bN:'♞',bP:'♟'
};

// Mono style (filled look via text-shadow trick)
const PIECE_SYMBOLS_MONO = {
    wK:'♔',wQ:'♕',wR:'♖',wB:'♗',wN:'♘',wP:'♙',
    bK:'♚',bQ:'♛',bR:'♜',bB:'♝',bN:'♞',bP:'♟'
};

/* ═══════════════════════════════════════════════════════════════
   SOUND MANAGER
═══════════════════════════════════════════════════════════════ */
class SoundManager {
    constructor() { this.ctx = null; }
    _init() { if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    _tone(freq, dur, type, vol) {
        if (!settings.soundEnabled) return;
        this._init();
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(vol || 0.15, this.ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
        o.connect(g); g.connect(this.ctx.destination);
        o.start(); o.stop(this.ctx.currentTime + dur);
    }
    move()    { this._tone(420, 0.08, 'sine',     0.14); }
    capture() { this._tone(220, 0.12, 'triangle', 0.18); setTimeout(() => this._tone(175, 0.08, 'triangle', 0.10), 40); }
    check()   { this._tone(580, 0.14, 'square',   0.10); setTimeout(() => this._tone(680, 0.10, 'square', 0.08), 80); }
    end()     { this._tone(330, 0.3, 'sine', 0.13); setTimeout(() => this._tone(262, 0.4, 'sine', 0.13), 150); }
}
const sound = new SoundManager();

/* ═══════════════════════════════════════════════════════════════
   SETTINGS (localStorage-backed)
═══════════════════════════════════════════════════════════════ */
const STORAGE_KEY = 'chess-app-settings-v2';
let settings = {
    soundEnabled:  true,
    soundType:     'tone',
    boardTheme:    'classic',
    pieceTheme:    'unicode',
    clockEnabled:  false,
    clockMins:     10,
    darkEnabled:   false,
};

function loadSettings() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) Object.assign(settings, JSON.parse(saved));
    } catch(e) {}
}
function saveSettings() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch(e) {}
}
function applySettings() {
    // Dark mode (toggle on body + html for anti-flicker consistency)
    document.body.classList.toggle('dark', settings.darkEnabled);
    document.documentElement.classList.toggle('dark', settings.darkEnabled);
    // Board theme
    const themes = ['classic','green','walnut','ocean'];
    themes.forEach(t => document.body.classList.remove('theme-' + t));
    if (settings.boardTheme !== 'classic') {
        document.body.classList.add('theme-' + settings.boardTheme);
    }
    // Clock visibility in game — use clock-hidden class to avoid conflict with global .hidden
    const wClock = document.getElementById('white-clock');
    const bClock = document.getElementById('black-clock');
    if (wClock) wClock.classList.toggle('clock-hidden', !settings.clockEnabled);
    if (bClock) bClock.classList.toggle('clock-hidden', !settings.clockEnabled);
}

/* ═══════════════════════════════════════════════════════════════
   CORE GAME STATE
═══════════════════════════════════════════════════════════════ */
let board, gen, ai;
let mode         = 'pvp';      // 'pvp' | 'pvb'
let difficulty   = 'medium';   // 'easy' | 'medium' | 'hard' | 'custom'
let customElo    = 1200;
let playerColor  = 'w';
let selectedSquare       = null;
let legalMovesForSelected = [];
let lastMove     = null;
let moveNotations = [];        // [{ num, white, black, wClass, bClass }]
let capturedByWhite = [];
let capturedByBlack = [];
let gameOver     = false;
let pendingPromotion = null;
let botThinking  = false;
let playerMoveDelay = false;   // blocks interaction for 750ms after player moves

// Teach mode
let teachMode       = false;
let teachBestMove   = null;    // { move } suggested for current position

// Clock
let clockInterval = null;
let whiteTimeMs   = 600000;
let blackTimeMs   = 600000;

// Drag
let dragPiece  = null;
let dragFrom   = null;
let dragOffset = { x: 0, y: 0 };
let isDragging = false;

/* ═══════════════════════════════════════════════════════════════
   DOM REFERENCES
═══════════════════════════════════════════════════════════════ */
const $modeScreen   = document.getElementById('mode-screen');
const $gameScreen   = document.getElementById('game-screen');
const $board        = document.getElementById('chess-board');
const $status       = document.getElementById('status-bar');
const $moveList     = document.getElementById('move-list');
const $promoDialog  = document.getElementById('promotion-dialog');
const $promoOptions = document.getElementById('promo-options');
const $gameOverScr  = document.getElementById('game-over');
const $gameOverTitle= document.getElementById('game-over-title');
const $gameOverMsg  = document.getElementById('game-over-message');
const $gameOverEmoji= document.getElementById('game-over-emoji');
const $eloRow       = document.getElementById('elo-row');
const $eloSlider    = document.getElementById('elo-slider');
const $eloDisplay   = document.getElementById('elo-display');
const $wCaptured    = document.getElementById('white-captured');
const $bCaptured    = document.getElementById('black-captured');
const $wMatAdv      = document.getElementById('white-material-adv');
const $bMatAdv      = document.getElementById('black-material-adv');
const $whiteDot     = document.getElementById('white-dot');
const $blackDot     = document.getElementById('black-dot');
const $whiteClock   = document.getElementById('white-clock');
const $blackClock   = document.getElementById('black-clock');
const $robotImg     = document.getElementById('robot-img');
const $speechBubble = document.getElementById('robot-speech-bubble');
const $speechText   = document.getElementById('robot-speech-text');
const $hintBtn      = document.getElementById('hint-btn');
const $teachPanel   = document.getElementById('teach-panel');
const $teachHintTxt = document.getElementById('teach-hint-text');
const $lastMoveLabel= document.getElementById('last-move-label');
const $lastMoveBadge= document.getElementById('last-move-badge-container');
const $settingsModal= document.getElementById('settings-modal');
const $confirmDialog= document.getElementById('confirm-dialog');
const $confirmMsg   = document.getElementById('confirm-message');
const $confirmYes   = document.getElementById('confirm-yes');
const $confirmNo    = document.getElementById('confirm-no');

/* ═══════════════════════════════════════════════════════════════
   WIZARD STEP NAVIGATION
═══════════════════════════════════════════════════════════════ */
const WIZARD_STEPS = document.querySelectorAll('.wizard-step');
let currentStep = 0;

function goToStep(stepIndex) {
    WIZARD_STEPS.forEach((s, i) => {
        s.classList.toggle('step-visible', i === stepIndex);
    });
    currentStep = stepIndex;
}

/* ═══════════════════════════════════════════════════════════════
   TOAST SYSTEM
═══════════════════════════════════════════════════════════════ */
function showToast(msg, type = 'info') {
    const container = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = `toast toast-${type}`;
    t.textContent = msg;
    container.appendChild(t);
    setTimeout(() => t.remove(), 3100);
}

/* ═══════════════════════════════════════════════════════════════
   ROBOT EMOTION SYSTEM
═══════════════════════════════════════════════════════════════ */
let speechTimer = null;
const ROBOT_MESSAGES = {
    neutral:   ['Hmm... interesting.', 'Your move.', 'Let\'s see what you\'ve got.'],
    happy:     ['Nice move! 👍', 'Good play!', 'You\'re doing well!', 'Solid choice!'],
    excited:   ['Brilliant! ✨', 'That\'s engine-level! 🌟', 'Wow, amazing move!', 'Masterful! 🏆'],
    sad:       ['Oh no... 😔', 'That could have been better.', 'Oops... 😟', 'Don\'t give up!'],
    thinking:  ['Calculating...', 'Let me think... 🤔', 'Searching...', 'Processing moves...'],
    surprised: ['Whoa! 😲', 'Didn\'t see that coming!', 'Unexpected!', 'Interesting idea!'],
};

function robotSpeak(emotion, customMsg, duration = 3500) {
    // Clear existing emotion classes
    const emotions = ['happy','excited','sad','thinking','surprised','neutral'];
    emotions.forEach(e => $robotImg.classList.remove('emotion-' + e));

    // Apply new emotion (neutral has no class = default)
    if (emotion !== 'neutral') {
        $robotImg.classList.add('emotion-' + emotion);
    }

    // Pick message
    const msgs = ROBOT_MESSAGES[emotion] || ROBOT_MESSAGES.neutral;
    const msg = customMsg || msgs[Math.floor(Math.random() * msgs.length)];

    $speechText.textContent = msg;
    $speechBubble.classList.remove('hidden');

    // Clear old timer
    if (speechTimer) clearTimeout(speechTimer);
    speechTimer = setTimeout(() => {
        $speechBubble.classList.add('hidden');
        // Remove non-persistent emotion classes (thinking stays until next call)
        emotions.forEach(e => $robotImg.classList.remove('emotion-' + e));
    }, duration);
}

/* ═══════════════════════════════════════════════════════════════
   CONFETTI CELEBRATION
═══════════════════════════════════════════════════════════════ */
function triggerConfetti(winnerColor) {
    const palettes = {
        w: ['#ffffff','#e5e5ea','#000000','#d4d4dc','#1a1b1f'],
        b: ['#000000','#1a1b1f','#e5e5ea','#636366','#d4d4dc'],
        draw: ['#636366','#8e8e93','#e5e5ea','#000000','#d4d4dc']
    };
    const colors = palettes[winnerColor] || palettes.draw;
    for (let i = 0; i < 90; i++) {
        const el = document.createElement('div');
        el.className = 'confetti-bit';
        const w = 6 + Math.random() * 6;
        const h = 8 + Math.random() * 8;
        el.style.cssText = `
            left: ${Math.random() * 100}vw;
            top: -10px;
            width: ${w}px; height: ${h}px;
            background: ${colors[Math.floor(Math.random() * colors.length)]};
            animation-duration: ${1.4 + Math.random() * 2}s;
            animation-delay: ${Math.random() * 0.9}s;
            border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
        `;
        document.body.appendChild(el);
        el.addEventListener('animationend', () => el.remove());
    }
}

/* ═══════════════════════════════════════════════════════════════
   CONFIRM DIALOG
═══════════════════════════════════════════════════════════════ */
function showConfirm(msg, onYes) {
    $confirmMsg.textContent = msg;
    $confirmDialog.classList.remove('hidden');
    function cleanup() {
        $confirmDialog.classList.add('hidden');
        $confirmYes.onclick = null;
        $confirmNo.onclick  = null;
    }
    $confirmYes.onclick = () => { cleanup(); onYes(); };
    $confirmNo.onclick  = () => cleanup();
}

/* ═══════════════════════════════════════════════════════════════
   CHESS CLOCK
═══════════════════════════════════════════════════════════════ */
function startClock() {
    stopClock();
    if (!settings.clockEnabled) return;
    const ms = settings.clockMins * 60 * 1000;
    whiteTimeMs = ms; blackTimeMs = ms;
    renderClocks();
    clockInterval = setInterval(tickClock, 100);
}
function stopClock() {
    if (clockInterval) { clearInterval(clockInterval); clockInterval = null; }
}
function tickClock() {
    if (gameOver || botThinking || playerMoveDelay) return;
    if (board.turn === 'w') {
        whiteTimeMs -= 100;
        if (whiteTimeMs <= 0) { whiteTimeMs = 0; renderClocks(); flagFall('w'); return; }
    } else {
        blackTimeMs -= 100;
        if (blackTimeMs <= 0) { blackTimeMs = 0; renderClocks(); flagFall('b'); return; }
    }
    renderClocks();
}
function renderClocks() {
    function fmt(ms) {
        const total = Math.max(0, Math.ceil(ms / 1000));
        const m = Math.floor(total / 60).toString().padStart(2,'0');
        const s = (total % 60).toString().padStart(2,'0');
        return m + ':' + s;
    }
    $whiteClock.textContent = fmt(whiteTimeMs);
    $blackClock.textContent = fmt(blackTimeMs);
    $whiteClock.classList.toggle('low-time', whiteTimeMs < 30000 && whiteTimeMs > 0);
    $blackClock.classList.toggle('low-time', blackTimeMs < 30000 && blackTimeMs > 0);
}
function flagFall(color) {
    stopClock();
    const winner = color === 'w' ? 'Black' : 'White';
    showGameOver(`${winner} Wins! ⏱`, `${color === 'w' ? 'White' : 'Black'} ran out of time.`, '⏱', color === 'w' ? 'b' : 'w');
}

/* ═══════════════════════════════════════════════════════════════
   MODE SELECTION — EVENT HANDLERS
═══════════════════════════════════════════════════════════════ */
document.getElementById('pvp-btn').onclick = () => {
    mode = 'pvp';
    startGame();
};

document.getElementById('pvb-btn').onclick = () => {
    goToStep(1);
    $eloRow.classList.add('hidden');
};

document.querySelectorAll('.diff-btn').forEach(b => {
    b.onclick = () => {
        difficulty = b.dataset.diff;
        document.querySelectorAll('.diff-btn').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        if (difficulty === 'custom') {
            $eloRow.classList.remove('hidden');
        } else {
            $eloRow.classList.add('hidden');
        }
        goToStep(2);
    };
});

$eloSlider.oninput = () => {
    customElo = parseInt($eloSlider.value);
    $eloDisplay.textContent = customElo;
};

document.querySelectorAll('.color-btn').forEach(b => {
    b.onclick = () => {
        playerColor = b.dataset.color;
        document.querySelectorAll('.color-btn').forEach(x => x.classList.remove('active'));
        b.classList.add('active');
        mode = 'pvb';
        startGame();
    };
});

/* ═══════════════════════════════════════════════════════════════
   SETTINGS MODAL
═══════════════════════════════════════════════════════════════ */
function openSettings() {
    // Sync UI to current settings
    document.getElementById('stg-sound').checked          = settings.soundEnabled;
    document.getElementById('stg-sound-type').value       = settings.soundType;
    document.getElementById('stg-board-theme').value      = settings.boardTheme;
    document.getElementById('stg-piece-theme').value      = settings.pieceTheme;
    document.getElementById('stg-clock').checked          = settings.clockEnabled;
    document.getElementById('stg-clock-mins').value       = settings.clockMins;
    document.getElementById('stg-dark').checked           = settings.darkEnabled;
    document.getElementById('stg-clock-time-row').style.display = settings.clockEnabled ? 'flex' : 'none';
    $settingsModal.classList.remove('hidden');
}
/* ── Wizard Back Buttons ── */
document.getElementById('back-from-diff').onclick = () => goToStep(0);
document.getElementById('back-from-color').onclick = () => goToStep(1);

/* ── Settings ── */
document.getElementById('settings-btn').onclick              = openSettings;
document.getElementById('settings-close').onclick            = () => $settingsModal.classList.add('hidden');
document.getElementById('settings-overlay').onclick          = () => $settingsModal.classList.add('hidden');
document.getElementById('stg-clock').onchange = function() {
    document.getElementById('stg-clock-time-row').style.display = this.checked ? 'flex' : 'none';
};
document.getElementById('settings-save-btn').onclick = () => {
    settings.soundEnabled = document.getElementById('stg-sound').checked;
    settings.soundType    = document.getElementById('stg-sound-type').value;
    settings.boardTheme   = document.getElementById('stg-board-theme').value;
    settings.pieceTheme   = document.getElementById('stg-piece-theme').value;
    settings.darkEnabled  = document.getElementById('stg-dark').checked;
    settings.clockEnabled = document.getElementById('stg-clock').checked;
    settings.clockMins    = parseInt(document.getElementById('stg-clock-mins').value) || 10;
    saveSettings();
    applySettings();
    $settingsModal.classList.add('hidden');
    showToast('Settings saved! ✓', 'good');
    // Re-render board with new piece theme if in game
    if (!$gameScreen.classList.contains('hidden')) renderBoard();
};

/* ═══════════════════════════════════════════════════════════════
   GAME CONTROLS
═══════════════════════════════════════════════════════════════ */
document.getElementById('undo-btn').onclick = undoMove;
document.getElementById('home-trigger-btn').onclick = toggleHomeDropdown;
document.getElementById('reset-btn').onclick = () => {
    if (gameOver) return;
    showConfirm('Reset the game? All progress will be lost.', () => {
        stopClock();
        startGame();
    });
};
// HOME+ Dropdown Toggle
function toggleHomeDropdown() {
    const menu = document.getElementById('home-menu');
    menu.classList.toggle('home-menu-open');
}
document.addEventListener('click', (e) => {
    const dd = document.getElementById('home-dropdown');
    if (dd && !dd.contains(e.target)) {
        document.getElementById('home-menu').classList.remove('home-menu-open');
    }
});

// Menu (inside HOME+ dropdown)
document.getElementById('menu-btn').onclick = () => {
    stopClock();
    $gameScreen.classList.add('hidden');
    $modeScreen.classList.remove('hidden');
    $eloRow.classList.add('hidden');
    gameOver = false;
    goToStep(0);
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    teachMode = false;
    $hintBtn.classList.remove('active');
    if ($teachPanel) $teachPanel.style.display = 'none';
    document.getElementById('home-menu').classList.remove('home-menu-open');
};
document.getElementById('play-again-btn').onclick = () => {
    $gameOverScr.classList.add('hidden');
    startGame();
};
document.getElementById('goto-menu-btn').onclick = () => {
    $gameOverScr.classList.add('hidden');
    stopClock();
    $gameScreen.classList.add('hidden');
    $modeScreen.classList.remove('hidden');
    gameOver = false;
    goToStep(0);
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    $eloRow.classList.add('hidden');
};

// Resign (inside HOME+ dropdown)
document.getElementById('resign-btn').onclick = () => {
    if (gameOver) return;
    const loserColor = board.turn === 'w' ? 'White' : 'Black';
    const winnerColor = board.turn === 'w' ? 'b' : 'w';
    const winnerName = loserColor === 'White' ? 'Black' : 'White';
    showConfirm(`Resign as ${loserColor}?`, () => {
        stopClock();
        document.getElementById('home-menu').classList.remove('home-menu-open');
        showGameOver(`${winnerName} Wins`, `${loserColor} resigned the game.`, '🏳', winnerColor);
        robotSpeak(
            mode === 'pvb' && board.turn === playerColor ? 'sad' : 'happy',
            mode === 'pvb' && board.turn === playerColor ? 'You resigned. Better luck next time!' : 'Well played!'
        );
    });
};

// Draw (inside HOME+ dropdown)
document.getElementById('draw-btn').onclick = () => {
    if (gameOver) return;
    showConfirm('Claim a draw by agreement?', () => {
        stopClock();
        document.getElementById('home-menu').classList.remove('home-menu-open');
        showGameOver('Draw', 'Draw agreed by both players.', '🤝', 'draw');
        robotSpeak('neutral', 'A draw! Honorable outcome! 🤝');
    });
};

// Hint Mode Toggle
$hintBtn.onclick = () => {
    if (mode !== 'pvb') {
        showToast('💡 Hint Mode is only available in Player vs Bot!', 'warn');
        return;
    }
    teachMode = !teachMode;
    $hintBtn.classList.toggle('active', teachMode);
    if ($teachPanel) $teachPanel.style.display = teachMode ? 'block' : 'none';

    if (teachMode) {
        showToast('💡 Hint Mode ON — best move will be highlighted!', 'info');
        robotSpeak('happy', 'Hint Mode ON! I\'ll guide you! 💡');
        updateTeachSuggestion();
    } else {
        teachBestMove = null;
        renderBoard();
        if ($teachPanel) $teachHintTxt.textContent = 'Enable Hint Mode to see suggestions.';
        showToast('💡 Hint Mode OFF', 'info');
    }
};

/* ═══════════════════════════════════════════════════════════════
   START GAME
═══════════════════════════════════════════════════════════════ */
function startGame() {
    board = new window.ChessEngine.Board();
    gen   = new window.ChessEngine.MoveGenerator(board);

    // Build AI based on difficulty
    if (mode === 'pvb') {
        if (difficulty === 'custom') {
            ai = new window.ChessEngine.AI('custom', customElo);
        } else {
            ai = new window.ChessEngine.AI(difficulty);
        }
    }

    // Reset all state
    selectedSquare = null; legalMovesForSelected = [];
    lastMove = null; moveNotations = [];
    capturedByWhite = []; capturedByBlack = [];
    gameOver = false; pendingPromotion = null;
    botThinking = false; playerMoveDelay = false;
    teachBestMove = null;

    // Reset hint mode UI
    teachMode = false;
    $hintBtn.classList.remove('active');
    if ($teachPanel) $teachPanel.style.display = 'none';
    $speechBubble.classList.add('hidden');
    const emotions = ['happy','excited','sad','thinking','surprised','neutral'];
    emotions.forEach(e => $robotImg.classList.remove('emotion-' + e));

    // Clear UI
    $moveList.innerHTML = '';
    $wCaptured.innerHTML = '';
    $bCaptured.innerHTML = '';
    $wMatAdv.textContent = '';
    $bMatAdv.textContent = '';
    $lastMoveLabel.textContent = '—';
    $lastMoveBadge.innerHTML = '';

    // Player names
    const $whiteName = document.getElementById('white-name');
    const $blackName = document.getElementById('black-name');
    if (mode === 'pvb') {
        if (playerColor === 'w') {
            $whiteName.textContent = 'You (White)';
            $blackName.textContent = 'Bot (Black)';
        } else {
            $whiteName.textContent = 'Bot (White)';
            $blackName.textContent = 'You (Black)';
        }
        // Teach and robot only in pvb
        $hintBtn.style.display = '';
        document.getElementById('robot-zone').style.display = 'flex';
    } else {
        $whiteName.textContent = 'White';
        $blackName.textContent = 'Black';
        $hintBtn.style.display = 'none';
        document.getElementById('robot-zone').style.display = 'none';
    }

    // Switch screens
    $modeScreen.classList.add('hidden');
    $gameScreen.classList.remove('hidden');
    $gameOverScr.classList.add('hidden');

    // Clock
    applySettings();
    startClock();

    renderBoard();
    updateStatus();

    // Robot greeting
    if (mode === 'pvb') {
        setTimeout(() => robotSpeak('happy', 'Game on! Let\'s play! ♟', 3000), 400);
    }

    // Bot goes first if player chose black
    if (mode === 'pvb' && playerColor === 'b') {
        botPlayMove();
    }
}

/* ═══════════════════════════════════════════════════════════════
   TEACH MODE SUGGESTION
═══════════════════════════════════════════════════════════════ */
function updateTeachSuggestion() {
    if (!teachMode || mode !== 'pvb' || board.turn !== playerColor || gameOver || botThinking) {
        teachBestMove = null;
        return;
    }
    // Run synchronously at depth 3 — typically <80ms on modern hardware
    teachBestMove = window.ChessEngine.Evaluator.getBestMove(board, 3);
    renderBoard();

    if (teachBestMove && $teachPanel) {
        const from = board.toAlgebraic(teachBestMove.from.row, teachBestMove.from.col);
        const to   = board.toAlgebraic(teachBestMove.to.row,   teachBestMove.to.col);
        $teachHintTxt.textContent = `Best move: ${from}→${to}`;
    }
}

/* ═══════════════════════════════════════════════════════════════
   BOT MOVE LOGIC
═══════════════════════════════════════════════════════════════ */
function botPlayMove() {
    botThinking = true;
    updateStatus();
    robotSpeak('thinking', null, 99999); // persistent thinking face

    const delay = difficulty === 'hard' ? 900 : difficulty === 'medium' ? 650 : 400;

    setTimeout(() => {
        const botMove = ai.getBestMove(board);
        if (!botMove) {
            botThinking = false;
            updateStatus();
            return;
        }

        gen = new window.ChessEngine.MoveGenerator(board);
        const botNotation = gen.getMoveNotation(botMove);
        const result = board.makeMove(botMove);

        if (result.captured) {
            if (result.captured[0] === 'w') capturedByBlack.push(result.captured);
            else capturedByWhite.push(result.captured);
        }
        if (botMove.enPassant && botMove.captured) {
            if (botMove.captured[0] === 'w') capturedByBlack.push(botMove.captured);
            else capturedByWhite.push(botMove.captured);
        }

        lastMove = botMove;
        addNotation(botNotation, null); // bots don't get classified from their own perspective

        gen = new window.ChessEngine.MoveGenerator(board);
        if (gen.isCheckmate() || gen.isStalemate()) { sound.end(); }
        else if (gen.isInCheck()) { sound.check(); showToast('⚠️ Check!', 'check'); }
        else if (botMove.captured || botMove.enPassant) { sound.capture(); }
        else { sound.move(); }

        botThinking = false;
        renderBoard();
        updateCaptured();
        updateStatus();
        updateTeachSuggestion(); // player's turn now

        // Last move display
        const san = botNotation || '...';
        $lastMoveLabel.textContent = san;
        $lastMoveBadge.innerHTML = '';

        if (!checkGameOver()) {
            robotSpeak('neutral');
        }
    }, delay);
}

/* ═══════════════════════════════════════════════════════════════
   SMOOTH PIECE ANIMATION
═══════════════════════════════════════════════════════════════ */
function animateAndMove(move, callback) {
    // Find source square DOM rect before re-render
    const fromSqEl = getSquareEl(move.from.row, move.from.col);
    const toSqEl   = getSquareEl(move.to.row,   move.to.col);
    if (!fromSqEl || !toSqEl) { callback(); return; }

    const pieceEl = fromSqEl.querySelector('.piece');
    if (!pieceEl) { callback(); return; }

    const fromRect = fromSqEl.getBoundingClientRect();
    const toRect   = toSqEl.getBoundingClientRect();
    const symbol   = pieceEl.textContent;
    const isWhite  = pieceEl.classList.contains('piece-white');

    // Create flying clone
    const flyClone = document.createElement('span');
    flyClone.className = `piece-flying ${isWhite ? 'piece-white' : 'piece-black'}`;
    flyClone.textContent = symbol;
    flyClone.style.fontSize = getComputedStyle(fromSqEl).fontSize;
    flyClone.style.left = fromRect.left + fromRect.width / 2 - fromRect.width * 0.38 + 'px';
    flyClone.style.top  = fromRect.top  + fromRect.height / 2 - fromRect.height * 0.38 + 'px';
    flyClone.style.width  = fromRect.width  * 0.76 + 'px';
    flyClone.style.height = fromRect.height * 0.76 + 'px';
    document.body.appendChild(flyClone);

    // Trigger animation on next frame
    requestAnimationFrame(() => {
        flyClone.style.left = toRect.left + toRect.width / 2 - toRect.width * 0.38 + 'px';
        flyClone.style.top  = toRect.top  + toRect.height / 2 - toRect.height * 0.38 + 'px';
        flyClone.style.transform = 'scale(1.1)';
    });

    setTimeout(() => {
        flyClone.remove();
        callback();
    }, 195);
}

function getSquareEl(row, col) {
    return $board.querySelector(`.square[data-row="${row}"][data-col="${col}"]`);
}

/* ═══════════════════════════════════════════════════════════════
   RENDERING
═══════════════════════════════════════════════════════════════ */
function renderBoard() {
    $board.innerHTML = '';
    const files = 'abcdefgh';
    const flipped = mode === 'pvb' && playerColor === 'b';
    const pieceMap = settings.pieceTheme === 'mono' ? PIECE_SYMBOLS_MONO : PIECE_SYMBOLS;

    // Precompute check square
    let checkSquare = null;
    gen = new window.ChessEngine.MoveGenerator(board);
    if (gen.isInCheck()) checkSquare = board.findKing(board.turn);

    for (let ri = 0; ri < 8; ri++) {
        for (let ci = 0; ci < 8; ci++) {
            const r = flipped ? 7 - ri : ri;
            const c = flipped ? 7 - ci : ci;

            const sq = document.createElement('div');
            const isLight = (r + c) % 2 === 0;
            sq.className = 'square ' + (isLight ? 'light' : 'dark');
            sq.dataset.row = r;
            sq.dataset.col = c;

            // Highlights
            if (lastMove) {
                if ((r === lastMove.from.row && c === lastMove.from.col) ||
                    (r === lastMove.to.row   && c === lastMove.to.col)) {
                    sq.classList.add('last-move');
                }
            }
            if (selectedSquare && selectedSquare.row === r && selectedSquare.col === c) {
                sq.classList.add('selected');
            }
            const isLegal = legalMovesForSelected.some(m => m.to.row === r && m.to.col === c);
            if (isLegal) {
                sq.classList.add('legal');
                if (board.getPiece(r, c)) sq.classList.add('has-piece');
            }
            if (checkSquare && checkSquare.row === r && checkSquare.col === c) {
                sq.classList.add('check');
            }

            // Teach mode hint
            if (teachMode && teachBestMove) {
                if (r === teachBestMove.to.row && c === teachBestMove.to.col) {
                    sq.classList.add('teach-hint');
                }
            }

            // Piece
            const piece = board.getPiece(r, c);
            if (piece) {
                const span = document.createElement('span');
                span.className = 'piece ' + (piece[0] === 'w' ? 'piece-white' : 'piece-black');
                span.textContent = pieceMap[piece] || PIECE_SYMBOLS[piece];
                span.draggable = true;
                span.dataset.row = r;
                span.dataset.col = c;
                sq.appendChild(span);
            }

            // Coordinates
            if (ri === 7) {
                const lbl = document.createElement('span');
                lbl.className = 'coords-col';
                lbl.textContent = files[c];
                sq.appendChild(lbl);
            }
            if (ci === 0) {
                const lbl = document.createElement('span');
                lbl.className = 'coords-row';
                lbl.textContent = 8 - r;
                sq.appendChild(lbl);
            }

            sq.addEventListener('click', () => onSquareClick(r, c));
            sq.addEventListener('mousedown', e => onDragStart(e, r, c));
            sq.addEventListener('touchstart', e => onTouchDragStart(e, r, c), { passive: false });

            $board.appendChild(sq);
        }
    }
}

/* ═══════════════════════════════════════════════════════════════
   STATUS & PLAYER INFO
═══════════════════════════════════════════════════════════════ */
function updateStatus() {
    $whiteDot.classList.remove('turn-highlight');
    $blackDot.classList.remove('turn-highlight');
    if (gameOver) return;

    if (botThinking) {
        $status.textContent = '🤖 Bot is thinking…';
        return;
    }
    if (playerMoveDelay) {
        $status.textContent = '…';
        return;
    }
    if (board.turn === 'w') {
        $status.textContent = "White's turn";
        $whiteDot.classList.add('turn-highlight');
    } else {
        $status.textContent = "Black's turn";
        $blackDot.classList.add('turn-highlight');
    }
}

function updateCaptured() {
    const order = ['Q','R','B','N','P'];
    const sort = arr => [...arr].sort((a,b) => order.indexOf(a[1]) - order.indexOf(b[1]));
    const toHtml = arr => sort(arr).map(p =>
        `<span class="${p[0]==='w'?'piece-white':'piece-black'}">${PIECE_SYMBOLS[p]}</span>`
    ).join('');

    $wCaptured.innerHTML = toHtml(capturedByWhite);
    $bCaptured.innerHTML = toHtml(capturedByBlack);

    // Material advantage
    const diff = window.ChessEngine.Evaluator.materialDiff(capturedByWhite, capturedByBlack);
    $wMatAdv.textContent = diff.white > 0 ? `+${diff.white}` : '';
    $bMatAdv.textContent = diff.black > 0 ? `+${diff.black}` : '';
}

/* ═══════════════════════════════════════════════════════════════
   INTERACTION (click)
═══════════════════════════════════════════════════════════════ */
function canInteract() {
    return !gameOver && !botThinking && !playerMoveDelay;
}
function isPlayerTurn() {
    if (mode === 'pvb') return board.turn === playerColor;
    return true;
}

function onSquareClick(row, col) {
    if (!canInteract() || !isPlayerTurn()) return;

    const piece = board.getPiece(row, col);

    if (selectedSquare) {
        const move = legalMovesForSelected.find(m => m.to.row === row && m.to.col === col);
        if (move) {
            if (move.promotion) {
                pendingPromotion = { from: move.from, to: move.to, captured: move.captured, enPassant: move.enPassant };
                showPromotionDialog(board.turn);
                return;
            }
            initiateMove(move);
            return;
        }
    }

    if (piece && piece[0] === board.turn) {
        selectedSquare = { row, col };
        gen = new window.ChessEngine.MoveGenerator(board);
        legalMovesForSelected = gen.generateLegalMoves().filter(m => m.from.row === row && m.from.col === col);
        renderBoard();
        return;
    }

    selectedSquare = null;
    legalMovesForSelected = [];
    renderBoard();
}

/* ═══════════════════════════════════════════════════════════════
   MOVE INITIATION + EXECUTION
═══════════════════════════════════════════════════════════════ */
function initiateMove(move) {
    // Snapshot board state for classification
    const boardSnapshot = board.clone();

    // Animate first, then execute
    animateAndMove(move, () => {
        executeMove(move, boardSnapshot);
    });
}

function executeMove(move, boardSnapshot) {
    gen = new window.ChessEngine.MoveGenerator(board);
    const notation = gen.getMoveNotation(move);
    const result   = board.makeMove(move);

    if (result.captured) {
        if (result.captured[0] === 'w') capturedByBlack.push(result.captured);
        else capturedByWhite.push(result.captured);
    }
    if (move.enPassant && move.captured) {
        if (move.captured[0] === 'w') capturedByBlack.push(move.captured);
        else capturedByWhite.push(move.captured);
    }

    lastMove = move;
    selectedSquare = null;
    legalMovesForSelected = [];

    // Sounds
    gen = new window.ChessEngine.MoveGenerator(board);
    if (gen.isCheckmate() || gen.isStalemate()) {
        sound.end();
    } else if (gen.isInCheck()) {
        sound.check();
        showToast('⚠️ Check!', 'check');
    } else if (move.captured || move.enPassant) {
        sound.capture();
    } else {
        sound.move();
    }

    // Classify move (only for human player's moves in PvB)
    let classification = null;
    if (mode === 'pvb' && boardSnapshot && boardSnapshot.turn === playerColor) {
        try {
            const evalResult = window.ChessEngine.Evaluator.classifyMove(boardSnapshot, move, 3);
            classification = evalResult;
            reactToMoveQuality(evalResult);
        } catch(e) { /* don't block on eval error */ }
    }

    addNotation(notation, classification);

    // Last move display
    $lastMoveLabel.textContent = notation || '—';
    $lastMoveBadge.innerHTML = '';
    if (classification) {
        $lastMoveBadge.innerHTML = `<span class="move-badge badge-${classification.classification}">${classification.emoji} ${classification.label}</span>`;
    }

    renderBoard();
    updateCaptured();
    updateStatus();

    if (checkGameOver()) return;

    // Bot's turn
    if (mode === 'pvb' && board.turn !== playerColor && !gameOver) {
        playerMoveDelay = true;
        updateStatus();
        setTimeout(() => {
            playerMoveDelay = false;
            botPlayMove();
        }, 750);
    } else {
        // Human's turn — update teach suggestion if on
        updateTeachSuggestion();
    }
}

function reactToMoveQuality(evalResult) {
    const { classification, emoji, label } = evalResult;
    switch (classification) {
        case 'excellent':
        case 'best':
            robotSpeak('excited', `${label}! Absolutely brilliant!`);
            showToast(`${emoji} — ${label} move`, 'good');
            break;
        case 'good':
            robotSpeak('happy', `${label} move! Nice!`);
            break;
        case 'inaccuracy':
            robotSpeak('surprised', `${label} — there was something better.`);
            showToast(`${emoji} — Inaccuracy, not the best choice`, 'warn');
            break;
        case 'mistake':
            robotSpeak('sad', `That was a ${label.toLowerCase()}.`);
            showToast(`${emoji} — Mistake, consider your options`, 'warn');
            break;
        case 'blunder':
            robotSpeak('sad', `${label}! You gave up major material!`);
            showToast(`${emoji} — Blunder, big material loss`, 'blunder');
            break;
    }
}

/* ═══════════════════════════════════════════════════════════════
   NOTATION
═══════════════════════════════════════════════════════════════ */
function addNotation(notation, evalResult) {
    const cls = evalResult ? evalResult.classification : null;
    if (board.turn === 'b') {
        moveNotations.push({ num: board.fullMoveNumber, white: notation, wClass: cls, black: '', bClass: null });
    } else {
        if (moveNotations.length > 0) {
            moveNotations[moveNotations.length - 1].black  = notation;
            moveNotations[moveNotations.length - 1].bClass = cls;
        }
    }
    renderMoveList();
}

function renderMoveList() {
    $moveList.innerHTML = '';
    for (const mn of moveNotations) {
        const row = document.createElement('div');
        row.className = 'move-row';

        let whiteBadge = mn.wClass
            ? `<span class="move-badge badge-${mn.wClass}">${getBadgeEmoji(mn.wClass)}</span>`
            : '';
        let blackBadge = mn.bClass
            ? `<span class="move-badge badge-${mn.bClass}">${getBadgeEmoji(mn.bClass)}</span>`
            : '';

        row.innerHTML = `
            <span class="move-num">${mn.num}.</span>
            <span class="move-san">${mn.white}${whiteBadge}</span>
            <span class="move-san">${mn.black ? mn.black + blackBadge : ''}</span>`;
        $moveList.appendChild(row);
    }
    $moveList.scrollTop = $moveList.scrollHeight;
}

function getBadgeEmoji(cls) {
    const map = { excellent:'BRILLIANT', best:'BEST', good:'GOOD', inaccuracy:'?!', mistake:'?', blunder:'??' };
    return map[cls] || '';
}

/* ═══════════════════════════════════════════════════════════════
   GAME OVER
═══════════════════════════════════════════════════════════════ */
function checkGameOver() {
    gen = new window.ChessEngine.MoveGenerator(board);
    if (gen.isCheckmate()) {
        const winnerColor = board.turn === 'w' ? 'b' : 'w';
        const winnerName  = board.turn === 'w' ? 'Black' : 'White';
        showGameOver('Checkmate!', `${winnerName} wins by checkmate.`, '♟', winnerColor);
        return true;
    }
    if (gen.isStalemate()) {
        showGameOver('Stalemate', 'The game is a draw by stalemate.', '🤝', 'draw');
        return true;
    }
    if (board.halfMoveClock >= 100) {
        showGameOver('Draw', '50-move rule: no captures or pawn moves in 50 turns.', '🤝', 'draw');
        return true;
    }
    return false;
}

function showGameOver(title, msg, emoji, winnerColor) {
    stopClock();
    gameOver = true;
    $gameOverTitle.textContent = title;
    $gameOverMsg.textContent   = msg;
    $gameOverEmoji.textContent = emoji || '';
    $gameOverScr.classList.remove('hidden');
    $status.textContent = title;

    // Confetti + robot reaction
    if (winnerColor && winnerColor !== 'draw') {
        triggerConfetti(winnerColor);
        const playerWon = mode === 'pvb' && winnerColor === playerColor;
        robotSpeak(
            playerWon ? 'excited' : (mode === 'pvb' ? 'happy' : 'happy'),
            playerWon ? '🏆 You won! Incredible!' : (mode === 'pvb' ? 'I win! Good game! 🤖' : 'Great game! Well played!'),
            8000
        );
    } else {
        triggerConfetti('draw');
        robotSpeak('neutral', 'A draw! Well played by both! 🤝', 6000);
    }
}

/* ═══════════════════════════════════════════════════════════════
   PAWN PROMOTION
═══════════════════════════════════════════════════════════════ */
function showPromotionDialog(color) {
    const pieces = ['Q','R','B','N'];
    $promoOptions.innerHTML = '';
    for (const p of pieces) {
        const btn = document.createElement('button');
        btn.className = 'promo-btn';
        btn.innerHTML = `<span class="${color === 'w' ? 'piece-white' : 'piece-black'}">${PIECE_SYMBOLS[color + p]}</span>`;
        btn.onclick = () => {
            $promoDialog.classList.add('hidden');
            const move = {
                from: pendingPromotion.from,
                to:   pendingPromotion.to,
                promotion: p,
                captured: pendingPromotion.captured,
                enPassant: pendingPromotion.enPassant
            };
            pendingPromotion = null;
            const snap = board.clone();
            executeMove(move, snap);
        };
        $promoOptions.appendChild(btn);
    }
    $promoDialog.classList.remove('hidden');
}

/* ═══════════════════════════════════════════════════════════════
   UNDO
═══════════════════════════════════════════════════════════════ */
function undoMove() {
    if (gameOver || board.moveHistory.length === 0) return;

    if (mode === 'pvb' && board.moveHistory.length >= 2) {
        board.undoMove();
        board.undoMove();
        moveNotations.pop();
    } else {
        board.undoMove();
        if (moveNotations.length > 0) {
            const last = moveNotations[moveNotations.length - 1];
            if (last.black) { last.black = ''; last.bClass = null; }
            else moveNotations.pop();
        }
    }

    // Rebuild captured
    capturedByWhite = []; capturedByBlack = [];
    for (const h of board.moveHistory) {
        const m = h.move;
        if (m.captured) {
            if (m.captured[0] === 'w') capturedByBlack.push(m.captured);
            else capturedByWhite.push(m.captured);
        }
    }

    selectedSquare = null; legalMovesForSelected = [];
    lastMove = board.moveHistory.length > 0
        ? board.moveHistory[board.moveHistory.length - 1].move
        : null;
    teachBestMove = null;

    renderBoard(); renderMoveList(); updateCaptured(); updateStatus();
    updateTeachSuggestion();

    showToast('↩ Move undone', 'info');
}

/* ═══════════════════════════════════════════════════════════════
   DRAG & DROP (Mouse)
═══════════════════════════════════════════════════════════════ */
function onDragStart(e, row, col) {
    if (!canInteract() || !isPlayerTurn()) return;
    const piece = board.getPiece(row, col);
    if (!piece || piece[0] !== board.turn) return;

    e.preventDefault();
    isDragging = false;
    dragFrom = { row, col };

    selectedSquare = { row, col };
    gen = new window.ChessEngine.MoveGenerator(board);
    legalMovesForSelected = gen.generateLegalMoves().filter(m => m.from.row === row && m.from.col === col);
    renderBoard();

    const targetSq = getSquareEl(row, col);
    if (!targetSq) return;
    const pieceEl = targetSq.querySelector('.piece');
    if (!pieceEl) return;

    dragPiece = pieceEl;
    const rect = pieceEl.getBoundingClientRect();
    dragPiece.style.position    = 'fixed';
    dragPiece.style.zIndex      = '1000';
    dragPiece.style.pointerEvents = 'none';
    dragPiece.style.width       = rect.width + 'px';
    dragPiece.style.height      = rect.height + 'px';
    dragPiece.style.left        = (e.clientX - rect.width / 2) + 'px';
    dragPiece.style.top         = (e.clientY - rect.height / 2) + 'px';
    dragPiece.style.transition  = 'none';
    dragPiece.style.transform   = 'scale(1.18)';
    dragPiece.style.filter      = 'drop-shadow(2px 4px 8px rgba(0,0,0,0.7))';
    dragPiece.style.cursor      = 'grabbing';

    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('mouseup',   onDragEnd);
}

function onDragMove(e) {
    if (!dragPiece) return;
    isDragging = true;
    e.preventDefault();
    dragPiece.style.left = (e.clientX - parseFloat(dragPiece.style.width) / 2)  + 'px';
    dragPiece.style.top  = (e.clientY - parseFloat(dragPiece.style.height) / 2) + 'px';
    highlightDropTarget(e.clientX, e.clientY);
}

function onDragEnd(e) {
    document.removeEventListener('mousemove', onDragMove);
    document.removeEventListener('mouseup',   onDragEnd);
    if (!dragPiece || !dragFrom) { cleanupDrag(); return; }
    if (isDragging) {
        const target = getSquareAtPoint(e.clientX, e.clientY);
        if (target) {
            const move = legalMovesForSelected.find(m => m.to.row === target.row && m.to.col === target.col);
            if (move) {
                cleanupDrag();
                if (move.promotion) {
                    pendingPromotion = { from: move.from, to: move.to, captured: move.captured, enPassant: move.enPassant };
                    showPromotionDialog(board.turn);
                    return;
                }
                const snap = board.clone();
                executeMove(move, snap);
                return;
            }
        }
    }
    cleanupDrag();
}

/* ── Touch Drag ── */
function onTouchDragStart(e, row, col) {
    if (!canInteract() || !isPlayerTurn()) return;
    const piece = board.getPiece(row, col);
    if (!piece || piece[0] !== board.turn) return;

    e.preventDefault();
    const touch = e.touches[0];
    isDragging = false;
    dragFrom = { row, col };

    selectedSquare = { row, col };
    gen = new window.ChessEngine.MoveGenerator(board);
    legalMovesForSelected = gen.generateLegalMoves().filter(m => m.from.row === row && m.from.col === col);
    renderBoard();

    const targetSq = getSquareEl(row, col);
    if (!targetSq) return;
    const pieceEl = targetSq.querySelector('.piece');
    if (!pieceEl) return;

    dragPiece = pieceEl;
    const rect = pieceEl.getBoundingClientRect();
    dragPiece.style.position    = 'fixed';
    dragPiece.style.zIndex      = '1000';
    dragPiece.style.pointerEvents = 'none';
    dragPiece.style.width       = rect.width + 'px';
    dragPiece.style.height      = rect.height + 'px';
    dragPiece.style.left        = (touch.clientX - rect.width / 2) + 'px';
    dragPiece.style.top         = (touch.clientY - rect.height / 2) + 'px';
    dragPiece.style.transition  = 'none';
    dragPiece.style.transform   = 'scale(1.18)';
    dragPiece.style.filter      = 'drop-shadow(2px 4px 8px rgba(0,0,0,0.7))';

    document.addEventListener('touchmove', onTouchDragMove, { passive: false });
    document.addEventListener('touchend',  onTouchDragEnd);
}

function onTouchDragMove(e) {
    if (!dragPiece) return;
    isDragging = true;
    e.preventDefault();
    const touch = e.touches[0];
    dragPiece.style.left = (touch.clientX - parseFloat(dragPiece.style.width) / 2)  + 'px';
    dragPiece.style.top  = (touch.clientY - parseFloat(dragPiece.style.height) / 2) + 'px';
    highlightDropTarget(touch.clientX, touch.clientY);
}

function onTouchDragEnd(e) {
    document.removeEventListener('touchmove', onTouchDragMove);
    document.removeEventListener('touchend',  onTouchDragEnd);
    if (!dragPiece || !dragFrom) { cleanupDrag(); return; }
    if (isDragging) {
        const touch = e.changedTouches[0];
        const target = getSquareAtPoint(touch.clientX, touch.clientY);
        if (target) {
            const move = legalMovesForSelected.find(m => m.to.row === target.row && m.to.col === target.col);
            if (move) {
                cleanupDrag();
                if (move.promotion) {
                    pendingPromotion = { from: move.from, to: move.to, captured: move.captured, enPassant: move.enPassant };
                    showPromotionDialog(board.turn);
                    return;
                }
                const snap = board.clone();
                executeMove(move, snap);
                return;
            }
        }
    }
    cleanupDrag();
}

function highlightDropTarget(x, y) {
    $board.querySelectorAll('.square.drop-hover').forEach(s => s.classList.remove('drop-hover'));
    const target = getSquareAtPoint(x, y);
    if (target) {
        const legal = legalMovesForSelected.some(m => m.to.row === target.row && m.to.col === target.col);
        if (legal) {
            const sq = getSquareEl(target.row, target.col);
            if (sq) sq.classList.add('drop-hover');
        }
    }
}

function getSquareAtPoint(x, y) {
    if (dragPiece) dragPiece.style.display = 'none';
    const el = document.elementFromPoint(x, y);
    if (dragPiece) dragPiece.style.display = '';
    if (!el) return null;
    const sq = el.closest('.square');
    if (!sq) return null;
    return { row: parseInt(sq.dataset.row), col: parseInt(sq.dataset.col) };
}

function cleanupDrag() {
    if (dragPiece) {
        ['position','zIndex','pointerEvents','width','height','left','top',
         'transition','transform','filter','cursor','display'].forEach(p => {
            dragPiece.style[p] = '';
        });
    }
    $board.querySelectorAll('.square.drop-hover').forEach(s => s.classList.remove('drop-hover'));
    dragPiece = null; dragFrom = null; isDragging = false;
}

/* ═══════════════════════════════════════════════════════════════
   BOOTSTRAP
═══════════════════════════════════════════════════════════════ */
loadSettings();
applySettings();

})();
