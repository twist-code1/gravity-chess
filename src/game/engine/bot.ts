import {
  BOARD_SIZE,
  PIECE_VALUES,
  findKing,
  generateLegalMoves,
  generatePseudoMoves,
  isKingInCheck,
  isSquareAttacked,
  makeMove,
  otherColor,
} from '../rules';
import { clampElo } from '../format';
import type { Board, Move, PieceType, PlayerColor, Position } from '../types';

/** AI search and simulation always auto-promote to Queen. */
function searchLegalMoves(position: Position): Move[] {
  return generateLegalMoves(position, { queenOnlyPromotions: true });
}

export const MATE_SCORE = 100_000;

export interface BotProfile {
  elo: number;
  maxDepth: number;
  timeMs: number;
  qDepth: number;
  topN: number;
  /** Softmax temperature in centipawns. */
  temperature: number;
  blunderChance: number;
  /** Random noise added to root scores (centipawns). */
  noise: number;
}

export interface BotChoice {
  move: Move;
  depth: number;
  score: number;
  nodes: number;
  elapsedMs: number;
  profile: BotProfile;
}

interface RootResult {
  move: Move;
  score: number;
}

interface SearchContext {
  start: number;
  deadline: number;
  nodes: number;
  aborted: boolean;
  qDepth: number;
  exactRoot: boolean;
  killers: Array<Array<string | undefined>>;
  history: Map<string, number>;
}

const INF = 1_000_000;
const NODE_TIME_MASK = 127;

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * Smooth Elo -> engine strength mapping.
 * Low: shallow, noisy, weighted random top-N.
 * Mid: depth 2-3, small noise and small blunder chance.
 * High: depth 4-6 iterative deepening within a 600-1200 ms budget, no blunders.
 */
export function getBotProfile(eloInput: number): BotProfile {
  const elo = clampElo(eloInput);

  if (elo <= 900) {
    const t = (elo - 400) / 500;
    return {
      elo,
      maxDepth: elo <= 500 ? 1 : 2,
      timeMs: Math.round(110 + t * 230),
      qDepth: elo <= 700 ? 1 : 2,
      topN: Math.round(12 - t * 6),
      temperature: Math.round(170 - t * 100),
      blunderChance: Number((0.32 - t * 0.2).toFixed(3)),
      noise: Math.round(60 - t * 35),
    };
  }

  if (elo <= 1500) {
    const t = (elo - 1000) / 500;
    return {
      elo,
      maxDepth: elo <= 1100 ? 2 : 3,
      timeMs: Math.round(320 + t * 330),
      qDepth: 3,
      topN: Math.round(4 - t * 2),
      temperature: Math.round(44 - t * 32),
      blunderChance: Number((0.05 - t * 0.044).toFixed(4)),
      noise: Math.round(24 - t * 14),
    };
  }

  const highIndex = Math.min(4, Math.max(0, (elo - 1600) / 100));
  return {
    elo,
    maxDepth: elo <= 1700 ? 4 : elo <= 1900 ? 5 : 6,
    timeMs: Math.round(600 + highIndex * 120),
    qDepth: 4,
    topN: 1,
    temperature: 1,
    blunderChance: 0,
    noise: 0,
  };
}

const PAWN_ADVANCE_BONUS = [0, 8, 16, 28, 42, 60];

const CENTER_BONUS: Record<PieceType, number> = {
  p: 4,
  n: 14,
  b: 8,
  r: 4,
  q: 6,
  k: 0,
};

function isCentralSquare(row: number, col: number): boolean {
  return (row === 3 || row === 4) && (col === 3 || col === 4);
}

function centerWeight(row: number, col: number): number {
  const rowWeight = row === 3 || row === 4 ? 1 : row === 2 || row === 5 ? 0.45 : 0;
  const colWeight = col === 3 || col === 4 ? 1 : col === 2 || col === 5 ? 0.45 : 0;
  return (rowWeight + colWeight) / 2;
}

function pawnAdvance(col: number, color: PlayerColor): number {
  const advance = color === 'w' ? col - 1 : 6 - col;
  return Math.max(0, Math.min(5, advance));
}

/**
 * Danger to one king on a post-gravity board. Higher means less safe.
 * Looks at nearby enemy pieces, direct check and how much cover the king has.
 */
function kingDanger(board: Board, color: PlayerColor): number {
  const king = findKing(board, color);
  if (!king) return 0;

  const enemy = otherColor(color);
  let danger = 0;

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = board[row][col];
      if (!piece || piece.color !== enemy || piece.type === 'k') continue;
      const distance = Math.max(Math.abs(row - king.row), Math.abs(col - king.col));
      if (distance > 2) continue;

      const weight: Record<PieceType, number> = {
        p: 7,
        n: 15,
        b: 11,
        r: 14,
        q: 24,
        k: 0,
      };
      danger += weight[piece.type] * (distance === 1 ? 1 : 0.5);
    }
  }

  if (isSquareAttacked(board, king.row, king.col, enemy)) {
    danger += 42;
  }

  let cover = 0;
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = king.row + dr;
      const c = king.col + dc;
      if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) continue;
      const piece = board[r][c];
      if (piece && piece.color === color) cover += 1;
    }
  }
  if (cover === 0) danger += 16;
  else if (cover === 1) danger += 7;

  return danger;
}

