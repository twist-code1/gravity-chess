import type {
  Board,
  CapturedPiece,
  CapturedSummary,
  Cell,
  Coord,
  Move,
  Piece,
  PieceType,
  PlayerColor,
  Position,
  PromotionPiece,
} from './types';

export const BOARD_SIZE = 8;
export const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

export const PIECE_LETTERS: Record<PieceType, string> = {
  p: '',
  n: 'N',
  b: 'B',
  r: 'R',
  q: 'Q',
  k: 'K',
};

export const PIECE_NAMES: Record<PieceType, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const BACK_RANK: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
const PROMOTIONS: PromotionPiece[] = ['q', 'r', 'b', 'n'];
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

const ORTHOGONAL: Coord[] = [
  { row: -1, col: 0 },
  { row: 1, col: 0 },
  { row: 0, col: -1 },
  { row: 0, col: 1 },
];

const DIAGONAL: Coord[] = [
  { row: -1, col: -1 },
  { row: -1, col: 1 },
  { row: 1, col: -1 },
  { row: 1, col: 1 },
];

const KNIGHT_STEPS: Coord[] = [
  { row: -2, col: -1 },
  { row: -2, col: 1 },
  { row: -1, col: -2 },
  { row: -1, col: 2 },
  { row: 1, col: -2 },
  { row: 1, col: 2 },
  { row: 2, col: -1 },
  { row: 2, col: 1 },
];

const KING_STEPS: Coord[] = [...ORTHOGONAL, ...DIAGONAL];

export function otherColor(color: PlayerColor): PlayerColor {
  return color === 'w' ? 'b' : 'w';
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => row.slice());
}

export function squareName(coord: Coord): string {
  return `${FILES[coord.col]}${8 - coord.row}`;
}

export function createInitialPosition(): Position {
  const board: Board = Array.from({ length: BOARD_SIZE }, () =>
    Array<Cell>(BOARD_SIZE).fill(null),
  );
  let id = 0;

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    // col 0 = White back rank, rows 0..7 top to bottom.
    board[row][0] = { id: id++, color: 'w', type: BACK_RANK[row] };
    board[row][1] = { id: id++, color: 'w', type: 'p' };
    board[row][6] = { id: id++, color: 'b', type: 'p' };
    board[row][7] = { id: id++, color: 'b', type: BACK_RANK[row] };
  }

  return { board, turn: 'w' };
}

/**
 * Compress every column down toward row 7 (the floor), keeping the
 * bottom-to-top order. Mutates and returns the board.
 */
export function applyGravity(board: Board): Board {
  for (let col = 0; col < BOARD_SIZE; col += 1) {
    const pieces: Piece[] = [];
    for (let row = BOARD_SIZE - 1; row >= 0; row -= 1) {
      const piece = board[row][col];
      if (piece) pieces.push(piece);
    }

    let writeRow = BOARD_SIZE - 1;
    for (const piece of pieces) {
      board[writeRow][col] = piece;
      writeRow -= 1;
    }
    while (writeRow >= 0) {
      board[writeRow][col] = null;
      writeRow -= 1;
    }
  }
  return board;
}

export function isPromotionMove(move: Move): boolean {
  return move.piece === 'p' && (move.color === 'w' ? move.to.col === 7 : move.to.col === 0);
}

/**
 * The square where the moving piece will end up after gravity is applied.
 * Only valid for moves on the current board (before the move is made).
 */
export function getLandingSquare(board: Board, move: Move): Coord {
  const col = move.to.col;
  let others = 0;
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    if (board[row][col]) others += 1;
  }
  // A captured piece on the target square is removed before the mover lands.
  if (board[move.to.row][col]) others -= 1;
  return { row: BOARD_SIZE - 1 - others, col };
}

