export type PlayerColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';
export type GameMode = 'bot' | 'local';
export type SideChoice = 'w' | 'b' | 'random';

export interface Piece {
  /** Stable id, so the UI can animate the same piece as it falls. */
  id: number;
  color: PlayerColor;
  type: PieceType;
}

export type Cell = Piece | null;
export type Board = Cell[][];

export interface Coord {
  row: number;
  col: number;
}

export interface Position {
  board: Board;
  turn: PlayerColor;
}

export interface Move {
  from: Coord;
  to: Coord;
  piece: PieceType;
  color: PlayerColor;
  captured?: PieceType;
  capturedId?: number;
  promotion?: PromotionPiece;
  /** True when the move puts the opponent's king in check after gravity. */
  givesCheck?: boolean;
}

export interface GameConfig {
  mode: GameMode;
  localWhiteName: string;
  localBlackName: string;
  playerName: string;
  botSide: Exclude<SideChoice, 'random'>;
  /** Approximate Elo, 400 to 2000 in steps of 100. */
  botElo: number;
}

export type ResultReason =
  | 'checkmate'
  | 'resignation'
  | 'stalemate'
  | 'insufficient'
  | 'threefold'
  | 'agreement';

export type GameResult =
  | { kind: 'win'; winner: PlayerColor; reason: 'checkmate' | 'resignation' }
  | { kind: 'draw'; reason: 'stalemate' | 'insufficient' | 'threefold' | 'agreement' };

export interface GameSnapshot {
  position: Position;
  legalMoves: Move[];
  inCheck: boolean;
  isCheckmate: boolean;
  isStalemate: boolean;
  isInsufficientMaterial: boolean;
  isThreefoldRepetition: boolean;
}

export interface CapturedPiece {
  type: PieceType;
  color: PlayerColor;
}

export interface CapturedSummary {
  byWhite: CapturedPiece[];
  byBlack: CapturedPiece[];
  whiteAdvantage: number;
}

export interface ResultCopy {
  eyebrow: string;
  title: string;
  detail: string;
  winner: PlayerColor | null;
}

export interface PlayerNames {
  w: string;
  b: string;
}

export type SoundName =
  | 'move'
  | 'capture'
  | 'check'
  | 'promote'
  | 'gameOver'
  | 'illegal'
  | 'select';

export interface BotInfo {
  depth: number;
  score: number;
  nodes: number;
  elapsedMs: number;
  elo: number;
}

export interface BotSearchRequest {
  type: 'search';
  requestId: number;
  board: Board;
  turn: PlayerColor;
  elo: number;
}

export interface BotSearchResponse {
  type: 'result';
  requestId: number;
  move: Move;
  depth: number;
  score: number;
  nodes: number;
  elapsedMs: number;
}

export interface BotSearchError {
  type: 'error';
  requestId: number;
  message: string;
}
