import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  Bot,
  ChevronLeft,
  CircleAlert,
  CircleHelp,
  Flag,
  Handshake,
  Home,
  LoaderCircle,
  MousePointerClick,
  RotateCcw,
  SlidersHorizontal,
  Trophy,
  Undo2,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BOT_NAME,
  clampElo,
  colorLabel,
  eloTitle,
  getPlayerNames,
  getResultCopy,
} from '../game/format';
import { getCapturedSummary, otherColor } from '../game/rules';
import type {
  GameConfig,
  PlayerColor,
  PlayerNames,
  PromotionPiece,
  ResultCopy,
} from '../game/types';
import { useGravityGame } from '../game/useGravityGame';
import { GravityBoard } from './GravityBoard';
import { ConfirmModal, GameOverModal, PromotionModal, RulesModal } from './GameModals';
import { MoveHistory } from './MoveHistory';
import { PlayerBar } from './PlayerBar';

interface GameProps {
  config: GameConfig;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onExit: () => void;
  onRestart: () => void;
  /** Start a fresh game with changed settings (mode or side). */
  onRestartWithConfig: (config: GameConfig) => void;
  /** Update settings in place (bot Elo) without resetting the board. */
  onConfigChange: (config: GameConfig) => void;
}

type ConfirmState =
  | { type: 'resign' }
  | { type: 'draw' }
  | { type: 'new' }
  | { type: 'menu' }
  | {
      type: 'apply-config';
      nextConfig: GameConfig;
      title: string;
      message: string;
      confirmLabel: string;
      iconKind: 'mode' | 'side';
    };

interface ConfirmContent {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  tone: 'primary' | 'danger';
  icon: ReactNode;
}

