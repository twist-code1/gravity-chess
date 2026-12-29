import { PIECE_NAMES } from '../game/rules';
import type { PieceType, PlayerColor } from '../game/types';

interface PieceImageProps {
  code: string;
  className?: string;
}

export function pieceCode(color: PlayerColor, type: PieceType): string {
  return `${color}${type}`;
}

export function PieceImage({ code, className = '' }: PieceImageProps) {
  return (
    <img
      className={`piece-img ${className}`}
      src={`${import.meta.env.BASE_URL}pieces/neo/${code}.png`}
      alt=""
      draggable={false}
      decoding="async"
    />
  );
}

export function pieceDescription(color: PlayerColor, type: PieceType): string {
  return `${color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[type].toLowerCase()}`;
}
