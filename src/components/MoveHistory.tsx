import { useEffect, useMemo, useRef } from 'react';
import { ListOrdered } from 'lucide-react';
import { squareName } from '../game/rules';
import type { HistoryEntry } from '../game/useGravityGame';
import { PieceImage } from './Piece';

interface MoveHistoryProps {
  history: HistoryEntry[];
}

interface MoveRow {
  number: number;
  white?: HistoryEntry;
  whiteIndex?: number;
  black?: HistoryEntry;
  blackIndex?: number;
}

function MoveCell({ entry, index, latest }: { entry?: HistoryEntry; index?: number; latest: number }) {
  if (!entry) return <span className="move-cell" aria-hidden="true" />;
  const { move, san } = entry;
  return (
    <span
      className={`move-cell${index === latest ? ' is-latest' : ''}`}
      title={`${squareName(move.from)} → ${squareName(move.to)}`}
    >
      {san}
    </span>
  );
}

export function MoveHistory({ history }: MoveHistoryProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const rows = useMemo<MoveRow[]>(() => {
    const result: MoveRow[] = [];
    for (let index = 0; index < history.length; index += 2) {
      result.push({
        number: index / 2 + 1,
        white: history[index],
        whiteIndex: index,
        black: history[index + 1],
        blackIndex: index + 1,
      });
    }
    return result;
  }, [history]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [history.length]);

  const lastIndex = history.length - 1;

  return (
    <section className="moves-panel" aria-label="Move history">
      <header className="moves-header">
        <div className="moves-title">
          <ListOrdered size={17} strokeWidth={2.4} aria-hidden="true" />
          <h2>Moves</h2>
        </div>
        <span className="moves-count">
          {history.length} {history.length === 1 ? 'move' : 'moves'}
        </span>
      </header>

      {history.length === 0 ? (
        <div className="moves-empty">
          <div className="moves-empty-icon" aria-hidden="true">
            <PieceImage code="wn" />
            <PieceImage code="bn" />
          </div>
          <p className="moves-empty-title">No moves yet</p>
          <p className="moves-empty-text">
            White opens the game. Move a piece, and everything above it falls down.
          </p>
        </div>
      ) : (
        <div className="moves-scroll" ref={scrollRef} tabIndex={0}>
          <div className="moves-grid" role="list">
            <div className="moves-head" aria-hidden="true">
              <span>#</span>
              <span>White</span>
              <span>Black</span>
            </div>
            {rows.map((row) => (
              <div className="moves-row" role="listitem" key={row.number}>
                <span className="move-number">{row.number}.</span>
                <MoveCell entry={row.white} index={row.whiteIndex} latest={lastIndex} />
                <MoveCell entry={row.black} index={row.blackIndex} latest={lastIndex} />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
