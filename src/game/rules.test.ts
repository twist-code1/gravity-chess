import { describe, expect, it } from 'vitest';
import {
  applyGravity,
  createInitialPosition,
  generateLegalMoves,
  getLandingSquare,
  getSnapshot,
  isInsufficientMaterial,
  isKingInCheck,
  makeBoardAfterMove,
  makeMove,
  positionKey,
} from './rules';
import type { Board, Coord, Move, Piece, PieceType, PlayerColor, Position } from './types';

let nextId = 1;

function emptyBoard(): Board {
  return Array.from({ length: 8 }, () => Array<Piece | null>(8).fill(null));
}

function put(
  board: Board,
  row: number,
  col: number,
  color: PlayerColor,
  type: PieceType,
): Piece {
  const piece: Piece = { id: nextId++, color, type };
  board[row][col] = piece;
  return piece;
}

function positionOf(board: Board, turn: PlayerColor): Position {
  return { board, turn };
}

function coord(row: number, col: number): Coord {
  return { row, col };
}

function move(from: Coord, to: Coord, overrides: Partial<Move> = {}): Move {
  const piece = overrides.piece ?? 'p';
  return {
    from,
    to,
    piece,
    color: overrides.color ?? 'w',
    ...overrides,
  };
}

describe('starting position', () => {
  it('builds the side-view setup: White left, Black right, pawns in columns 1 and 6', () => {
    const { board, turn } = createInitialPosition();
    expect(turn).toBe('w');

    const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let row = 0; row < 8; row += 1) {
      expect(board[row][0]).toMatchObject({ color: 'w', type: back[row] });
      expect(board[row][1]).toMatchObject({ color: 'w', type: 'p' });
      expect(board[row][6]).toMatchObject({ color: 'b', type: 'p' });
      expect(board[row][7]).toMatchObject({ color: 'b', type: back[row] });
      for (let col = 2; col <= 5; col += 1) {
        expect(board[row][col]).toBeNull();
      }
    }
  });

  it('has 32 unique piece ids and a symmetric legal move count', () => {
    const start = createInitialPosition();
    const ids = new Set<number>();
    for (const row of start.board) {
      for (const cell of row) {
        if (cell) ids.add(cell.id);
      }
    }
    expect(ids.size).toBe(32);

    const whiteMoves = generateLegalMoves(start);
    const blackMoves = generateLegalMoves({ board: start.board, turn: 'b' });
    expect(whiteMoves.length).toBeGreaterThan(0);
    expect(whiteMoves.length).toBe(blackMoves.length);
  });
});

describe('applyGravity', () => {
  it('compresses every column toward the floor and keeps bottom-to-top order', () => {
    const board = emptyBoard();
    const top = put(board, 0, 3, 'w', 'r');
    const middle = put(board, 2, 3, 'b', 'n');
    const aboveBottom = put(board, 4, 3, 'w', 'q');
    const bottom = put(board, 5, 3, 'w', 'p');
    put(board, 1, 5, 'b', 'b');

    applyGravity(board);

    expect(board[7][3]?.id).toBe(bottom.id);
    expect(board[6][3]?.id).toBe(aboveBottom.id);
    expect(board[5][3]?.id).toBe(middle.id);
    expect(board[4][3]?.id).toBe(top.id);
    for (let row = 0; row <= 3; row += 1) {
      expect(board[row][3]).toBeNull();
    }
    expect(board[7][5]?.type).toBe('b');
    expect(board[6][5]).toBeNull();
  });

  it('is stable when applied again', () => {
    const board = emptyBoard();
    put(board, 0, 0, 'w', 'r');
    put(board, 3, 0, 'b', 'p');
    put(board, 7, 7, 'w', 'k');
    applyGravity(board);
    const snapshot = board.map((row) => row.map((cell) => cell?.id ?? null));
    applyGravity(board);
    expect(board.map((row) => row.map((cell) => cell?.id ?? null))).toEqual(snapshot);
  });
});