/** Static evaluation in centipawns, from the side-to-move point of view. */
export function evaluatePosition(position: Position): number {
  const { board } = position;
  let score = 0;

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = board[row][col];
      if (!piece) continue;
      const sign = piece.color === 'w' ? 1 : -1;

      score += sign * PIECE_VALUES[piece.type];

      if (piece.type === 'p') {
        score += sign * PAWN_ADVANCE_BONUS[pawnAdvance(col, piece.color)];
      }

      if (piece.type !== 'k') {
        score += sign * CENTER_BONUS[piece.type] * centerWeight(row, col);
      }
    }
  }

  // Mobility and central control, measured on the post-gravity board.
  const whiteMoves = generatePseudoMoves(board, 'w');
  const blackMoves = generatePseudoMoves(board, 'b');
  score += (whiteMoves.length - blackMoves.length) * 2;

  let whiteCenter = 0;
  for (const move of whiteMoves) {
    if (isCentralSquare(move.to.row, move.to.col)) whiteCenter += 1;
  }
  let blackCenter = 0;
  for (const move of blackMoves) {
    if (isCentralSquare(move.to.row, move.to.col)) blackCenter += 1;
  }
  score += (whiteCenter - blackCenter) * 4;

  // King safety (penalizes an exposed king and attackers close to it).
  score += kingDanger(board, 'b') - kingDanger(board, 'w');

  return position.turn === 'w' ? Math.round(score) : Math.round(-score);
}

function moveOrderKey(move: Move): string {
  return `${move.from.row},${move.from.col}-${move.to.row},${move.to.col}${
    move.promotion ?? ''
  }`;
}