/** Direct attack test on the given board. Used for pre- and post-gravity checks. */
export function isSquareAttacked(
  board: Board,
  row: number,
  col: number,
  byColor: PlayerColor,
): boolean {
  // Pawns move horizontally, so they attack diagonally forward.
  const pawnCol = byColor === 'w' ? col - 1 : col + 1;
  if (pawnCol >= 0 && pawnCol < BOARD_SIZE) {
    for (const dr of [-1, 1]) {
      const r = row + dr;
      if (r < 0 || r >= BOARD_SIZE) continue;
      const piece = board[r][pawnCol];
      if (piece && piece.color === byColor && piece.type === 'p') return true;
    }
  }

  for (const step of KNIGHT_STEPS) {
    const r = row + step.row;
    const c = col + step.col;
    if (!inBounds(r, c)) continue;
    const piece = board[r][c];
    if (piece && piece.color === byColor && piece.type === 'n') return true;
  }

  for (const step of KING_STEPS) {
    const r = row + step.row;
    const c = col + step.col;
    if (!inBounds(r, c)) continue;
    const piece = board[r][c];
    if (piece && piece.color === byColor && piece.type === 'k') return true;
  }

  for (const dir of ORTHOGONAL) {
    let r = row + dir.row;
    let c = col + dir.col;
    while (inBounds(r, c)) {
      const piece = board[r][c];
      if (piece) {
        if (
          piece.color === byColor &&
          (piece.type === 'r' || piece.type === 'q')
        ) {
          return true;
        }
        break;
      }
      r += dir.row;
      c += dir.col;
    }
  }

  for (const dir of DIAGONAL) {
    let r = row + dir.row;
    let c = col + dir.col;
    while (inBounds(r, c)) {
      const piece = board[r][c];
      if (piece) {
        if (
          piece.color === byColor &&
          (piece.type === 'b' || piece.type === 'q')
        ) {
          return true;
        }
        break;
      }
      r += dir.row;
      c += dir.col;
    }
  }

  return false;
}

export function findKing(board: Board, color: PlayerColor): Coord | null {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = board[row][col];
      if (piece && piece.color === color && piece.type === 'k') {
        return { row, col };
      }
    }
  }
  return null;
}

export function isKingInCheck(board: Board, color: PlayerColor): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king.row, king.col, otherColor(color));
}

/** Moves on the current board before gravity. Kings can never be captured. */
export function generatePseudoMoves(board: Board, color: PlayerColor): Move[] {
  const moves: Move[] = [];

  const addMove = (
    fromRow: number,
    fromCol: number,
    piece: Piece,
    toRow: number,
    toCol: number,
    captured?: Piece | null,
  ) => {
    if (!inBounds(toRow, toCol)) return;
    const move: Move = {
      from: { row: fromRow, col: fromCol },
      to: { row: toRow, col: toCol },
      piece: piece.type,
      color,
    };
    if (captured) {
      if (captured.type === 'k') return;
      move.captured = captured.type;
      move.capturedId = captured.id;
    }
    moves.push(move);
  };

  const addSliding = (fromRow: number, fromCol: number, piece: Piece, dirs: Coord[]) => {
    for (const dir of dirs) {
      let r = fromRow + dir.row;
      let c = fromCol + dir.col;
      while (inBounds(r, c)) {
        const target = board[r][c];
        if (!target) {
          addMove(fromRow, fromCol, piece, r, c);
        } else {
          if (target.color !== color) addMove(fromRow, fromCol, piece, r, c, target);
          break;
        }
        r += dir.row;
        c += dir.col;
      }
    }
  };

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = board[row][col];
      if (!piece || piece.color !== color) continue;

      switch (piece.type) {
        case 'p': {
          const dir = color === 'w' ? 1 : -1;
          const startCol = color === 'w' ? 1 : 6;
          const oneCol = col + dir;

          // Quiet move forward (horizontal, toward the opponent).
          if (inBounds(row, oneCol) && !board[row][oneCol]) {
            addMove(row, col, piece, row, oneCol);
            // Optional double-step from the starting column.
            const twoCol = col + dir * 2;
            if (col === startCol && inBounds(row, twoCol) && !board[row][twoCol]) {
              addMove(row, col, piece, row, twoCol);
            }
          }

          // Diagonal-forward captures, one row above and one row below.
          for (const dr of [-1, 1]) {
            const r = row + dr;
            if (!inBounds(r, oneCol)) continue;
            const target = board[r][oneCol];
            if (target && target.color !== color) {
              addMove(row, col, piece, r, oneCol, target);
            }
          }
          break;
        }
        case 'n': {
          for (const step of KNIGHT_STEPS) {
            const r = row + step.row;
            const c = col + step.col;
            if (!inBounds(r, c)) continue;
            const target = board[r][c];
            if (target && target.color === color) continue;
            addMove(row, col, piece, r, c, target);
          }
          break;
        }
        case 'k': {
          for (const step of KING_STEPS) {
            const r = row + step.row;
            const c = col + step.col;
            if (!inBounds(r, c)) continue;
            const target = board[r][c];
            if (target && target.color === color) continue;
            addMove(row, col, piece, r, c, target);
          }
          break;
        }
        case 'b':
          addSliding(row, col, piece, DIAGONAL);
          break;
        case 'r':
          addSliding(row, col, piece, ORTHOGONAL);
          break;
        case 'q':
          addSliding(row, col, piece, [...ORTHOGONAL, ...DIAGONAL]);
          break;
      }
    }
  }

  return moves;
}

/**
 * Apply one move to a copy of the board, promote, then apply gravity.
 * This is the exact board mutation used for validation, search and play.
 */
