import { chromium } from 'playwright-core';
import { mkdir, readFile } from 'node:fs/promises';

const url = process.env.APP_URL || 'http://127.0.0.1:5173/';
const out = '.artifacts';
await mkdir(out, { recursive: true });
const promoLine = JSON.parse(
  await readFile(new URL('./promo-line.json', import.meta.url), 'utf8'),
);

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const report = { errors: [], external: [], checks: {}, screenshots: [] };

function attach(page, label) {
  page.on('console', (msg) => {
    if (msg.type() === 'error') report.errors.push(`[${label}] console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => report.errors.push(`[${label}] pageerror: ${err.message}`));
  page.on('requestfailed', (req) => {
    report.errors.push(`[${label}] requestfailed: ${req.url()} ${req.failure()?.errorText}`);
  });
  page.on('request', (req) => {
    const target = new URL(req.url());
    if (target.origin !== new URL(url).origin && target.protocol !== 'data:' && target.protocol !== 'blob:') {
      report.external.push(req.url());
    }
  });
}

async function openPage(viewport, label) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  attach(page, label);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

async function shot(page, name, options = {}) {
  const path = `${out}/${name}.png`;
  await page.screenshot({ path, ...options });
  report.screenshots.push(name);
}

async function revealSections(page) {
  const items = page.locator('[data-reveal]');
  const count = await items.count();
  for (let i = 0; i < count; i += 1) {
    await items.nth(i).scrollIntoViewIfNeeded();
    await page.waitForTimeout(140);
  }
  await page.waitForTimeout(850);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
}

async function overflowInfo(page) {
  return page.evaluate(() => ({
    innerWidth: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    overflowX: document.documentElement.scrollWidth > window.innerWidth,
  }));
}

async function waitFonts(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
}

function square(page, row, col) {
  return page.locator(`.g-board .g-square[data-row="${row}"][data-col="${col}"]`);
}

async function clickSquare(page, row, col) {
  await square(page, row, col).click();
  await page.waitForTimeout(120);
}

async function moveText(page) {
  return (await page.locator('.moves-count').innerText()).trim();
}

async function initialPawnCount(page) {
  return page.locator('.g-piece').count();
}

/* ------------------------------------------------------------------ */
/*  Home: desktop                                                      */
/* ------------------------------------------------------------------ */
const desktop = await openPage({ width: 1440, height: 950 }, 'home-desktop');
await desktop.waitForTimeout(1100);
await shot(desktop, 'home-1440-fold');
report.checks.homeDesktopOverflow = await overflowInfo(desktop);
report.checks.homeDesktopHero = await desktop.locator('.hero-board-wrap').boundingBox();

await revealSections(desktop);
await shot(desktop, 'home-1440-full', { fullPage: true });

await desktop.locator('#play').scrollIntoViewIfNeeded();
await desktop.waitForTimeout(500);
await shot(desktop, 'home-1440-play');

await desktop.locator('#rules').scrollIntoViewIfNeeded();
await desktop.waitForTimeout(500);
await shot(desktop, 'home-1440-rules');
report.checks.homeMotion = await desktop.evaluate(() => ({
  heroRise: getComputedStyle(document.querySelector('.hero-copy > *')).animationName,
  boardFloat: getComputedStyle(document.querySelector('.hero-board-wrap')).animationName,
  ringSpin: getComputedStyle(document.querySelector('.hero-art'), '::after').animationName,
  startSheen: getComputedStyle(document.querySelector('.start-btn'), '::after').animationName,
  revealed: document.querySelectorAll('[data-reveal].is-visible').length,
  revealTotal: document.querySelectorAll('[data-reveal]').length,
}));
await desktop.close();

/* ------------------------------------------------------------------ */
/*  Home: phones                                                       */
/* ------------------------------------------------------------------ */
for (const [w, h] of [
  [390, 844],
  [360, 640],
  [320, 568],
]) {
  const page = await openPage({ width: w, height: h }, `home-${w}`);
  await page.waitForTimeout(1100);
  await shot(page, `home-${w}-fold`);
  report.checks[`home${w}`] = {
    overflow: await overflowInfo(page),
    board: await page.locator('.hero-board-wrap').boundingBox(),
  };
  await revealSections(page);
  await shot(page, `home-${w}-full`, { fullPage: true });
  await page.close();
}

/* ------------------------------------------------------------------ */
/*  Pass & Play: desktop                                               */
/* ------------------------------------------------------------------ */
const local = await openPage({ width: 1440, height: 950 }, 'local-desktop');
await local.locator('.mode-grid .mode-card', { hasText: 'Pass & Play' }).click();
await local.locator('.name-fields input').nth(0).fill('White Test');
await local.locator('.name-fields input').nth(1).fill('Black Test');
await local.locator('.start-btn').click();
await local.waitForSelector('.g-board');
await local.waitForTimeout(350);
await shot(local, 'game-local-1440-initial');

report.checks.localStart = {
  squares: await local.locator('.g-square').count(),
  pieces: await local.locator('.g-piece').count(),
  banner: (await local.locator('.turn-banner').innerText()).trim(),
  history: await moveText(local),
  layout: await local.evaluate(() => {
    const box = (sel) => {
      const r = document.querySelector(sel).getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
    };
    return {
      viewport: [window.innerWidth, window.innerHeight],
      board: box('.g-board'),
      sidebar: box('.game-sidebar'),
      hud: box('.hud-panel'),
      bottomBar: box('.board-column > .g-board-shell + .player-bar'),
    };
  }),
  motion: await local.evaluate(() => ({
    shellAnimation: getComputedStyle(document.querySelector('.g-board-shell')).animationName,
    barAnimation: getComputedStyle(document.querySelector('.player-bar')).animationName,
    pieceTransition: getComputedStyle(document.querySelector('.g-piece')).transitionProperty,
  })),
};

await clickSquare(local, 4, 1);
await shot(local, 'game-local-1440-selected');
report.checks.localSelection = {
  selectedSquares: await local.locator('.g-square.is-selected').count(),
  liftedPieces: await local.locator('.g-piece.is-selected').count(),
  targets: await local.locator('.g-hint-cell.is-quiet, .g-hint-cell.is-capture').count(),
  landings: await local.locator('.g-hint-cell.is-landing').count(),
  tip: (await local.locator('.selection-tip').innerText()).trim(),
};

await clickSquare(local, 4, 2);
await local.waitForTimeout(700);
await shot(local, 'game-local-1440-after-move');
report.checks.localAfterMove = {
  history: await moveText(local),
  banner: (await local.locator('.turn-banner').innerText()).trim(),
  // The bottom pawn moved one column right and landed on the floor.
  targetFloor: await square(local, 7, 2).getAttribute('aria-label'),
  // Removing one pawn from column 1 drops the stack, leaving the top row empty.
  oldTop: await square(local, 0, 1).getAttribute('aria-label'),
  oldRow: await square(local, 4, 1).getAttribute('aria-label'),
  selected: await local.locator('.g-square.is-selected').count(),
  hints: await local.locator('.g-hint-cell').count(),
};

// Rules modal
await local.locator('.game-header-actions .icon-btn[aria-label="Rules and help"]').click();
await local.waitForSelector('.rules-modal');
await local.waitForTimeout(150);
await shot(local, 'game-local-1440-rules-modal');
report.checks.rulesModal = {
  cards: await local.locator('.rules-modal .rule-card').count(),
  scrollHeight: await local.locator('.rules-modal').evaluate((el) => el.scrollHeight),
};
await local.locator('.rules-modal .modal-actions .btn').click();

// Undo (Pass & Play takes back one ply)
await local.locator('.control-btn', { hasText: 'Undo' }).click();
await local.waitForTimeout(400);
report.checks.localUndo = {
  history: await moveText(local),
  restoredTop: await square(local, 0, 1).getAttribute('aria-label'),
  restoredPawn: await square(local, 4, 1).getAttribute('aria-label'),
};

// New game confirm flow
await clickSquare(local, 4, 1);
await clickSquare(local, 4, 2);
await local.waitForTimeout(500);
await local.locator('.game-header-actions .btn', { hasText: 'New game' }).click();
await local.waitForSelector('.confirm-modal');
await shot(local, 'game-local-1440-confirm-new');
await local.locator('.confirm-modal .btn', { hasText: 'Keep playing' }).click();
report.checks.confirmCancel = {
  historyStill: await moveText(local),
  modalGone: (await local.locator('.confirm-modal').count()) === 0,
};

// Resign -> game over modal
await local.locator('.control-btn', { hasText: 'Resign' }).click();
await local.waitForSelector('.confirm-modal');
await local.locator('.confirm-modal .btn-danger').click();
await local.waitForSelector('.result-modal');
await local.waitForTimeout(250);
await shot(local, 'game-local-1440-game-over');
report.checks.gameOver = {
  title: (await local.locator('.result-modal .modal-title').innerText()).trim(),
  detail: (await local.locator('.result-modal .modal-detail').innerText()).trim(),
  winnerMarks: await local.locator('.winner-mark').count(),
};
await local.locator('.result-modal .btn', { hasText: 'Play again' }).click();
await local.waitForSelector('.result-modal', { state: 'detached' });
report.checks.playAgain = {
  history: await moveText(local),
  pieces: await local.locator('.g-piece').count(),
};

// Play a short prepared line to reach a human promotion and test the picker.
const seq = promoLine.seq;
for (let i = 0; i < seq.length - 1; i += 1) {
  await clickSquare(local, seq[i].from.row, seq[i].from.col);
  await clickSquare(local, seq[i].to.row, seq[i].to.col);
  await local.waitForTimeout(80);
}
const finalMove = seq[seq.length - 1];
await clickSquare(local, finalMove.from.row, finalMove.from.col);
const promoBefore = {
  history: await moveText(local),
  targets: await local.locator('.g-hint-cell.is-promotion').count(),
};
await clickSquare(local, finalMove.to.row, finalMove.to.col);
await local.waitForSelector('.promotion-modal', { timeout: 3000 });
await local.waitForTimeout(300);
await shot(local, 'game-local-1440-promotion');
report.checks.promotionModal = {
  ...promoBefore,
  options: await local.locator('.promotion-option').evaluateAll((els) =>
    els.map((el) => el.textContent?.trim()),
  ),
  title: (await local.locator('.promotion-modal .modal-title').innerText()).trim(),
  banner: (await local.locator('.turn-banner').innerText()).trim(),
};
await local.locator('.promotion-option', { hasText: 'Knight' }).click();
await local.waitForSelector('.promotion-modal', { state: 'detached' });
await local.waitForTimeout(750);
await shot(local, 'game-local-1440-promoted');
report.checks.promotionResult = {
  history: await moveText(local),
  whiteKnights: await local.locator('.g-square[aria-label*="White knight"]').count(),
  whiteKnightsOnBoard: await local.locator('.g-square.has-piece[aria-label*="White knight"]').count(),
  modalGone: (await local.locator('.promotion-modal').count()) === 0,
  banner: (await local.locator('.turn-banner').innerText()).trim(),
};
await local.close();

/* ------------------------------------------------------------------ */
/*  vs Bot: desktop                                                    */
/* ------------------------------------------------------------------ */
const bot = await openPage({ width: 1440, height: 950 }, 'bot-desktop');
await bot.locator('.side-picker .side-option', { hasText: 'White' }).click();
await bot.locator(`.elo-preset:has-text("1600")`).click();
await bot.locator('.name-field input').fill('Tester');
report.checks.homeBotSetup = {
  summary: (await bot.locator('.start-btn-meta').innerText()).trim(),
  elo: (await bot.locator('.elo-value strong').innerText()).trim(),
};
await bot.locator('.start-btn').click();
await bot.waitForSelector('.g-board');
await bot.waitForTimeout(300);
await shot(bot, 'game-bot-1440-initial');
report.checks.botInitial = {
  bars: await bot.locator('.player-bar').evaluateAll((els) =>
    els.map((el) => ({ cls: el.className, text: el.innerText.replace(/\s+/g, ' ').trim() })),
  ),
  banner: (await bot.locator('.turn-banner').innerText()).trim(),
  header: (await bot.locator('.game-header-center').innerText()).replace(/\s+/g, ' ').trim(),
};

const botSearchStart = Date.now();
await clickSquare(bot, 4, 1);
await shot(bot, 'game-bot-1440-selected');
await clickSquare(bot, 4, 2);
await bot.waitForSelector('.turn-banner.is-thinking', { timeout: 3000 }).catch(() => {});
const thinkingBanner = (await bot.locator('.turn-banner').innerText()).trim();
const thinkingChips = await bot.locator('.player-state.is-thinking').count();
await shot(bot, 'game-bot-1440-thinking');
await bot.waitForFunction(() => document.querySelectorAll('.moves-row').length >= 1 && document.querySelector('.moves-count')?.textContent?.includes('2 moves'), null, { timeout: 15000 });
await bot.waitForTimeout(550);
const botElapsed = Date.now() - botSearchStart;
await shot(bot, 'game-bot-1440-after');
report.checks.botTurn = {
  thinkingBanner,
  thinkingChips,
  elapsedMs: botElapsed,
  history: await moveText(bot),
  moves: await bot.locator('.move-cell').evaluateAll((els) => els.map((el) => el.textContent?.trim()).filter(Boolean)),
  engineNote: (await bot.locator('.engine-note').innerText()).trim(),
  banner: (await bot.locator('.turn-banner').innerText()).trim(),
  header: (await bot.locator('.game-header-center').innerText()).replace(/\s+/g, ' ').trim(),
  capturedRows: await bot.locator('.captured-row').count(),
};

// Undo removes the human move and the bot reply as a pair.
await bot.locator('.control-btn', { hasText: 'Undo' }).click();
await bot.waitForTimeout(500);
report.checks.botUndo = {
  history: await moveText(bot),
  pieces: await initialPawnCount(bot),
  banner: (await bot.locator('.turn-banner').innerText()).trim(),
};

// Elo changes in place, and the new value drives the next search.
const slider = bot.locator('#game-elo');
await slider.evaluate((el) => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(el, '400');
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
});
await bot.waitForTimeout(250);
report.checks.botEloChange = {
  value: await slider.inputValue(),
  hudElo: (await bot.locator('.elo-value strong').innerText()).trim(),
  header: (await bot.locator('.game-header-center').innerText()).replace(/\s+/g, ' ').trim(),
};
await clickSquare(bot, 4, 1);
await clickSquare(bot, 4, 2);
await bot.waitForFunction(() => document.querySelector('.moves-count')?.textContent?.includes('2 moves'), null, { timeout: 15000 });
await bot.waitForTimeout(450);
report.checks.botElo400 = {
  history: await moveText(bot),
  engineNote: (await bot.locator('.engine-note').innerText()).trim(),
  banner: (await bot.locator('.turn-banner').innerText()).trim(),
};
await shot(bot, 'game-bot-1440-elo400');

// Switch mode from the in-game HUD: confirm resets the board.
await bot.locator('.segmented button', { hasText: 'Pass & Play' }).click();
await bot.waitForSelector('.confirm-modal');
report.checks.modeSwitchConfirm = {
  title: (await bot.locator('.confirm-modal .modal-title').innerText()).trim(),
};
await bot.locator('.confirm-modal .btn', { hasText: 'Keep playing' }).click();

// Change sides in place: pick Black as human, bot takes White and opens.
await bot.locator('.segmented-3 button', { hasText: 'Black' }).click();
await bot.waitForSelector('.confirm-modal');
report.checks.sideSwitchConfirm = {
  title: (await bot.locator('.confirm-modal .modal-title').innerText()).trim(),
  detail: (await bot.locator('.confirm-modal .modal-detail').innerText()).trim(),
};
await bot.locator('.confirm-modal .btn-primary').click();
await bot.waitForFunction(
  () => document.querySelector('.moves-count')?.textContent?.includes('1 move'),
  null,
  { timeout: 15000 },
);
await bot.waitForTimeout(600);
await shot(bot, 'game-bot-1440-human-black');
report.checks.botAsWhite = {
  history: await moveText(bot),
  bars: await bot.locator('.player-bar').evaluateAll((els) =>
    els.map((el) => ({ cls: el.className, text: el.innerText.replace(/\s+/g, ' ').trim() })),
  ),
  banner: (await bot.locator('.turn-banner').innerText()).trim(),
  moves: await bot.locator('.move-cell').evaluateAll((els) => els.map((el) => el.textContent?.trim()).filter(Boolean)),
  engineNote: (await bot.locator('.engine-note').innerText()).trim(),
};
await bot.close();

/* ------------------------------------------------------------------ */
/*  Mobile game: Pass & Play + Bot at 390x844 and 360x640              */
/* ------------------------------------------------------------------ */
for (const [w, h] of [
  [390, 844],
  [360, 640],
]) {
  const page = await openPage({ width: w, height: h }, `mobile-${w}`);
  await page.locator('.mode-grid .mode-card', { hasText: 'Pass & Play' }).click();
  await page.locator('.start-btn').click();
  await page.waitForSelector('.g-board');
  await page.waitForTimeout(450);
  await shot(page, `game-local-${w}`, { fullPage: false });
  await shot(page, `game-local-${w}-full`, { fullPage: true });

  const layout = await page.evaluate(() => {
    const board = document.querySelector('.g-board');
    const shell = document.querySelector('.g-board-shell');
    const top = document.querySelector('.player-bar');
    const bottom = document.querySelectorAll('.player-bar')[1];
    const rect = (el) => {
      const r = el.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
    };
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      board: rect(board),
      shell: rect(shell),
      topBar: rect(top),
      bottomBar: rect(bottom),
      squareSize: board.getBoundingClientRect().width / 8,
    };
  });

  // Orientation checks: White back rank on the left, floor at the bottom, never flipped.
  const orientation = {
    whiteKing: await square(page, 4, 0).boundingBox(),
    blackKing: await square(page, 4, 7).boundingBox(),
    topLeft: await square(page, 0, 0).boundingBox(),
    bottomLeft: await square(page, 7, 0).boundingBox(),
    darkSquares: await page.locator('.g-square.dark').count(),
    lightSquares: await page.locator('.g-square.light').count(),
  };

  await clickSquare(page, 7, 1);
  const selectedInfo = {
    selected: await page.locator('.g-square.is-selected').count(),
    lifted: await page.locator('.g-piece.is-selected').count(),
    targets: await page.locator('.g-hint-cell.is-quiet, .g-hint-cell.is-capture').count(),
    landings: await page.locator('.g-hint-cell.is-landing').count(),
  };
  await shot(page, `game-local-${w}-selected`);
  await clickSquare(page, 7, 2);
  await page.waitForTimeout(700);
  await shot(page, `game-local-${w}-after`);
  const afterMove = {
    history: await moveText(page),
    floorPawn: await square(page, 7, 2).getAttribute('aria-label'),
    oldTop: await square(page, 0, 1).getAttribute('aria-label'),
    boardFloor: await page.locator('.g-piece').evaluateAll((els) => {
      // lowest piece visual bottom vs board bottom
      return Math.round(Math.max(...els.map((el) => el.getBoundingClientRect().bottom)));
    }),
  };

  report.checks[`mobileLocal${w}`] = { layout, orientation, selectedInfo, afterMove };
  await page.close();
}

// Bot on mobile 390x844
{
  const page = await openPage({ width: 390, height: 844 }, 'mobile-bot-390');
  await page.locator('.side-picker .side-option', { hasText: 'White' }).click();
  await page.locator('.elo-preset:has-text("400")').click();
  await page.locator('.start-btn').click();
  await page.waitForSelector('.g-board');
  await page.waitForTimeout(400);
  await shot(page, 'game-bot-390-initial');
  await clickSquare(page, 7, 1);
  await clickSquare(page, 7, 2);
  await page.waitForFunction(() => document.querySelector('.moves-count')?.textContent?.includes('2 moves'), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await shot(page, 'game-bot-390-after');
  report.checks.mobileBot390 = {
    overflow: await overflowInfo(page),
    history: await moveText(page),
    moves: await page.locator('.move-cell').evaluateAll((els) => els.map((el) => el.textContent?.trim()).filter(Boolean)),
    engineNote: (await page.locator('.engine-note').innerText()).trim(),
    thinkingChip: await page.locator('.player-state.is-thinking').count(),
  };
  await page.close();
}

/* ------------------------------------------------------------------ */
/*  Copy scan                                                          */
/* ------------------------------------------------------------------ */
{
  const page = await openPage({ width: 1280, height: 800 }, 'copy-scan');
  const text = (await page.locator('body').innerText()).toLowerCase();
  const html = (await page.content()).toLowerCase();
  const banned = ['stockfish', 'fairy-stockfish', 'chess.js', 'web socket', 'websocket', 'online multiplayer', 'server'];
  report.checks.bannedCopy = banned.filter((word) => text.includes(word) || html.includes(word));
  await page.close();
}

console.log(JSON.stringify(report, null, 2));
await browser.close();