describe('sideways pawns', () => {
  it('White steps right, double-steps from col 1, and captures diagonally forward', () => {
    const board = emptyBoard();
    put(board, 7, 0, 'w', 'k');
    put(board, 0, 7, 'b', 'k');
    put(board, 4, 1, 'w', 'p');
    put(board, 3, 2, 'b', 'p');
    put(board, 5, 2, 'b', 'p');

    const moves = generateLegalMoves(positionOf(board, 'w')).filter(
      (item) => item.from.row === 4 && item.from.col === 1,
    );

    expect(moves.map((item) => `${item.to.row},${item.to.col}`).sort()).toEqual(
      ['3,2', '4,2', '4,3', '5,2'].sort(),
    );
    // No vertical pawn movement.
    expect(moves.some((item) => item.to.col === 1)).toBe(false);
    expect(moves.find((item) => item.to.row === 3 && item.to.col === 2)?.captured).toBe('p');
    expect(moves.find((item) => item.to.row === 5 && item.to.col === 2)?.captured).toBe('p');
  });

  it('Black steps left, double-steps from col 6, and captures diagonally forward', () => {
    const board = emptyBoard();
    put(board, 7, 0, 'w', 'k');
    put(board, 0, 7, 'b', 'k');
    put(board, 4, 6, 'b', 'p');
    put(board, 3, 5, 'w', 'p');
    put(board, 5, 5, 'w', 'p');

    const moves = generateLegalMoves(positionOf(board, 'b')).filter(
      (item) => item.from.row === 4 && item.from.col === 6,
    );

    expect(moves.map((item) => `${item.to.row},${item.to.col}`).sort()).toEqual(
      ['3,5', '4,4', '4,5', '5,5'].sort(),
    );
    expect(moves.some((item) => item.to.col === 6)).toBe(false);
  });

  it('does not allow a double-step when either square is blocked', () => {
    const board = emptyBoard();
    put(board, 7, 0, 'w', 'k');
    put(board, 0, 7, 'b', 'k');
    put(board, 4, 1, 'w', 'p');
    put(board, 4, 2, 'b', 'n');

    const moves = generateLegalMoves(positionOf(board, 'w')).filter(
      (item) => item.from.row === 4 && item.from.col === 1,
    );
    expect(moves).toHaveLength(0);
  });
});

describe('gravity after a move', () => {
  it('pulls the whole stack down when the bottom piece moves away', () => {
    const board = emptyBoard();
    put(board, 7, 0, 'w', 'k');
    put(board, 0, 7, 'b', 'k');
    const bottomPawn = put(board, 7, 2, 'w', 'p');
    const middleRook = put(board, 6, 2, 'w', 'r');
    const topKnight = put(board, 5, 2, 'w', 'n');

    const baseMove = move(coord(7, 2), coord(7, 3), { piece: 'p' });
    expect(getLandingSquare(board, baseMove)).toEqual(coord(7, 3));

    const next = makeMove(positionOf(board, 'w'), baseMove);
    expect(next.board[7][2]?.id).toBe(middleRook.id);
    expect(next.board[6][2]?.id).toBe(topKnight.id);
    expect(next.board[5][2]).toBeNull();
    expect(next.board[7][3]?.id).toBe(bottomPawn.id);
    expect(next.turn).toBe('b');
  });

  it('uses the post-gravity landing row for a piece that falls into a new column', () => {
    const board = emptyBoard();
    put(board, 7, 0, 'w', 'k');
    put(board, 0, 7, 'b', 'k');
    put(board, 6, 4, 'w', 'r');
    put(board, 7, 6, 'b', 'p');
    put(board, 6, 6, 'b', 'p');

    const rookMove = move(coord(6, 4), coord(5, 6), {
      piece: 'r',
      color: 'w',
      captured: 'p',
      capturedId: board[5][6]?.id,
    });
    // Target (5,6) is empty, column 6 has 2 pieces, so the rook lands on row 7 - 2 = 5.
    expect(getLandingSquare(board, rookMove)).toEqual(coord(5, 6));

    const captureMove = move(coord(6, 4), coord(7, 6), {
      piece: 'r',
      color: 'w',
      captured: 'p',
      capturedId: board[7][6]?.id,
    });
    // Capturing the bottom pawn leaves 1 other piece, so the rook lands on row 6.
    expect(getLandingSquare(board, captureMove)).toEqual(coord(6, 6));
  });
});