function orderMoves(moves: Move[], ctx: SearchContext, ply: number): Move[] {
  const killers = ctx.killers[ply] ?? [];

  return moves
    .map((move) => {
      let score = 0;
      if (move.captured) {
        score += 10_000 + PIECE_VALUES[move.captured] * 10 - Math.floor(PIECE_VALUES[move.piece] / 10);
      }
      if (move.promotion) {
        score += 8_000 + PIECE_VALUES[move.promotion];
      }
      if (move.givesCheck) score += 2_000;

      const key = moveOrderKey(move);
      if (killers[0] === key) score += 900;
      else if (killers[1] === key) score += 600;
      score += Math.min(400, ctx.history.get(key) ?? 0);
      return { move, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.move);
}

function rememberQuietCutoff(move: Move, ctx: SearchContext, ply: number, depth: number) {
  if (move.captured || move.promotion) return;
  const key = moveOrderKey(move);
  const killers = ctx.killers[ply] ?? [];
  if (killers[0] !== key) {
    ctx.killers[ply] = [key, killers[0]];
  }
  ctx.history.set(key, Math.min(500, (ctx.history.get(key) ?? 0) + depth * 12));
}

function checkTime(ctx: SearchContext): boolean {
  if (ctx.aborted) return true;
  if ((ctx.nodes & NODE_TIME_MASK) === 0 && now() >= ctx.deadline) {
    ctx.aborted = true;
    return true;
  }
  return false;
}

/** Lightweight quiescence search: captures/promotions, plus all evasions in check. */
function quiescence(
  position: Position,
  alpha: number,
  beta: number,
  qDepth: number,
  ply: number,
  ctx: SearchContext,
): number {
  ctx.nodes += 1;
  if (checkTime(ctx)) return 0;

  const inCheck = isKingInCheck(position.board, position.turn);
  const legal = searchLegalMoves(position);

  if (legal.length === 0) {
    return inCheck ? -MATE_SCORE + ply : 0;
  }

  if (inCheck) {
    if (qDepth <= 0) return evaluatePosition(position);
    const ordered = orderMoves(legal, ctx, ply);
    let best = -INF;
    for (const move of ordered) {
      const child = makeMove(position, move);
      const score = -quiescence(child, -beta, -alpha, qDepth - 1, ply + 1, ctx);
      if (ctx.aborted) return 0;
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  const standPat = evaluatePosition(position);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (qDepth <= 0) return alpha;

  const tactical = legal.filter((move) => move.captured || move.promotion);
  if (tactical.length === 0) return alpha;

  const ordered = orderMoves(tactical, ctx, ply);
  for (const move of ordered) {
    const child = makeMove(position, move);
    const score = -quiescence(child, -beta, -alpha, qDepth - 1, ply + 1, ctx);
    if (ctx.aborted) return 0;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  position: Position,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  ctx: SearchContext,
): number {
  ctx.nodes += 1;
  if (checkTime(ctx)) return 0;

  if (depth <= 0) {
    return quiescence(position, alpha, beta, ctx.qDepth, ply, ctx);
  }

  const legal = searchLegalMoves(position);
  if (legal.length === 0) {
    return isKingInCheck(position.board, position.turn) ? -MATE_SCORE + ply : 0;
  }

  const ordered = orderMoves(legal, ctx, ply);
  let best = -INF;

  for (const move of ordered) {
    const child = makeMove(position, move);
    const score = -negamax(child, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (ctx.aborted) return 0;

    if (score > best) best = score;
    if (score > alpha) alpha = score;

    if (alpha >= beta) {
      rememberQuietCutoff(move, ctx, ply, depth);
      break;
    }
  }

  return best;
}

/**
 * Search all root moves at one depth. With exactRoot every move gets a full
 * window so scores can be sorted for Elo-based weighted selection. At high
 * Elo a shared alpha window is faster and only the best move is needed.
 */
function searchRoot(
  position: Position,
  rootMoves: Move[],
  depth: number,
  ctx: SearchContext,
): RootResult[] {
  const results: RootResult[] = [];
  let alpha = -INF;

  for (const move of rootMoves) {
    const child = makeMove(position, move);
    let score: number;

    if (ctx.exactRoot) {
      score = -negamax(child, depth - 1, -INF, INF, 1, ctx);
    } else {
      score = -negamax(child, depth - 1, -INF, -alpha, 1, ctx);
    }

    if (ctx.aborted) return results;
    results.push({ move, score });
    if (score > alpha) alpha = score;
  }

  return results;
}

function softmaxPick(results: RootResult[], profile: BotProfile): RootResult {
  if (results.length === 1) return results[0];
  const best = results[0].score;
  const temperature = Math.max(1, profile.temperature);
  const weights = results.map((result) =>
    Math.exp(Math.max(-60, (result.score - best) / temperature)),
  );
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < results.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return results[i];
  }
  return results[0];
}

function selectRootMove(results: RootResult[], profile: BotProfile): RootResult {
  const sorted = [...results].sort((a, b) => b.score - a.score);
  if (sorted.length === 1) return sorted[0];

  if (profile.topN <= 1 || profile.temperature <= 1) {
    return sorted[0];
  }

  let pool = sorted.slice(0, Math.min(profile.topN, sorted.length));

  // A deliberate occasional slip: skip the best move and choose from the rest
  // of the top-N pool using the same softmax.
  if (pool.length > 1 && Math.random() < profile.blunderChance) {
    pool = pool.slice(1);
  }

  return softmaxPick(pool, profile);
}

/**
 * Pick a move for the bot. Pure and synchronous, so the worker can call it and
 * tests can use it directly. The time cap is enforced inside the search.
 */
export function chooseBotMove(position: Position, eloInput: number): BotChoice | null {
  const profile = getBotProfile(eloInput);
  const legal = searchLegalMoves(position);
  if (legal.length === 0) return null;
  if (legal.length === 1) {
    return {
      move: legal[0],
      depth: 1,
      score: 0,
      nodes: 1,
      elapsedMs: 0,
      profile,
    };
  }

  const start = now();
  const ctx: SearchContext = {
    start,
    deadline: start + profile.timeMs,
    nodes: 0,
    aborted: false,
    qDepth: profile.qDepth,
    exactRoot: profile.topN > 1 || profile.noise > 0 || profile.blunderChance > 0,
    killers: Array.from({ length: 32 }, () => []),
    history: new Map(),
  };

  const orderedRoot = orderMoves(legal, ctx, 0);
  let completed: RootResult[] | null = null;
  let reachedDepth = 0;

  for (let depth = 1; depth <= profile.maxDepth; depth += 1) {
    const iteration = searchRoot(position, orderedRoot, depth, ctx);
    if (ctx.aborted) break;

    completed = iteration;
    reachedDepth = depth;

    const best = Math.max(...iteration.map((item) => item.score));
    if (best >= MATE_SCORE - 1000) break;
    if (now() >= ctx.deadline) break;
  }

  // Safety net if the timer ran out during the first iteration: use a quick
  // one-ply static score for every root move instead of returning nothing.
  if (!completed) {
    completed = orderedRoot.map((move) => ({
      move,
      score: -evaluatePosition(makeMove(position, move)),
    }));
    reachedDepth = 0;
  }

  // Add small score noise for lower/mid Elo. Never disturb a proven mate.
  const noisy: RootResult[] =
    profile.noise > 0
      ? completed.map((item) => ({
          ...item,
          score:
            Math.abs(item.score) >= MATE_SCORE - 1000
              ? item.score
              : item.score + (Math.random() * 2 - 1) * profile.noise,
        }))
      : completed;

  const chosen = selectRootMove(noisy, profile);

  return {
    move: chosen.move,
    depth: reachedDepth,
    score: Math.round(chosen.score),
    nodes: ctx.nodes,
    elapsedMs: Math.round(now() - start),
    profile,
  };
}