export function makeBoardAfterMove(board: Board, move: Move): Board {
  const next = cloneBoard(board);
  const piece = next[move.from.row]?.[move.from.col];
  if (!piece || piece.color !== move.color) {
    throw new Error(`No ${move.color} piece at ${squareName(move.from)}`);
  }

  next[move.from.row][move.from.col] = null;

  let moved: Piece = piece;
  const promotion = move.promotion ?? (isPromotionMove(move) ? 'q' : undefined);
  if (promotion) {
    moved = { ...piece, type: promotion };
  }
  next[move.to.row][move.to.col] = moved;

  return applyGravity(next);
}

export function makeMove(position: Position, move: Move): Position {
  return {
    board: makeBoardAfterMove(position.board, move),
    turn: otherColor(position.turn),
  };
}

/**
 * Full legal move generator:
 * pseudo-legal -> move -> gravity -> promotion -> reject if own king is in check.
 * Promotion moves are returned for all four pieces (Queen, Rook, Bishop, Knight).
 */
export function generateLegalMoves(
  position: Position,
  options: { queenOnlyPromotions?: boolean } = {},
): Move[] {
  const legal: Move[] = [];
  const pseudo = generatePseudoMoves(position.board, position.turn);

  for (const base of pseudo) {
    const needsPromotion = isPromotionMove(base);
    const promos: Array<PromotionPiece | undefined> = needsPromotion
      ? options.queenOnlyPromotions
        ? ['q']
        : PROMOTIONS
      : [undefined];

    for (const promo of promos) {
      const move: Move = promo ? { ...base, promotion: promo } : base;
      const nextBoard = makeBoardAfterMove(position.board, move);
      if (isKingInCheck(nextBoard, position.turn)) continue;

      legal.push({
        ...move,
        givesCheck: isKingInCheck(nextBoard, otherColor(position.turn)),
      });
    }
  }

  return legal;
}

/** Stable position identity for threefold repetition (no move counters or ids). */
export function positionKey(position: Position): string {
  const rows: string[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    let line = '';
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = position.board[row][col];
      if (!piece) {
        line += '.';
      } else {
        line += piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
      }
    }
    rows.push(line);
  }
  return `${rows.join('/')} ${position.turn}`;
}

/** K vs K, K + one minor vs K. Anything with pawns or heavy pieces is not dead. */
export function isInsufficientMaterial(board: Board): boolean {
  let minors = 0;
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = board[row][col];
      if (!piece) continue;
      if (piece.type === 'p' || piece.type === 'r' || piece.type === 'q') return false;
      if (piece.type === 'n' || piece.type === 'b') minors += 1;
    }
  }
  return minors <= 1;
}

export function getSnapshot(position: Position, positions?: Position[]): {
  position: Position;
  legalMoves: Move[];
  inCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isInsufficientMaterial: boolean;
  isThreefoldRepetition: boolean;
} {
  const legalMoves = generateLegalMoves(position);
  const inCheck = isKingInCheck(position.board, position.turn);
  const isCheckmate = inCheck && legalMoves.length === 0;
  const isStalemate = !inCheck && legalMoves.length === 0;
  const insufficient = isInsufficientMaterial(position.board);

  let threefold = false;
  if (positions && positions.length >= 5) {
    const key = positionKey(position);
    let count = 0;
    for (const item of positions) {
      if (positionKey(item) === key) count += 1;
    }
    threefold = count >= 3;
  }

  return {
    position,
    legalMoves,
    inCheck,
    isCheckmate,
    isStalemate,
    isInsufficientMaterial: insufficient,
    isThreefoldRepetition: threefold,
  };
}

const CAPTURE_ORDER: PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];

export function getCapturedSummary(moves: Move[]): CapturedSummary {
  const byWhite: CapturedPiece[] = [];
  const byBlack: CapturedPiece[] = [];

  for (const move of moves) {
    if (!move.captured) continue;
    const captured: CapturedPiece = {
      type: move.captured,
      color: otherColor(move.color),
    };
    if (move.color === 'w') byWhite.push(captured);
    else byBlack.push(captured);
  }

  const order = (piece: CapturedPiece) => CAPTURE_ORDER.indexOf(piece.type);
  byWhite.sort((a, b) => order(a) - order(b));
  byBlack.sort((a, b) => order(a) - order(b));

  const units: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const total = (pieces: CapturedPiece[]) =>
    pieces.reduce((sum, piece) => sum + units[piece.type], 0);

  return {
    byWhite,
    byBlack,
    whiteAdvantage: total(byWhite) - total(byBlack),
  };
}

export { PROMOTIONS };