describe('king safety after gravity', () => {
  it('rejects a move that uncovers a rook check only after gravity', () => {
    const board = emptyBoard();
    put(board, 4, 2, 'w', 'k');
    put(board, 2, 2, 'w', 'r');
    put(board, 0, 2, 'b', 'r');
    put(board, 0, 7, 'b', 'k');

    const position = positionOf(board, 'w');
    expect(isKingInCheck(board, 'w')).toBe(false);

    const candidate = move(coord(2, 2), coord(2, 3), { piece: 'r', color: 'w' });
    const afterBoard = makeBoardAfterMove(board, candidate);

    // After gravity the white king and black rook share column 2: rook on row 6 checks king on row 7.
    expect(afterBoard[7][2]).toMatchObject({ color: 'w', type: 'k' });
    expect(afterBoard[6][2]).toMatchObject({ color: 'b', type: 'r' });
    expect(isKingInCheck(afterBoard, 'w')).toBe(true);

    const legal = generateLegalMoves(position);
    expect(
      legal.some(
        (item) =>
          item.from.row === 2 &&
          item.from.col === 2 &&
          item.to.row === 2 &&
          item.to.col === 3,
      ),
    ).toBe(false);
  });

  it('allows a move only when the king is safe after the fall', () => {
    const board = emptyBoard();
    put(board, 7, 0, 'w', 'k');
    put(board, 0, 7, 'b', 'k');
    put(board, 7, 2, 'w', 'r');
    put(board, 0, 2, 'b', 'r');

    const legal = generateLegalMoves(positionOf(board, 'w'));
    const rookMoves = legal.filter(
      (item) => item.from.row === 7 && item.from.col === 2,
    );
    // Rook stays between the black rook and the king, so vertical moves are fine.
    expect(rookMoves.some((item) => item.to.col === 2 && item.to.row < 7)).toBe(true);
  });

  it('detects checkmate on the post-gravity board', () => {
    const board = emptyBoard();
    put(board, 5, 7, 'w', 'k');
    put(board, 6, 7, 'w', 'r');
    put(board, 6, 6, 'w', 'r');
    put(board, 7, 6, 'w', 'p');
    put(board, 7, 7, 'b', 'k');

    const snapshot = getSnapshot(positionOf(board, 'b'));
    expect(snapshot.inCheck).toBe(true);
    expect(snapshot.legalMoves).toHaveLength(0);
    expect(snapshot.isCheckmate).toBe(true);
    expect(snapshot.isStalemate).toBe(false);
  });

  it('detects stalemate: no legal move but no check', () => {
    // Column 6 is stacked White king / Black pawn / Black king. If the Black
    // king steps sideways, gravity drops the White king to row 6 where it
    // covers every landing square around the Black king.
    const board = emptyBoard();
    put(board, 5, 6, 'w', 'k');
    put(board, 6, 6, 'b', 'p');
    put(board, 7, 6, 'b', 'k');

    const snapshot = getSnapshot(positionOf(board, 'b'));
    expect(snapshot.inCheck).toBe(false);
    expect(snapshot.legalMoves).toHaveLength(0);
    expect(snapshot.isStalemate).toBe(true);
    expect(snapshot.isCheckmate).toBe(false);
  });
});

describe('promotion', () => {
  it('offers Q/R/B/N for human moves and supports queen-only simulation for the bot', () => {
    const board = emptyBoard();
    put(board, 7, 0, 'w', 'k');
    put(board, 7, 4, 'b', 'k');
    put(board, 7, 6, 'w', 'p');

    const position = positionOf(board, 'w');
    const allMoves = generateLegalMoves(position).filter(
      (item) => item.from.row === 7 && item.from.col === 6 && item.to.col === 7,
    );
    expect(allMoves.map((item) => item.promotion).sort()).toEqual(['b', 'n', 'q', 'r']);

    const queenOnly = generateLegalMoves(position, { queenOnlyPromotions: true }).filter(
      (item) => item.from.row === 7 && item.from.col === 6 && item.to.col === 7,
    );
    expect(queenOnly.map((item) => item.promotion)).toEqual(['q']);

    const knightPromotion = allMoves.find((item) => item.promotion === 'n');
    expect(knightPromotion).toBeDefined();
    const next = makeMove(position, knightPromotion!);
    expect(next.board[7][6]).toBeNull();
    expect(next.board[7][7]).toMatchObject({ color: 'w', type: 'n' });
    expect(next.turn).toBe('b');
  });
});

describe('draws', () => {
  it('detects insufficient material conservatively', () => {
    const board = emptyBoard();
    put(board, 7, 0, 'w', 'k');
    put(board, 7, 7, 'b', 'k');
    expect(isInsufficientMaterial(board)).toBe(true);

    put(board, 6, 3, 'w', 'b');
    expect(isInsufficientMaterial(board)).toBe(true);

    put(board, 6, 4, 'b', 'n');
    expect(isInsufficientMaterial(board)).toBe(false);

    const withPawn = emptyBoard();
    put(withPawn, 7, 0, 'w', 'k');
    put(withPawn, 7, 7, 'b', 'k');
    put(withPawn, 7, 2, 'w', 'p');
    expect(isInsufficientMaterial(withPawn)).toBe(false);
  });

  it('counts threefold repetition from position hashes', () => {
    const board = emptyBoard();
    put(board, 7, 0, 'w', 'k');
    put(board, 7, 7, 'b', 'k');
    put(board, 7, 3, 'w', 'r');

    const white = positionOf(board, 'w');
    const black = positionOf(board, 'b');
    expect(positionKey(white)).not.toBe(positionKey(black));

    const snap = getSnapshot(white, [white, black, white, black, white]);
    expect(snap.isThreefoldRepetition).toBe(true);

    const snapTwo = getSnapshot(white, [white, black, white, black]);
    expect(snapTwo.isThreefoldRepetition).toBe(false);
  });
});
