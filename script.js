const wheelEl = document.getElementById('wheel');
const spinBtn = document.getElementById('spinBtn');
const betGridEl = document.getElementById('betGrid');
const balanceEl = document.getElementById('balance');
const selectedChipEl = document.getElementById('selectedChip');
const logEl = document.getElementById('log');

const chipButtons = Array.from(document.querySelectorAll('.chip'));
const outsideBetButtons = Array.from(document.querySelectorAll('.bet-cell.outside'));
const quickRedBtn = document.getElementById('quickRed');
const quickBlueBtn = document.getElementById('quickBlue');
const quickWhiteBtn = document.getElementById('quickWhite');
const repeatBetsBtn = document.getElementById('repeatBets');
const clearBetsBtn = document.getElementById('clearBets');
const add10Btn = document.getElementById('add10');
const add11Btn = document.getElementById('add11');
const toggleSoundBtn = document.getElementById('toggleSound');

// European roulette numbers clockwise starting from zero top
const WHEEL_NUMBERS = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];

const RED_NUMBERS = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
const BLUE_NUMBERS = new Set([2,4,6,8,10,11,13,15,17,20,22,24,26,28,29,31,33,35]);

let selectedChip = 1;
let balance = 10;
let bets = {}; // key -> amount; keys: number '0'..'36', 'red','blue','white','even','odd','low','high'
let lastBets = {};

// audio
let audioCtx;
let isMuted = false;
function ensureAudio() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}
function playBeep(freq = 1200, durMs = 40, type = 'square', gain = 0.02) {
  if (isMuted) return;
  ensureAudio();
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain;
  osc.connect(g).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + durMs / 1000);
}
function playWin(durMs = 500) {
  if (isMuted) return;
  ensureAudio();
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'sine';
  const startFreq = 600, endFreq = 1400;
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.linearRampToValueAtTime(endFreq, now + durMs / 1000);
  g.gain.value = 0.03;
  osc.connect(g).connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + durMs / 1000);
}

function formatCurrency(v) { return `${v.toLocaleString('ru-RU')} студак`; }

function log(message) {
  const p = document.createElement('div');
  p.textContent = `Высшая Школа Наеба — ${message}`;
  logEl.prepend(p);
}

function renderBalance() { balanceEl.textContent = formatCurrency(balance); }

function setSelectedChip(value) {
  selectedChip = value;
  selectedChipEl.textContent = `${value} студак`;
  chipButtons.forEach(btn => btn.classList.toggle('active', Number(btn.dataset.value) === value));
}

chipButtons.forEach(btn => {
  btn.addEventListener('click', () => setSelectedChip(Number(btn.dataset.value)));
});

setSelectedChip(selectedChip);
renderBalance();

function createBetCell(num) {
  const btn = document.createElement('button');
  btn.className = 'bet-cell number';
  btn.dataset.bet = String(num);
  btn.textContent = String(num);
  if (num === 0) btn.classList.add('zero');
  else if (RED_NUMBERS.has(num)) btn.classList.add('red');
  else btn.classList.add('blue');

  const amountEl = document.createElement('span');
  amountEl.className = 'amount';
  amountEl.textContent = '';
  btn.appendChild(amountEl);

  btn.addEventListener('click', () => placeBet(String(num)));
  return btn;
}

// Build number grid 0-36 in 3 rows like roulette table: 3rd, 2nd, 1st columns
function buildBetGrid() {
  betGridEl.innerHTML = '';
  // Arrange 0 separately then 3 rows of 12
  const zeroCell = createBetCell(0);
  zeroCell.style.gridColumn = 'span 2';
  betGridEl.appendChild(zeroCell);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 12; col++) {
      const number = (12 - col) * 3 - row;
      // sequence gives 36..1 across rows
      const btn = createBetCell(number);
      betGridEl.appendChild(btn);
    }
  }
}

buildBetGrid();

outsideBetButtons.forEach(btn => {
  btn.addEventListener('click', () => placeBet(btn.dataset.bet));
});

clearBetsBtn.addEventListener('click', () => {
  bets = {};
  updateBetBadges();
});

function applyDim(mode) {
  const body = document.body;
  body.classList.remove('dim-overlay', 'bright-overlay');
  if (mode === 'dim') body.classList.add('dim-overlay');
  if (mode === 'bright') body.classList.add('bright-overlay');
  saveState();
}

add10Btn.addEventListener('click', () => {
  balance += 10;
  renderBalance();
  applyDim('dim');
  log('Пополнение на 10 студаков. Интерфейс затемнён.');
  saveState();
});

add11Btn.addEventListener('click', () => {
  balance += 11;
  renderBalance();
  applyDim('bright');
  log('Пополнение на 11 студаков. Интерфейс максимально яркий.');
  saveState();
});

function placeBet(key) {
  if (balance < selectedChip) { log('Недостаточно средств для ставки.'); return; }
  if (selectedChip < 1) { log('Минимальная ставка — 1 студак.'); return; }
  const newAmount = (bets[key] || 0) + selectedChip;
  if (newAmount > 10) { log('Максимальная ставка на ячейку — 10 студаков.'); return; }
  bets[key] = newAmount;
  balance -= selectedChip;
  renderBalance();
  updateBetBadges();
}

