import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_CONFIG,
  ELO_DEFAULT,
  clampElo,
  cleanName,
} from './game/format';
import type { GameConfig } from './game/types';
import { Game } from './components/Game';
import { Home } from './components/Home';

const STORAGE_KEY = 'gravity-chess-prefs-v2';

interface Prefs {
  config: GameConfig;
  soundEnabled: boolean;
}

interface GameSession {
  config: GameConfig;
  id: number;
}

const DEFAULT_PREFS: Prefs = {
  config: DEFAULT_CONFIG,
  soundEnabled: true,
};

function loadPrefs(): Prefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;

    const parsed = JSON.parse(raw) as {
      config?: Record<string, unknown>;
      soundEnabled?: unknown;
    };
    const config = parsed.config ?? {};

    return {
      config: {
        mode: config.mode === 'local' ? 'local' : 'bot',
        localWhiteName:
          typeof config.localWhiteName === 'string'
            ? cleanName(config.localWhiteName).slice(0, 22)
            : '',
        localBlackName:
          typeof config.localBlackName === 'string'
            ? cleanName(config.localBlackName).slice(0, 22)
            : '',
        playerName:
          typeof config.playerName === 'string' ? cleanName(config.playerName).slice(0, 22) : '',
        botSide: config.botSide === 'b' ? 'b' : 'w',
        botElo:
          typeof config.botElo === 'number' && Number.isFinite(config.botElo)
            ? clampElo(config.botElo)
            : ELO_DEFAULT,
      },
      soundEnabled: parsed.soundEnabled !== false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export default function App() {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [session, setSession] = useState<GameSession | null>(null);
  const inGame = session !== null;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Local storage can be blocked in private windows. The game still works.
    }
  }, [prefs]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [inGame]);

  const toggleSound = useCallback(() => {
    setPrefs((current) => ({ ...current, soundEnabled: !current.soundEnabled }));
  }, []);

  const handleStart = useCallback((config: GameConfig) => {
    setPrefs((current) => ({ ...current, config }));
    setSession((current) => ({ config, id: (current?.id ?? 0) + 1 }));
  }, []);

  const handleExit = useCallback(() => {
    setSession(null);
  }, []);

  const handleRestart = useCallback(() => {
    setSession((current) => (current ? { ...current, id: current.id + 1 } : current));
  }, []);

  const handleRestartWithConfig = useCallback((config: GameConfig) => {
    setPrefs((current) => ({ ...current, config }));
    setSession((current) => ({ config, id: (current?.id ?? 0) + 1 }));
  }, []);

  const handleConfigChange = useCallback((config: GameConfig) => {
    setPrefs((current) => ({ ...current, config }));
    setSession((current) => (current ? { ...current, config } : current));
  }, []);

  if (session) {
    return (
      <Game
        key={session.id}
        config={session.config}
        soundEnabled={prefs.soundEnabled}
        onToggleSound={toggleSound}
        onExit={handleExit}
        onRestart={handleRestart}
        onRestartWithConfig={handleRestartWithConfig}
        onConfigChange={handleConfigChange}
      />
    );
  }

  return (
    <Home
      initialConfig={prefs.config}
      soundEnabled={prefs.soundEnabled}
      onToggleSound={toggleSound}
      onStart={handleStart}
    />
  );
}
