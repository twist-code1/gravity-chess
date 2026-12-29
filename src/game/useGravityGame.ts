import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { playSound } from './sounds';
import { formatMoveLabel } from './format';
import {
  createInitialPosition,
  generateLegalMoves,
  getLandingSquare,
  getSnapshot,
  makeMove,
  otherColor,
  positionKey,
} from './rules';
import type {
  BotInfo,
  BotSearchError,
  BotSearchRequest,
  BotSearchResponse,
  Coord,
  GameConfig,
  GameResult,
  GameSnapshot,
  Move,
  PlayerColor,
  Position,
  SoundName,
} from './types';

export interface HistoryEntry {
  move: Move;
  san: string;
}

export interface PendingPromotion {
  from: Coord;
  to: Coord;
}

export interface LegalTargetPreview {
  to: Coord;
  landing: Coord;
  capture: boolean;
  promotion: boolean;
}

interface UseGravityGameOptions {
  config: GameConfig;
  soundEnabled: boolean;
  /** Pause bot searches while a confirmation dialog is open. */
  paused?: boolean;
}

const MIN_BOT_DELAY_MS = 320;

export function sameCoord(a: Coord, b: Coord): boolean {
  return a.row === b.row && a.col === b.col;
}

export function coordKey(coord: Coord): string {
  return `${coord.row},${coord.col}`;
}

function resultFromSnapshot(snapshot: GameSnapshot): GameResult | null {
  if (snapshot.isCheckmate) {
    return { kind: 'win', winner: otherColor(snapshot.position.turn), reason: 'checkmate' };
  }
  if (snapshot.isStalemate) return { kind: 'draw', reason: 'stalemate' };
  if (snapshot.isThreefoldRepetition) return { kind: 'draw', reason: 'threefold' };
  if (snapshot.isInsufficientMaterial) return { kind: 'draw', reason: 'insufficient' };
  return null;
}

function moveMatches(a: Move, b: Move): boolean {
  return (
    sameCoord(a.from, b.from) &&
    sameCoord(a.to, b.to) &&
    a.promotion === b.promotion &&
    a.piece === b.piece &&
    a.color === b.color
  );
}

