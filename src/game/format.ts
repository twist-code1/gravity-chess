import { PIECE_LETTERS, otherColor, squareName } from './rules';
import type {
  GameConfig,
  GameResult,
  Move,
  PlayerColor,
  PlayerNames,
  ResultCopy,
} from './types';

export const BOT_NAME = 'Gravity Bot';
export const ELO_MIN = 400;
export const ELO_MAX = 2000;
export const ELO_STEP = 100;
export const ELO_DEFAULT = 1000;

export const ELO_PRESETS: Array<{ elo: number; label: string }> = [
  { elo: 400, label: 'Beginner' },
  { elo: 800, label: 'Casual' },
  { elo: 1200, label: 'Intermediate' },
  { elo: 1600, label: 'Strong' },
  { elo: 2000, label: 'Master' },
];

export const DEFAULT_CONFIG: GameConfig = {
  mode: 'bot',
  localWhiteName: '',
  localBlackName: '',
  playerName: '',
  botSide: 'b',
  botElo: ELO_DEFAULT,
};

export function clampElo(value: number): number {
  const safe = Number.isFinite(value) ? value : ELO_DEFAULT;
  const stepped = Math.round(safe / ELO_STEP) * ELO_STEP;
  return Math.min(ELO_MAX, Math.max(ELO_MIN, stepped));
}

export function eloTitle(elo: number): string {
  if (elo <= 500) return 'Beginner';
  if (elo <= 900) return 'Casual';
  if (elo <= 1400) return 'Intermediate';
  if (elo <= 1800) return 'Strong';
  return 'Master';
}

export function cleanName(raw: string, max = 22): string {
  return raw.replace(/\s+/g, ' ').trimStart().slice(0, max);
}

export function colorLabel(color: PlayerColor): string {
  return color === 'w' ? 'White' : 'Black';
}

export function getPlayerNames(config: GameConfig): PlayerNames {
  if (config.mode === 'local') {
    return {
      w: cleanName(config.localWhiteName).trim().slice(0, 22) || 'Player 1',
      b: cleanName(config.localBlackName).trim().slice(0, 22) || 'Player 2',
    };
  }

  const human = cleanName(config.playerName).trim().slice(0, 22) || 'You';
  return config.botSide === 'w'
    ? { w: BOT_NAME, b: human }
    : { w: human, b: BOT_NAME };
}

export function getHumanColor(config: GameConfig): PlayerColor | null {
  return config.mode === 'bot' ? otherColor(config.botSide) : null;
}

export function formatMoveLabel(
  move: Move,
  options: { check: boolean; mate: boolean },
): string {
  const letter = PIECE_LETTERS[move.piece];
  const capture = move.captured ? '×' : '';
  const promotion =
    move.piece === 'p' && move.promotion ? `=${move.promotion.toUpperCase()}` : '';
  const suffix = options.mate ? '#' : options.check ? '+' : '';
  return `${letter}${capture}${squareName(move.to)}${promotion}${suffix}`;
}

export function getResultCopy(result: GameResult, names: PlayerNames): ResultCopy {
  const nameFor = (color: PlayerColor) => names[color];

  if (result.kind === 'win') {
    const winnerName = nameFor(result.winner);
    const loserName = nameFor(otherColor(result.winner));
    const eyebrow = `${colorLabel(result.winner)} wins`;

    if (result.reason === 'resignation') {
      return {
        eyebrow,
        title: 'Resignation',
        detail: `${loserName} resigned. ${winnerName} wins.`,
        winner: result.winner,
      };
    }

    return {
      eyebrow,
      title: 'Checkmate!',
      detail: `${winnerName} wins. ${loserName} has no legal move.`,
      winner: result.winner,
    };
  }

  switch (result.reason) {
    case 'stalemate':
      return {
        eyebrow: 'Draw',
        title: 'Stalemate',
        detail: 'No legal moves left, and the king is not in check.',
        winner: null,
      };
    case 'insufficient':
      return {
        eyebrow: 'Draw',
        title: 'Insufficient material',
        detail: 'Not enough pieces remain to force checkmate.',
        winner: null,
      };
    case 'threefold':
      return {
        eyebrow: 'Draw',
        title: 'Threefold repetition',
        detail: 'The same position appeared three times.',
        winner: null,
      };
    case 'agreement':
      return {
        eyebrow: 'Draw',
        title: 'Draw agreed',
        detail: 'Both players agreed to a draw.',
        winner: null,
      };
  }
}

export function resultKey(result: GameResult | null): string {
  if (!result) return 'none';
  return result.kind === 'win'
    ? `win-${result.reason}-${result.winner}`
    : `draw-${result.reason}`;
}
