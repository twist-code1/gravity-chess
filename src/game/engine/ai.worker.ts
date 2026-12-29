import { chooseBotMove } from './bot';
import type {
  BotSearchError,
  BotSearchRequest,
  BotSearchResponse,
} from '../types';

interface WorkerScope {
  onmessage: ((event: MessageEvent<BotSearchRequest>) => void) | null;
  postMessage: (message: BotSearchResponse | BotSearchError) => void;
}

const scope = self as unknown as WorkerScope;

scope.onmessage = (event: MessageEvent<BotSearchRequest>) => {
  const request = event.data;
  if (!request || request.type !== 'search') return;

  try {
    const choice = chooseBotMove(
      { board: request.board, turn: request.turn },
      request.elo,
    );

    if (!choice) {
      scope.postMessage({
        type: 'error',
        requestId: request.requestId,
        message: 'No legal moves are available.',
      });
      return;
    }

    scope.postMessage({
      type: 'result',
      requestId: request.requestId,
      move: choice.move,
      depth: choice.depth,
      score: choice.score,
      nodes: choice.nodes,
      elapsedMs: choice.elapsedMs,
    });
  } catch (error) {
    scope.postMessage({
      type: 'error',
      requestId: request.requestId,
      message: error instanceof Error ? error.message : 'Bot search failed.',
    });
  }
};