export function useGravityGame({
  config,
  soundEnabled,
  paused = false,
}: UseGravityGameOptions) {
  const [positions, setPositions] = useState<Position[]>(() => [createInitialPosition()]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [selected, setSelected] = useState<Coord | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [manualResult, setManualResult] = useState<GameResult | null>(null);
  const [resultDismissed, setResultDismissed] = useState(false);
  const [botThinking, setBotThinking] = useState(false);
  const [botInfo, setBotInfo] = useState<BotInfo | null>(null);

  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const historyRef = useRef(history);
  historyRef.current = history;
  const manualResultRef = useRef(manualResult);
  manualResultRef.current = manualResult;

  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const play = useCallback((name: SoundName) => {
    playSound(name, soundEnabledRef.current);
  }, []);

  const currentPosition = positions[positions.length - 1];
  const snapshot = useMemo(
    () => getSnapshot(currentPosition, positions),
    [currentPosition, positions],
  );
  const { legalMoves } = snapshot;
  const autoResult = useMemo(() => resultFromSnapshot(snapshot), [snapshot]);
  const result = manualResult ?? autoResult;
  const isOver = result !== null;
  const started = positions.length > 1;

  const botColor = config.mode === 'bot' ? config.botSide : null;
  const humanColor = botColor ? otherColor(botColor) : null;
  const isBotTurn =
    botColor !== null &&
    !isOver &&
    currentPosition.turn === botColor &&
    legalMoves.length > 0;
  const isHumanTurn = !isBotTurn;

  const canUndo = useMemo(() => {
    if (manualResult || positions.length <= 1) return false;
    if (config.mode === 'local') return true;

    const plies = positions.length - 1;
    const botToMove = currentPosition.turn === config.botSide;
    if (botToMove) return true;
    // Bot is White: after its opening move there is no human move to undo yet.
    if (config.botSide === 'w' && plies === 1) return false;
    return plies >= 2;
  }, [config.botSide, config.mode, currentPosition.turn, manualResult, positions.length]);

  const showResult = isOver && !resultDismissed;

  /** Commit a move that is legal in the current position. Stable for the bot effect. */
  const commitMove = useCallback(
    (candidate: Move): boolean => {
      const prevPositions = positionsRef.current;
      if (prevPositions.length === 0) return false;
      const position = prevPositions[prevPositions.length - 1];

      const legal = generateLegalMoves(position);
      const move = legal.find((item) => moveMatches(item, candidate));
      if (!move) return false;

      const nextPosition = makeMove(position, move);
      const nextPositions = [...prevPositions, nextPosition];
      const nextSnapshot = getSnapshot(nextPosition, nextPositions);
      const automatic = resultFromSnapshot(nextSnapshot);
      const san = formatMoveLabel(move, {
        check: nextSnapshot.inCheck,
        mate: nextSnapshot.isCheckmate,
      });

      const nextHistory = [...historyRef.current, { move, san }];
      positionsRef.current = nextPositions;
      historyRef.current = nextHistory;
      manualResultRef.current = null;

      setPositions(nextPositions);
      setHistory(nextHistory);
      setSelected(null);
      setPendingPromotion(null);
      setManualResult(null);
      setResultDismissed(false);

      if (automatic) {
        play('gameOver');
      } else if (move.promotion) {
        play('promote');
      } else if (nextSnapshot.inCheck) {
        play('check');
      } else if (move.captured) {
        play('capture');
      } else {
        play('move');
      }

      return true;
    },
    [play],
  );

  const handleSquareClick = useCallback(
    (coord: Coord) => {
      if (isOver || pendingPromotion || botColor === currentPosition.turn) return;

      const piece = currentPosition.board[coord.row]?.[coord.col];

      if (selected) {
        const candidates = legalMoves.filter(
          (move) => sameCoord(move.from, selected) && sameCoord(move.to, coord),
        );

        if (candidates.length > 0) {
          if (candidates.some((move) => move.promotion)) {
            setPendingPromotion({ from: selected, to: coord });
            setSelected(null);
            play('select');
          } else {
            commitMove(candidates[0]);
          }
          return;
        }

        if (sameCoord(selected, coord)) {
          setSelected(null);
          return;
        }
      }

      if (piece && piece.color === currentPosition.turn) {
        setSelected(coord);
        play('select');
        return;
      }

      setSelected(null);
    },
    [botColor, commitMove, currentPosition, isOver, legalMoves, pendingPromotion, play, selected],
  );

  const clearSelection = useCallback(() => setSelected(null), []);

  const choosePromotion = useCallback(
    (piece: 'q' | 'r' | 'b' | 'n') => {
      if (!pendingPromotion) return;
      const move = legalMoves.find(
        (item) =>
          sameCoord(item.from, pendingPromotion.from) &&
          sameCoord(item.to, pendingPromotion.to) &&
          item.promotion === piece,
      );
      if (move) commitMove(move);
    },
    [commitMove, legalMoves, pendingPromotion],
  );

  const cancelPromotion = useCallback(() => {
    setPendingPromotion(null);
  }, []);

  const undo = useCallback((): boolean => {
    if (!canUndo) return false;
    const prevPositions = positionsRef.current;
    const plies = prevPositions.length - 1;
    if (plies <= 0) return false;

    let remove = 1;
    if (config.mode === 'bot') {
      const botToMove = prevPositions[prevPositions.length - 1].turn === config.botSide;
      if (botToMove) {
        // Player just moved (or delivered mate): take back that one ply and
        // cancel any bot search that is still running.
        remove = 1;
      } else {
        // Player's turn: take back the player's move and the bot's reply.
        remove = Math.min(2, plies);
      }
    }

    const nextPositions = prevPositions.slice(0, prevPositions.length - remove);
    const nextHistory = historyRef.current.slice(0, Math.max(0, historyRef.current.length - remove));
    positionsRef.current = nextPositions;
    historyRef.current = nextHistory;
    manualResultRef.current = null;

    setPositions(nextPositions);
    setHistory(nextHistory);
    setSelected(null);
    setPendingPromotion(null);
    setManualResult(null);
    setResultDismissed(false);
    setBotThinking(false);
    play('move');
    return true;
  }, [canUndo, config.botSide, config.mode, play]);

  const resign = useCallback(() => {
    if (isOver) return;
    const current = positionsRef.current[positionsRef.current.length - 1];
    let winner: PlayerColor;
    if (config.mode === 'bot') {
      winner = config.botSide;
    } else {
      winner = otherColor(current.turn);
    }
    const manual: GameResult = { kind: 'win', winner, reason: 'resignation' };
    manualResultRef.current = manual;
    setManualResult(manual);
    setSelected(null);
    setPendingPromotion(null);
    setResultDismissed(false);
    setBotThinking(false);
    play('gameOver');
  }, [config.botSide, config.mode, isOver, play]);

  const agreeDraw = useCallback(() => {
    if (isOver || config.mode !== 'local') return;
    const manual: GameResult = { kind: 'draw', reason: 'agreement' };
    manualResultRef.current = manual;
    setManualResult(manual);
    setSelected(null);
    setPendingPromotion(null);
    setResultDismissed(false);
    play('gameOver');
  }, [config.mode, isOver, play]);

  const dismissResult = useCallback(() => setResultDismissed(true), []);
  const openResult = useCallback(() => setResultDismissed(false), []);

  // Target squares and post-gravity landing squares for the selected piece.
  const targetPreviews = useMemo<LegalTargetPreview[]>(() => {
    if (!selected || isOver || pendingPromotion) return [];
    const seen = new Map<string, LegalTargetPreview>();

    for (const move of legalMoves) {
      if (!sameCoord(move.from, selected)) continue;
      const key = coordKey(move.to);
      if (seen.has(key)) continue;
      seen.set(key, {
        to: move.to,
        landing: getLandingSquare(currentPosition.board, move),
        capture: Boolean(move.captured),
        promotion: Boolean(move.promotion),
      });
    }

    return [...seen.values()];
  }, [currentPosition.board, isOver, legalMoves, pendingPromotion, selected]);

  const previewByTarget = useMemo(() => {
    const map = new Map<string, LegalTargetPreview>();
    for (const preview of targetPreviews) {
      map.set(coordKey(preview.to), preview);
    }
    return map;
  }, [targetPreviews]);

  const landingMarkers = useMemo<Coord[]>(() => {
    const seen = new Set<string>();
    const result: Coord[] = [];
    for (const preview of targetPreviews) {
      const key = coordKey(preview.landing);
      if (!seen.has(key)) {
        seen.add(key);
        result.push(preview.landing);
      }
    }
    return result;
  }, [targetPreviews]);

  // ------------------------------------------------------------------
  // Offline bot: a fresh Web Worker per search, cancelled on cleanup.
  // ------------------------------------------------------------------
  const botKey =
    !paused && isBotTurn
      ? `${positions.length}|${positionKey(currentPosition)}|${config.botElo}`
      : 'off';
  const searchSeqRef = useRef(0);

  useEffect(() => {
    if (botKey === 'off') {
      setBotThinking(false);
      return;
    }

    const requestId = searchSeqRef.current + 1;
    searchSeqRef.current = requestId;
    setBotThinking(true);

    const startedAt = performance.now();
    let disposed = false;
    let worker: Worker | null = null;
    let commitTimer: number | null = null;
    let fallbackStarted = false;

    const isCurrent = () => !disposed && searchSeqRef.current === requestId;

    const finishWithMove = (move: Move, info?: BotInfo) => {
      if (!isCurrent()) return;
      if (info) setBotInfo(info);

      const wait = Math.max(0, MIN_BOT_DELAY_MS - (performance.now() - startedAt));
      commitTimer = window.setTimeout(() => {
        commitTimer = null;
        if (!isCurrent()) return;
        setBotThinking(false);
        const committed = commitMove(move);
        if (!committed) {
          // Defensive fallback: current board changed unexpectedly. Pick any legal move.
          const latest = positionsRef.current[positionsRef.current.length - 1];
          const legal = generateLegalMoves(latest, { queenOnlyPromotions: true });
          if (legal.length > 0) commitMove(legal[0]);
        }
      }, wait);
    };

    const runFallback = () => {
      if (!isCurrent() || fallbackStarted) return;
      fallbackStarted = true;
      worker = null;

      void import('./engine/bot')
        .then(({ chooseBotMove }) => {
          if (!isCurrent()) return;
          const latest = positionsRef.current[positionsRef.current.length - 1];
          const choice = chooseBotMove(latest, config.botElo);
          if (choice) {
            finishWithMove(choice.move, {
              depth: choice.depth,
              score: choice.score,
              nodes: choice.nodes,
              elapsedMs: choice.elapsedMs,
              elo: config.botElo,
            });
          }
        })
        .catch(() => {
          if (!isCurrent()) return;
          const latest = positionsRef.current[positionsRef.current.length - 1];
          const legal = generateLegalMoves(latest, { queenOnlyPromotions: true });
          if (legal.length > 0) finishWithMove(legal[0]);
        });
    };

    try {
      worker = new Worker(new URL('./engine/ai.worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      runFallback();
    }

    if (worker) {
      const activeWorker = worker;
      activeWorker.onmessage = (event: MessageEvent<BotSearchResponse | BotSearchError>) => {
        const data = event.data;
        if (!data || data.requestId !== requestId || !isCurrent()) return;

        activeWorker.terminate();
        if (worker === activeWorker) worker = null;

        if (data.type === 'result') {
          finishWithMove(data.move, {
            depth: data.depth,
            score: data.score,
            nodes: data.nodes,
            elapsedMs: data.elapsedMs,
            elo: config.botElo,
          });
        } else {
          runFallback();
        }
      };

      activeWorker.onerror = () => {
        if (!isCurrent()) return;
        activeWorker.terminate();
        if (worker === activeWorker) worker = null;
        runFallback();
      };

      const request: BotSearchRequest = {
        type: 'search',
        requestId,
        board: currentPosition.board,
        turn: currentPosition.turn,
        elo: config.botElo,
      };
      activeWorker.postMessage(request);
    }

    return () => {
      disposed = true;
      searchSeqRef.current += 1;
      if (commitTimer !== null) window.clearTimeout(commitTimer);
      worker?.terminate();
      worker = null;
    };
  }, [botKey, commitMove, config.botElo, currentPosition.board, currentPosition.turn]);

  return {
    positions,
    currentPosition,
    snapshot,
    history,
    selected,
    pendingPromotion,
    legalMoves,
    targetPreviews,
    previewByTarget,
    landingMarkers,
    botThinking: botThinking || (isBotTurn && !paused),
    botInfo,
    botColor,
    humanColor,
    isBotTurn,
    isHumanTurn,
    result,
    isOver,
    started,
    canUndo,
    showResult,
    handleSquareClick,
    clearSelection,
    choosePromotion,
    cancelPromotion,
    undo,
    resign,
    agreeDraw,
    dismissResult,
    openResult,
  };
}


export type GravityGameController = ReturnType<typeof useGravityGame>;
