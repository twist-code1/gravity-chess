import { useMemo, type CSSProperties } from 'react';
import { ArrowDown } from 'lucide-react';
import { coordKey, sameCoord, type GravityGameController } from '../game/useGravityGame';
import { findKing } from '../game/rules';
import type { Coord } from '../game/types';
import { PieceImage, pieceCode, pieceDescription } from './Piece';

interface GravityBoardProps {
  game: GravityGameController;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function cellStyle(coord: Coord): CSSProperties {
  return { transform: `translate(${coord.col * 100}%, ${coord.row * 100}%)` };
}

interface BoardPiece {
  id: number;
  color: 'w' | 'b';
  type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  row: number;
  col: number;
}

export function GravityBoard({ game }: GravityBoardProps) {
  const {
    currentPosition,
    history,
    selected,
    pendingPromotion,
    previewByTarget,
    landingMarkers,
    snapshot,
    isOver,
    botColor,
    handleSquareClick,
  } = game;

  const { board, turn } = currentPosition;
  const lastMove = history.length > 0 ? history[history.length - 1].move : null;
  const checkedKing = snapshot.inCheck ? findKing(board, turn) : null;

  const pieces = useMemo<BoardPiece[]>(() => {
    const list: BoardPiece[] = [];
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        const piece = board[row][col];
        if (piece) list.push({ ...piece, row, col });
      }
    }
    return list;
  }, [board]);

  const canPick = !isOver && botColor !== turn && !pendingPromotion;

  return (
    <div className="g-board-shell">
      <div className="g-side-line" aria-hidden="true">
        <span className="side-tag side-tag-white">
          <span className="side-dot side-dot-white" />
          White
          <span className="side-arrow">→</span>
        </span>
        <span className="side-tag side-tag-black">
          <span className="side-arrow">←</span>
          Black
          <span className="side-dot side-dot-black" />
        </span>
      </div>

      <div className="g-board" role="group" aria-label="Vertical Gravity Chess board">
        <div className="g-squares">
          {board.map((rowCells, row) =>
            rowCells.map((piece, col) => {
              const coord: Coord = { row, col };
              const square = `${FILES[col]}${8 - row}`;
              const preview = previewByTarget.get(coordKey(coord));
              const isSelected = selected !== null && sameCoord(selected, coord);
              const isLastFrom = Boolean(lastMove && sameCoord(lastMove.from, coord));
              const isLastTo = Boolean(lastMove && sameCoord(lastMove.to, coord));
              const isCheckedKing = Boolean(checkedKing && sameCoord(checkedKing, coord));
              const isPending =
                pendingPromotion !== null &&
                (sameCoord(pendingPromotion.from, coord) || sameCoord(pendingPromotion.to, coord));

              const classes = ['g-square', (row + col) % 2 === 0 ? 'light' : 'dark'];
              if (piece) classes.push('has-piece');
              if (piece && piece.color === turn && canPick) classes.push('can-pick');
              if (isSelected) classes.push('is-selected');
              if (isLastFrom || isLastTo) classes.push('is-last-move');
              if (isCheckedKing) classes.push('is-check');
              if (isPending) classes.push('is-pending');
              if (preview) classes.push('is-target');

              let label = square;
              if (piece) label += `, ${pieceDescription(piece.color, piece.type)}`;
              else label += ', empty';
              if (isSelected) label += ', selected';
              if (preview) {
                label += preview.capture ? ', capture target' : ', move target';
                if (preview.promotion) label += ', promotion';
              }

              return (
                <button
                  key={square}
                  type="button"
                  className={classes.join(' ')}
                  data-row={row}
                  data-col={col}
                  aria-label={label}
                  aria-pressed={isSelected}
                  draggable={false}
                  onClick={() => handleSquareClick(coord)}
                  onContextMenu={(event) => event.preventDefault()}
                >
                  {col === 0 && (
                    <span className="g-coord g-coord-rank" aria-hidden="true">
                      {8 - row}
                    </span>
                  )}
                  {row === 7 && (
                    <span className="g-coord g-coord-file" aria-hidden="true">
                      {FILES[col]}
                    </span>
                  )}
                </button>
              );
            }),
          )}
        </div>

        <div className="g-pieces" aria-hidden="true">
          {pieces.map((piece) => {
            const lifted =
              selected !== null && sameCoord(selected, { row: piece.row, col: piece.col });
            return (
              <div
                key={piece.id}
                className={`g-piece g-piece-${piece.color}${lifted ? ' is-selected' : ''}`}
                style={cellStyle(piece)}
              >
                <PieceImage code={pieceCode(piece.color, piece.type)} />
              </div>
            );
          })}
        </div>

        <div className="g-hints" aria-hidden="true">
          {[...previewByTarget.values()].map((preview) => (
            <div
              key={`target-${coordKey(preview.to)}`}
              className={[
                'g-hint-cell',
                preview.capture ? 'is-capture' : 'is-quiet',
                preview.promotion ? 'is-promotion' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={cellStyle(preview.to)}
            >
              <span className="g-target-hint" />
            </div>
          ))}

          {landingMarkers.map((coord) => (
            <div
              key={`landing-${coordKey(coord)}`}
              className="g-hint-cell is-landing"
              style={cellStyle(coord)}
            >
              <span className="g-landing-chip">
                <ArrowDown size={12} strokeWidth={3.4} />
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