export function Game({
  config,
  soundEnabled,
  onToggleSound,
  onExit,
  onRestart,
  onRestartWithConfig,
  onConfigChange,
}: GameProps) {
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const paused = confirmState !== null || rulesOpen;
  const game = useGravityGame({ config, soundEnabled, paused });

  const {
    currentPosition,
    history,
    snapshot,
    selected,
    pendingPromotion,
    targetPreviews,
    botThinking,
    botInfo,
    botColor,
    humanColor,
    isBotTurn,
    result,
    isOver,
    started,
    canUndo,
    showResult,
    choosePromotion,
    cancelPromotion,
    undo,
    resign,
    agreeDraw,
    dismissResult,
    openResult,
  } = game;

  const names = useMemo<PlayerNames>(() => getPlayerNames(config), [config]);
  const captured = useMemo(
    () => getCapturedSummary(history.map((entry) => entry.move)),
    [history],
  );
  const resultCopy: ResultCopy | null = result ? getResultCopy(result, names) : null;
  const winner: PlayerColor | null = result?.kind === 'win' ? result.winner : null;

  const topColor: PlayerColor = config.mode === 'bot' && botColor ? botColor : 'b';
  const bottomColor = otherColor(topColor);

  const botName = botColor ? names[botColor] : BOT_NAME;

  let bannerTone: 'turn' | 'check' | 'thinking' | 'over' = 'turn';
  let bannerText = '';

  if (resultCopy) {
    bannerTone = 'over';
    bannerText =
      result?.kind === 'win'
        ? `${resultCopy.title.replace('!', '')} · ${resultCopy.eyebrow}`
        : resultCopy.title;
  } else if (pendingPromotion) {
    bannerTone = 'turn';
    bannerText =
      config.mode === 'bot'
        ? 'Choose a promotion piece'
        : `${names[currentPosition.turn]} chooses a promotion`;
  } else if (isBotTurn) {
    bannerTone = 'thinking';
    bannerText = botThinking ? `${botName} is thinking` : `${botName} is up`;
    if (snapshot.inCheck) bannerText += ' · In check';
  } else if (snapshot.inCheck) {
    bannerTone = 'check';
    bannerText =
      config.mode === 'bot'
        ? `Your king is in check · ${colorLabel(currentPosition.turn)}`
        : `${names[currentPosition.turn]} is in check · ${colorLabel(currentPosition.turn)}`;
  } else if (config.mode === 'bot') {
    bannerTone = 'turn';
    bannerText = `Your move · ${colorLabel(currentPosition.turn)}`;
  } else {
    bannerTone = 'turn';
    bannerText = `${names[currentPosition.turn]} to move · ${colorLabel(currentPosition.turn)}`;
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (confirmState) setConfirmState(null);
      else if (rulesOpen) setRulesOpen(false);
      else if (pendingPromotion) cancelPromotion();
      else if (showResult) dismissResult();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelPromotion, confirmState, dismissResult, pendingPromotion, rulesOpen, showResult]);

  const hasActiveGame = started && !isOver;

  const requestNewGame = () => {
    if (hasActiveGame) setConfirmState({ type: 'new' });
    else onRestart();
  };

  const requestMenu = () => {
    if (hasActiveGame) setConfirmState({ type: 'menu' });
    else onExit();
  };

  const requestResign = () => {
    if (!isOver) setConfirmState({ type: 'resign' });
  };

  const requestDraw = () => {
    if (!isOver && config.mode === 'local') setConfirmState({ type: 'draw' });
  };

  const requestModeChange = (mode: GameConfig['mode']) => {
    if (mode === config.mode) return;
    const nextConfig: GameConfig = { ...config, mode };

    if (!hasActiveGame) {
      onRestartWithConfig(nextConfig);
      return;
    }

    const toBot = mode === 'bot';
    setConfirmState({
      type: 'apply-config',
      nextConfig,
      title: toBot ? 'Switch to vs Bot?' : 'Switch to Pass & Play?',
      message: toBot
        ? 'This starts a new game. The current board will be lost.'
        : 'Two players will share this screen. This starts a new game. The current board will be lost.',
      confirmLabel: 'Start new game',
      iconKind: 'mode',
    });
  };

  const requestSideChange = (choice: PlayerColor | 'random') => {
    if (config.mode !== 'bot') return;
    if (choice !== 'random' && choice === otherColor(config.botSide)) return;

    const humanSide: PlayerColor =
      choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
    const botSide = otherColor(humanSide);
    const nextConfig: GameConfig = { ...config, botSide };
    const botSideName = names[botSide];
    const message = `You will play ${colorLabel(humanSide)}. ${botSideName} plays ${colorLabel(botSide)}. This starts a new game.`;

    if (!hasActiveGame) {
      onRestartWithConfig(nextConfig);
      return;
    }

    setConfirmState({
      type: 'apply-config',
      nextConfig,
      title: choice === 'random' ? 'Switch sides at random?' : `Play as ${colorLabel(humanSide)}?`,
      message,
      confirmLabel: 'Start new game',
      iconKind: 'side',
    });
  };

  const requestElo = (value: number) => {
    const elo = clampElo(value);
    if (elo === config.botElo) return;
    onConfigChange({ ...config, botElo: elo });
  };

  const confirmContent: ConfirmContent | null = useMemo(() => {
    if (!confirmState) return null;

    if (confirmState.type === 'resign') {
      const loser = config.mode === 'bot' && humanColor ? humanColor : currentPosition.turn;
      const winnerSide = otherColor(loser);
      return {
        title: 'Resign the game?',
        message: `${names[loser]} (${colorLabel(loser)}) will resign. ${names[winnerSide]} wins.`,
        confirmLabel: 'Resign',
        cancelLabel: 'Keep playing',
        tone: 'danger',
        icon: <Flag size={24} />,
      };
    }

    if (confirmState.type === 'draw') {
      return {
        title: 'Agree to a draw?',
        message: 'Both players agree to end the game and share the point.',
        confirmLabel: 'Agree to draw',
        cancelLabel: 'Keep playing',
        tone: 'primary',
        icon: <Handshake size={24} />,
      };
    }

    if (confirmState.type === 'new') {
      return {
        title: 'Start a new game?',
        message: 'The board resets and the current game will be lost.',
        confirmLabel: 'New game',
        cancelLabel: 'Keep playing',
        tone: 'primary',
        icon: <RotateCcw size={24} />,
      };
    }

    if (confirmState.type === 'menu') {
      return {
        title: 'Leave this game?',
        message: 'The current game will be lost and you will return to the main menu.',
        confirmLabel: 'Leave to menu',
        cancelLabel: 'Stay',
        tone: 'primary',
        icon: <Home size={24} />,
      };
    }

    const toLocal = confirmState.nextConfig.mode === 'local';
    return {
      title: confirmState.title,
      message: confirmState.message,
      confirmLabel: confirmState.confirmLabel,
      cancelLabel: 'Keep playing',
      tone: 'primary',
      icon:
        confirmState.iconKind === 'mode' ? (
          toLocal ? (
            <Users size={24} />
          ) : (
            <Bot size={24} />
          )
        ) : (
          <ArrowLeftRight size={24} />
        ),
    };
  }, [confirmState, config.mode, currentPosition.turn, humanColor, names]);

  const handleConfirm = () => {
    const state = confirmState;
    setConfirmState(null);
    if (!state) return;

    if (state.type === 'resign') resign();
    else if (state.type === 'draw') agreeDraw();
    else if (state.type === 'new') onRestart();
    else if (state.type === 'menu') onExit();
    else if (state.type === 'apply-config') onRestartWithConfig(state.nextConfig);
  };

  const handlePromotion = (piece: PromotionPiece) => {
    choosePromotion(piece);
  };

  const renderPlayerBar = (color: PlayerColor) => {
    const isWhite = color === 'w';
    return (
      <PlayerBar
        color={color}
        name={names[color]}
        isBot={botColor === color}
        active={!isOver && currentPosition.turn === color}
        thinking={!isOver && botColor === color && currentPosition.turn === color && botThinking}
        isWinner={winner === color}
        captured={isWhite ? captured.byWhite : captured.byBlack}
        advantage={
          isWhite ? Math.max(0, captured.whiteAdvantage) : Math.max(0, -captured.whiteAdvantage)
        }
      />
    );
  };

  const hasTargets = selected !== null && targetPreviews.length > 0;
  const tipText = hasTargets
    ? 'Dots are moves. Arrows show where pieces land.'
    : isOver
      ? 'Game over. Start a new game or review the board.'
      : isBotTurn
        ? `${botName} is choosing a move.`
        : selected
          ? 'No legal move for this piece. Pick another piece.'
          : 'Tap a piece to see its moves.';

  const isLocal = config.mode === 'local';
  const bannerIcon =
    bannerTone === 'over' ? (
      result?.kind === 'draw' ? (
        <Handshake size={17} aria-hidden="true" />
      ) : (
        <Trophy size={17} aria-hidden="true" />
      )
    ) : bannerTone === 'check' ? (
      <CircleAlert size={17} aria-hidden="true" />
    ) : bannerTone === 'thinking' ? (
      <LoaderCircle size={17} className="spin" aria-hidden="true" />
    ) : pendingPromotion ? (
      <ArrowDown size={17} aria-hidden="true" />
    ) : (
      <span className={`banner-dot banner-dot-${currentPosition.turn}`} aria-hidden="true" />
    );

  return (
    <div className="game-page">
      <header className="game-header">
        <div className="game-header-inner">
          <div className="brand brand-game" aria-label="Gravity Chess">
            <span className="brand-mark" aria-hidden="true">
              <img src={`${import.meta.env.BASE_URL}pieces/neo/wn.png`} alt="" />
            </span>
            <span className="brand-name">
              Gravity<span>Chess</span>
            </span>
          </div>

          <div className="game-header-center">
            <span className="local-pill">
              {isLocal ? (
                <Users size={14} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <Bot size={14} strokeWidth={2.5} aria-hidden="true" />
              )}
              {isLocal ? 'Pass & Play' : 'vs Bot'}
            </span>
            <span className="header-sub">
              {isLocal ? 'Vertical Gravity Chess' : `Bot Est. Elo ${config.botElo}`}
            </span>
          </div>

          <div className="game-header-actions">
            <button
              type="button"
              className="icon-btn"
              onClick={() => setRulesOpen(true)}
              aria-label="Rules and help"
              title="Rules and help"
            >
              <CircleHelp size={19} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'Mute sounds' : 'Turn sounds on'}
              title={soundEnabled ? 'Mute sounds' : 'Turn sounds on'}
            >
              {soundEnabled ? (
                <Volume2 size={19} aria-hidden="true" />
              ) : (
                <VolumeX size={19} aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="btn btn-light btn-sm"
              onClick={requestNewGame}
              aria-label="New game"
              title="New game"
            >
              <RotateCcw size={15} strokeWidth={2.5} aria-hidden="true" />
              <span className="btn-label">New game</span>
            </button>
            <button type="button" className="btn btn-ghost-dark btn-sm" onClick={requestMenu}>
              <ChevronLeft size={17} strokeWidth={2.5} aria-hidden="true" />
              Menu
            </button>
          </div>
        </div>
      </header>

      <main className="game-layout">
        <div className="board-column">
          {renderPlayerBar(topColor)}

          <div
            className={`turn-banner tone-${bannerTone}${isBotTurn && botThinking ? ' is-thinking' : ''}`}
            role="status"
            aria-live="polite"
          >
            <span className="turn-banner-icon" aria-hidden="true">
              {bannerIcon}
            </span>
            <span className="turn-banner-text">{bannerText}</span>
          </div>

          <GravityBoard game={game} />

          {renderPlayerBar(bottomColor)}

          <div className="selection-tip" role="note">
            {hasTargets ? (
              <ArrowDown size={14} strokeWidth={2.6} aria-hidden="true" />
            ) : (
              <MousePointerClick size={14} strokeWidth={2.3} aria-hidden="true" />
            )}
            <span>{tipText}</span>
          </div>
        </div>

        <aside className="game-sidebar" aria-label="Game panel">
          {resultCopy && !showResult && (
            <div className="result-banner" role="status">
              <span
                className={`result-banner-icon${result?.kind === 'draw' ? ' is-draw' : ''}`}
                aria-hidden="true"
              >
                {result?.kind === 'draw' ? <Handshake size={20} /> : <Trophy size={20} />}
              </span>
              <div className="result-banner-text">
                <span>{resultCopy.eyebrow}</span>
                <strong>{resultCopy.title}</strong>
              </div>
              <button type="button" className="btn btn-sm btn-primary" onClick={openResult}>
                View
              </button>
            </div>
          )}

          <section className="hud-panel" aria-label="Match setup">
            <header className="hud-header">
              <div className="hud-title">
                <SlidersHorizontal size={16} strokeWidth={2.4} aria-hidden="true" />
                <h2>Match setup</h2>
              </div>
              <span className="hud-badge">{isLocal ? 'Pass & Play' : 'vs Bot'}</span>
            </header>

            <div className="hud-body">
              <div className="hud-field">
                <span className="hud-label">Mode</span>
                <div className="segmented" role="group" aria-label="Game mode">
                  <button
                    type="button"
                    className={!isLocal ? 'is-active' : ''}
                    aria-pressed={!isLocal}
                    onClick={() => requestModeChange('bot')}
                  >
                    <Bot size={15} strokeWidth={2.3} aria-hidden="true" />
                    vs Bot
                  </button>
                  <button
                    type="button"
                    className={isLocal ? 'is-active' : ''}
                    aria-pressed={isLocal}
                    onClick={() => requestModeChange('local')}
                  >
                    <Users size={15} strokeWidth={2.3} aria-hidden="true" />
                    Pass &amp; Play
                  </button>
                </div>
              </div>

              {!isLocal && (
                <>
                  <div className="hud-field">
                    <span className="hud-label">You play</span>
                    <div className="segmented segmented-3" role="group" aria-label="Your side">
                      <button
                        type="button"
                        className={config.botSide === 'b' ? 'is-active' : ''}
                        aria-pressed={config.botSide === 'b'}
                        onClick={() => requestSideChange('w')}
                      >
                        <span className="role-dot role-dot-w" aria-hidden="true" />
                        White
                      </button>
                      <button
                        type="button"
                        className="segmented-random"
                        onClick={() => requestSideChange('random')}
                        title="Pick a random side and start a new game"
                      >
                        Random
                      </button>
                      <button
                        type="button"
                        className={config.botSide === 'w' ? 'is-active' : ''}
                        aria-pressed={config.botSide === 'w'}
                        onClick={() => requestSideChange('b')}
                      >
                        <span className="role-dot role-dot-b" aria-hidden="true" />
                        Black
                      </button>
                    </div>
                  </div>

                  <div className="hud-field">
                    <div className="hud-label-row">
                      <label className="hud-label" htmlFor="game-elo">
                        Bot Strength (Est. Elo)
                      </label>
                      <span className="elo-value">
                        <strong>{config.botElo}</strong>
                        <span>{eloTitle(config.botElo)}</span>
                      </span>
                    </div>
                    <input
                      id="game-elo"
                      className="elo-range"
                      type="range"
                      min={400}
                      max={2000}
                      step={100}
                      value={config.botElo}
                      onChange={(event) => requestElo(Number(event.target.value))}
                      aria-valuetext={`${config.botElo}, ${eloTitle(config.botElo)}`}
                    />
                    <div className="range-scale" aria-hidden="true">
                      <span>400</span>
                      <span>2000</span>
                    </div>
                  </div>

                  <p className="engine-note">
                    <span className="engine-dot" aria-hidden="true" />
                    {botInfo
                      ? `Offline bot · depth ${botInfo.depth} · ${(botInfo.elapsedMs / 1000).toFixed(2)}s`
                      : 'Offline bot · searches in the background'}
                  </p>
                </>
              )}

              {isLocal && (
                <p className="local-note">
                  Pass the device after each move. White moves first.
                </p>
              )}
            </div>
          </section>

          <MoveHistory history={history} />

          <div
            className={`game-controls ${isLocal ? 'has-four' : 'has-three'}`}
            role="group"
            aria-label="Game actions"
          >
            <button
              type="button"
              className="control-btn"
              onClick={() => undo()}
              disabled={!canUndo}
              title={
                canUndo
                  ? isLocal
                    ? 'Take back the last move'
                    : 'Take back your last move and the bot reply'
                  : 'Nothing to undo yet'
              }
            >
              <Undo2 size={20} strokeWidth={2.1} aria-hidden="true" />
              <span>Undo</span>
            </button>
            <button type="button" className="control-btn" onClick={requestNewGame}>
              <RotateCcw size={20} strokeWidth={2.1} aria-hidden="true" />
              <span>New game</span>
            </button>
            {isLocal && (
              <button
                type="button"
                className="control-btn"
                onClick={requestDraw}
                disabled={isOver}
              >
                <Handshake size={20} strokeWidth={2.1} aria-hidden="true" />
                <span>Draw</span>
              </button>
            )}
            <button
              type="button"
              className="control-btn control-danger"
              onClick={requestResign}
              disabled={isOver}
            >
              <Flag size={20} strokeWidth={2.1} aria-hidden="true" />
              <span>Resign</span>
            </button>
          </div>

          <p className="game-footnote">
            <span className="footnote-dot" aria-hidden="true" />
            Pawns move sideways. Every move triggers gravity.
          </p>
        </aside>
      </main>

      {resultCopy && (
        <GameOverModal
          open={showResult}
          copy={resultCopy}
          names={names}
          movesPlayed={history.length}
          onPlayAgain={onRestart}
          onMenu={onExit}
          onClose={dismissResult}
        />
      )}

      {confirmContent && (
        <ConfirmModal
          open
          {...confirmContent}
          onConfirm={handleConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}

      <PromotionModal
        open={pendingPromotion !== null && !isOver}
        color={currentPosition.turn}
        onChoose={handlePromotion}
        onCancel={cancelPromotion}
      />

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}

