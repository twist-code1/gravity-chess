import { useEffect, useId, useRef, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Bot,
  Handshake,
  Home,
  RotateCcw,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import { PIECE_NAMES } from '../game/rules';
import type {
  PlayerColor,
  PlayerNames,
  PromotionPiece,
  ResultCopy,
} from '../game/types';
import { PieceImage, pieceCode } from './Piece';

/* ------------------------------------------------------------------ */
/*  Game over                                                          */
/* ------------------------------------------------------------------ */

interface GameOverModalProps {
  open: boolean;
  copy: ResultCopy;
  names: PlayerNames;
  movesPlayed: number;
  onPlayAgain: () => void;
  onMenu: () => void;
  onClose: () => void;
}

export function GameOverModal({
  open,
  copy,
  names,
  movesPlayed,
  onPlayAgain,
  onMenu,
  onClose,
}: GameOverModalProps) {
  const titleId = useId();
  const primaryRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) primaryRef.current?.focus();
  }, [open]);

  if (!open) return null;

  const isDraw = copy.winner === null;
  const fullMoves = Math.ceil(movesPlayed / 2);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal result-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close and review the board"
        >
          <X size={19} aria-hidden="true" />
        </button>

        <div className={`result-emblem${isDraw ? ' is-draw' : ''}`} aria-hidden="true">
          {isDraw ? <Handshake size={32} strokeWidth={2} /> : <Trophy size={32} strokeWidth={2} />}
        </div>

        <p className="modal-eyebrow">{copy.eyebrow}</p>
        <h2 id={titleId} className="modal-title">
          {copy.title}
        </h2>
        <p className="modal-detail">{copy.detail}</p>

        <div className="result-scoreline" aria-label="Players">
          <div className={`score-player${copy.winner === 'w' ? ' is-winner' : ''}`}>
            <span className="role-dot role-dot-w" aria-hidden="true" />
            <span className="score-name">{names.w}</span>
            <span className="score-color">White</span>
          </div>
          <span className="score-vs">vs</span>
          <div className={`score-player${copy.winner === 'b' ? ' is-winner' : ''}`}>
            <span className="role-dot role-dot-b" aria-hidden="true" />
            <span className="score-name">{names.b}</span>
            <span className="score-color">Black</span>
          </div>
        </div>

        <p className="result-meta">
          {fullMoves} {fullMoves === 1 ? 'full move' : 'full moves'} played
        </p>

        <div className="modal-actions">
          <button
            ref={primaryRef}
            type="button"
            className="btn btn-primary btn-lg"
            onClick={onPlayAgain}
          >
            <RotateCcw size={18} strokeWidth={2.5} aria-hidden="true" />
            Play again
          </button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={onMenu}>
            <Home size={18} strokeWidth={2.3} aria-hidden="true" />
            Main menu
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Confirm dialog                                                     */
/* ------------------------------------------------------------------ */

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  icon?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'primary',
  icon,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) cancelRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        className="modal confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={`${titleId}-detail`}
      >
        <div className={`confirm-icon tone-${tone}`} aria-hidden="true">
          {icon}
        </div>
        <h2 id={titleId} className="modal-title modal-title-sm">
          {title}
        </h2>
        <p id={`${titleId}-detail`} className="modal-detail">
          {message}
        </p>
        <div className="modal-actions">
          <button ref={cancelRef} type="button" className="btn btn-ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Promotion picker                                                   */
/* ------------------------------------------------------------------ */

const PROMOTION_OPTIONS: PromotionPiece[] = ['q', 'r', 'b', 'n'];

interface PromotionModalProps {
  open: boolean;
  color: PlayerColor;
  onChoose: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

export function PromotionModal({ open, color, onChoose, onCancel }: PromotionModalProps) {
  const titleId = useId();

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        className="modal promotion-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <p className="modal-eyebrow">Back rank reached</p>
        <h2 id={titleId} className="modal-title modal-title-sm">
          Promote your pawn
        </h2>
        <p className="modal-detail">
          Choose the piece your pawn becomes. The new piece lands at the bottom of the
          column after gravity.
        </p>

        <div className="promotion-options" role="group" aria-label="Promotion piece">
          {PROMOTION_OPTIONS.map((piece, index) => (
            <button
              key={piece}
              type="button"
              className="promotion-option"
              autoFocus={index === 0}
              onClick={() => onChoose(piece)}
            >
              <span className={`promotion-art promotion-art-${color}`}>
                <PieceImage code={pieceCode(color, piece)} />
              </span>
              <span className="promotion-name">{PIECE_NAMES[piece]}</span>
            </button>
          ))}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel move
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Rules / help                                                       */
/* ------------------------------------------------------------------ */

interface RulesModalProps {
  open: boolean;
  onClose: () => void;
}

const RULE_CARDS: Array<{ icon: ReactNode; title: string; text: string }> = [
  {
    icon: <ArrowDown size={20} strokeWidth={2.4} />,
    title: 'Gravity after every move',
    text: 'Each column falls toward the floor. Pieces keep their bottom-to-top order and stop on the floor or on another piece.',
  },
  {
    icon: <ArrowRight size={20} strokeWidth={2.4} />,
    title: 'Pawns march sideways',
    text: 'White pawns move right, Black pawns move left. They capture one row up or down and may double-step from their starting column.',
  },
  {
    icon: <ShieldCheck size={20} strokeWidth={2.4} />,
    title: 'Kings must be safe after gravity',
    text: 'A move is legal only if your king is not in check after the pieces fall. No castling, no en passant.',
  },
  {
    icon: <Trophy size={20} strokeWidth={2.4} />,
    title: 'Promotion and endings',
    text: 'A pawn on the far column promotes to Q, R, B or N. Checkmate wins. Stalemate, threefold repetition and insufficient material are draws.',
  },
];

export function RulesModal({ open, onClose }: RulesModalProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) closeRef.current?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal rules-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button
          type="button"
          className="modal-close"
          onClick={onClose}
          aria-label="Close rules"
        >
          <X size={19} aria-hidden="true" />
        </button>

        <div className="rules-modal-head">
          <span className="rules-modal-icon" aria-hidden="true">
            <Bot size={24} strokeWidth={2.1} />
          </span>
          <div>
            <p className="modal-eyebrow">Vertical Gravity Chess</p>
            <h2 id={titleId} className="modal-title modal-title-sm">
              Same pieces. New physics.
            </h2>
          </div>
        </div>

        <div className="rules-modal-grid">
          {RULE_CARDS.map((rule) => (
            <article className="rule-card" key={rule.title}>
              <span className="rule-card-icon" aria-hidden="true">
                {rule.icon}
              </span>
              <div>
                <h3>{rule.title}</h3>
                <p>{rule.text}</p>
              </div>
            </article>
          ))}
        </div>

        <div className="rules-modal-note">
          <ArrowLeft size={16} strokeWidth={2.4} aria-hidden="true" />
          <span>
            The board never flips. The floor (rank 1) stays at the bottom on every screen.
          </span>
        </div>

        <div className="modal-actions">
          <button ref={closeRef} type="button" className="btn btn-primary" onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