function updateBetBadges() {
  // numbers
  document.querySelectorAll('.bet-cell.number').forEach(el => {
    const key = el.dataset.bet;
    const amount = bets[key] || 0;
    el.querySelector('.amount').textContent = amount ? formatCurrency(amount) : '';
  });
  // outside
  outsideBetButtons.forEach(el => {
    const key = el.dataset.bet;
    const amount = bets[key] || 0;
    const existing = el.querySelector('.amount');
    if (amount) {
      if (!existing) {
        const span = document.createElement('span');
        span.className = 'amount';
        span.textContent = formatCurrency(amount);
        el.appendChild(span);
      } else existing.textContent = formatCurrency(amount);
    } else if (existing) existing.remove();
  });
}

let spinning = false;

spinBtn.addEventListener('click', () => {
  if (spinning) return;
  const totalBet = Object.values(bets).reduce((a, b) => a + b, 0);
  if (totalBet === 0) { log('Сделайте ставку перед спином.'); return; }
  spinning = true;
  spinBtn.disabled = true;

  const targetIndex = Math.floor(Math.random() * WHEEL_NUMBERS.length);
  const targetNumber = WHEEL_NUMBERS[targetIndex];
  const segmentAngle = 360 / WHEEL_NUMBERS.length; // ~9.7297
  const baseRotations = 8; // full spins
  const targetAngle = 360 - (targetIndex * segmentAngle + segmentAngle / 2);
  const finalAngle = baseRotations * 360 + targetAngle + (Math.random() * 6 - 3);

  wheelEl.style.transform = `rotate(${finalAngle}deg)`;

  // simple ticking during spin
  let ticks = 0;
  const tickTimer = setInterval(() => {
    ticks += 1;
    playBeep(800 + Math.min(ticks, 10) * 20, 25, 'square', 0.01);
  }, 180);

  setTimeout(() => {
    clearInterval(tickTimer);
    const payout = settleBets(targetNumber);
    log(`Выпало: ${targetNumber}. Выигрыш: ${formatCurrency(payout)}.`);
    lastBets = { ...bets };
    bets = {};
    updateBetBadges();
    spinning = false;
    spinBtn.disabled = false;
    if (payout > 0) playWin(600);
    saveState();
  }, 5200);
});

function settleBets(number) {
  let winnings = 0;
  // straight up 35:1
  if (bets[String(number)]) winnings += bets[String(number)] * 36;

  const isRed = RED_NUMBERS.has(number);
  const isBlue = BLUE_NUMBERS.has(number);

  if (number !== 0) {
    if (bets.red && isRed) winnings += bets.red * 2;
    if (bets.blue && isBlue) winnings += bets.blue * 2;
    if (bets.even && number % 2 === 0) winnings += bets.even * 2;
    if (bets.odd && number % 2 === 1) winnings += bets.odd * 2;
    if (bets.low && number >= 1 && number <= 18) winnings += bets.low * 2;
    if (bets.high && number >= 19 && number <= 36) winnings += bets.high * 2;
  }
  // zero as white color bet
  if (bets.white && number === 0) winnings += bets.white * 36;

  balance += winnings;
  renderBalance();
  return winnings;
}

function tryBetAll(key) {
  // Convert entire balance into multiple min-sized bets up to cap 10 per cell
  if (balance < 1) { log('Недостаточно средств.'); return; }
  const perUnit = 1;
  while (balance >= perUnit) {
    const next = (bets[key] || 0) + perUnit;
    if (next > 10) break;
    bets[key] = next;
    balance -= perUnit;
  }
  renderBalance();
  updateBetBadges();
  log(`Быстрая ставка: всё на ${key}.`);
}

quickRedBtn.addEventListener('click', () => tryBetAll('red'));
quickBlueBtn.addEventListener('click', () => tryBetAll('blue'));
quickWhiteBtn.addEventListener('click', () => tryBetAll('white'));

repeatBetsBtn.addEventListener('click', () => {
  const entries = Object.entries(lastBets);
  if (!entries.length) { log('Нет прошлой ставки для повтора.'); return; }
  for (const [key, amount] of entries) {
    const current = bets[key] || 0;
    const toPlace = Math.min(10 - current, amount);
    if (toPlace <= 0) continue;
    const cost = toPlace;
    if (balance < cost) break;
    bets[key] = current + toPlace;
    balance -= cost;
  }
  renderBalance();
  updateBetBadges();
  log('Повтор прошлой ставки выполнен.');
  saveState();
});

// persistence
const STORAGE_KEY = 'vshn-roulette-state';
function saveState() {
  try {
    const state = { balance, lastBets, isMuted, overlay:
      document.body.classList.contains('bright-overlay') ? 'bright' :
      document.body.classList.contains('dim-overlay') ? 'dim' : 'none' };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    if (typeof s.balance === 'number') balance = s.balance;
    if (s.lastBets && typeof s.lastBets === 'object') lastBets = s.lastBets;
    if (typeof s.isMuted === 'boolean') isMuted = s.isMuted;
    if (s.overlay === 'dim' || s.overlay === 'bright') applyDim(s.overlay);
  } catch {}
}

loadState();
renderBalance();

// sound toggle
function renderSoundLabel() {
  toggleSoundBtn.textContent = (isMuted ? 'Включить' : 'Выключить') + ' звук — Высшая Школа Наеба';
}
renderSoundLabel();
toggleSoundBtn.addEventListener('click', () => {
  isMuted = !isMuted;
  renderSoundLabel();
  saveState();
});


