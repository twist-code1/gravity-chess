import { describe, expect, it } from 'vitest';
import { chooseBotMove, getBotProfile } from './bot';
import { createInitialPosition, generateLegalMoves } from '../rules';
import type { Board, Piece, PieceType, PlayerColor, Position } from '../types';

let id = 1;

function boardWith(
  pieces: Array<[row: number, col: number, color: PlayerColor, type: PieceType]>,
): Board {
  const board: Board = Array.from({ length: 8 }, () => Array<Piece | null>(8).fill(null));
  for (const [row, col, color, type] of pieces) {
    board[row][col] = { id: id++, color, type };
  }
  return board;
}

describe('Elo strength mapping', () => {
  it('maps low, mid and high Elo to clearly different search profiles', () => {
    const beginner = getBotProfile(400);
    const casual = getBotProfile(800);
    const mid = getBotProfile(1200);
    const strong = getBotProfile(1600);
    const master = getBotProfile(2000);

    expect(beginner.maxDepth).toBeLessThanOrEqual(1);
    expect(beginner.topN).toBeGreaterThanOrEqual(8);
    expect(beginner.temperature).toBeGreaterThan(100);
    expect(beginner.blunderChance).toBeGreaterThan(0.2);

    expect(casual.maxDepth).toBe(2);
    expect(mid.maxDepth).toBe(3);
    expect(mid.topN).toBeLessThan(beginner.topN);
    expect(mid.temperature).toBeLessThan(beginner.temperature);

    expect(strong.maxDepth).toBeGreaterThanOrEqual(4);
    expect(strong.topN).toBe(1);
    expect(strong.blunderChance).toBe(0);
    expect(strong.noise).toBe(0);

    expect(master.maxDepth).toBeGreaterThan(strong.maxDepth);
    expect(master.timeMs).toBeGreaterThanOrEqual(600);
    expect(master.timeMs).toBeLessThanOrEqual(1200);
  });

  it('clamps and rounds Elo to the 400-2000 / 100 range', () => {
    expect(getBotProfile(100).elo).toBe(400);
    expect(getBotProfile(2600).elo).toBe(2000);
    expect(getBotProfile(1234).elo).toBe(1200);
  });
});

describe('offline bot search', () => {
  it('returns a legal move for all Elo levels and respects the search budget', () => {
    for (const elo of [400, 800, 1200, 1600, 2000]) {
      const start = createInitialPosition();
      const choice = chooseBotMove(start, elo);
      expect(choice).not.toBeNull();

      const legal = generateLegalMoves(start, { queenOnlyPromotions: true }).filter(
        (item) =>
          item.from.row === choice!.move.from.row &&
          item.from.col === choice!.move.from.col &&
          item.to.row === choice!.move.to.row &&
          item.to.col === choice!.move.to.col,
      );
      expect(legal.length).toBeGreaterThan(0);
      expect(choice!.depth).toBeGreaterThanOrEqual(1);
      expect(choice!.elapsedMs).toBeLessThan(2500);
    }
  }, 20_000);

  it('auto-promotes to a queen in search and prefers a free queen capture at high Elo', () => {
    const position: Position = {
      board: boardWith([
        [7, 0, 'w', 'k'],
        [0, 7, 'b', 'k'],
        [4, 4, 'w', 'r'],
        [4, 7, 'b', 'q'],
      ]),
      turn: 'w',
    };

    const choice = chooseBotMove(position, 2000);
    expect(choice).not.toBeNull();
    expect(choice!.move.from).toMatchObject({ row: 4, col: 4 });
    expect(choice!.move.to).toMatchObject({ row: 4, col: 7 });
    expect(choice!.move.captured).toBe('q');
    if (choice!.move.promotion) expect(choice!.move.promotion).toBe('q');
  }, 20_000);

  it('never returns an underpromotion for the bot', () => {
    const promotionPosition: Position = {
      board: boardWith([
        [7, 0, 'w', 'k'],
        [7, 4, 'b', 'k'],
        [7, 6, 'w', 'p'],
      ]),
      turn: 'w',
    };

    for (const elo of [400, 1200, 2000]) {
      const choice = chooseBotMove(promotionPosition, elo);
      expect(choice).not.toBeNull();
      if (choice!.move.promotion) {
        expect(choice!.move.promotion).toBe('q');
      }
    }
  }, 20_000);
});
