import { Bot, Crown } from 'lucide-react';
import { colorLabel } from '../game/format';
import type { CapturedPiece, PlayerColor } from '../game/types';
import { PieceImage, pieceCode, pieceDescription } from './Piece';

interface PlayerBarProps {
  color: PlayerColor;
  name: string;
  isBot: boolean;
  active: boolean;
  thinking: boolean;
  isWinner: boolean;
  captured: CapturedPiece[];
  advantage: number;
}

export function PlayerBar({
  color,
  name,
  isBot,
  active,
  thinking,
  isWinner,
  captured,
  advantage,
}: PlayerBarProps) {
  const initial = name.trim().charAt(0).toUpperCase() || (color === 'w' ? 'W' : 'B');
  const side = colorLabel(color);

  return (
    <div
      className={[
        'player-bar',
        `player-${color}`,
        active ? 'is-active' : '',
        isWinner ? 'is-winner' : '',
        isBot ? 'is-bot' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div
        className={`player-avatar ${isBot ? 'avatar-bot' : `avatar-${color}`}`}
        aria-hidden="true"
      >
        {isBot ? <Bot size={19} strokeWidth={2.3} /> : initial}
      </div>

      <div className="player-identity">
        <div className="player-name-row">
          <span className="player-name">{name}</span>
          {isWinner && (
            <span className="winner-mark" title={`${side} wins`}>
              <Crown size={15} strokeWidth={2.4} aria-hidden="true" />
              <span className="sr-only">Winner</span>
            </span>
          )}
        </div>

        <div className="player-meta">
          <span className="player-role">
            <span className={`role-dot role-dot-${color}`} aria-hidden="true" />
            {side}
          </span>

          {captured.length > 0 && (
            <span
              className="captured-row"
              aria-label={`Captured pieces: ${captured
                .map((piece) => pieceDescription(piece.color, piece.type))
                .join(', ')}`}
            >
              {captured.map((piece, index) => (
                <span className="captured-chip" key={`${piece.color}${piece.type}-${index}`}>
                  <PieceImage
                    code={pieceCode(piece.color, piece.type)}
                    className="captured-piece"
                  />
                </span>
              ))}
            </span>
          )}

          {advantage > 0 && (
            <span className="material-score" title={`${side} is ahead by ${advantage}`}>
              +{advantage}
            </span>
          )}
        </div>
      </div>

      {active && (
        <span className={`player-state${thinking ? ' is-thinking' : ''}`}>
          {thinking ? (
            <>
              <span className="mini-spinner" aria-hidden="true" />
              Thinking
            </>
          ) : (
            <>
              <span className="state-dot" aria-hidden="true" />
              To move
            </>
          )}
        </span>
      )}
    </div>
  );
}
