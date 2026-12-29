import { useLayoutEffect, useState, type CSSProperties, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Gauge,
  Handshake,
  MousePointerClick,
  Play,
  ShieldCheck,
  Shuffle,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ELO_PRESETS,
  clampElo,
  cleanName,
  eloTitle,
} from '../game/format';
import { otherColor } from '../game/rules';
import type { GameConfig, GameMode, SideChoice } from '../game/types';
import { PieceImage } from './Piece';

interface HomeProps {
  initialConfig: GameConfig;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onStart: (config: GameConfig) => void;
}

const BACK_RANK = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
const HERO_SELECTED = { row: 3, col: 1 };
const HERO_TARGET = { row: 3, col: 2 };
const HERO_LANDING = { row: 7, col: 2 };
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function revealDelay(ms: number): CSSProperties {
  return { '--reveal-delay': `${ms}ms` } as CSSProperties;
}

function heroPieceCode(row: number, col: number): string | null {
  if (col === 0) return `w${BACK_RANK[row]}`;
  if (col === 1) return 'wp';
  if (col === 6) return 'bp';
  if (col === 7) return `b${BACK_RANK[row]}`;
  return null;
}

function HeroBoard() {
  return (
    <div className="hero-board" aria-hidden="true">
      {Array.from({ length: 8 }, (_, row) =>
        Array.from({ length: 8 }, (_, col) => {
          const code = heroPieceCode(row, col);
          const isSelected = row === HERO_SELECTED.row && col === HERO_SELECTED.col;
          const isTarget = row === HERO_TARGET.row && col === HERO_TARGET.col;
          const isLanding = row === HERO_LANDING.row && col === HERO_LANDING.col;

          return (
            <div
              key={`${row}-${col}`}
              className={[
                'hero-square',
                (row + col) % 2 === 0 ? 'light' : 'dark',
                isSelected ? 'is-selected' : '',
                isTarget ? 'is-target' : '',
                isLanding ? 'is-landing' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {code && <PieceImage code={code} />}
              {isTarget && <span className="hero-target-dot" />}
              {isLanding && (
                <span className="hero-landing-chip">
                  <ArrowDown size={13} strokeWidth={3.2} />
                </span>
              )}
              {col === 0 && <span className="coord coord-rank">{8 - row}</span>}
              {row === 7 && <span className="coord coord-file">{FILES[col]}</span>}
            </div>
          );
        }),
      )}
    </div>
  );
}

const SIDE_OPTIONS: Array<{
  value: SideChoice;
  label: string;
  hint: string;
}> = [
  { value: 'w', label: 'White', hint: 'Moves first' },
  { value: 'random', label: 'Random', hint: 'Coin flip' },
  { value: 'b', label: 'Black', hint: 'Moves second' },
];

export function Home({
  initialConfig,
  soundEnabled,
  onToggleSound,
  onStart,
}: HomeProps) {
  const [mode, setMode] = useState<GameMode>(initialConfig.mode);
  const [localWhiteName, setLocalWhiteName] = useState(initialConfig.localWhiteName);
  const [localBlackName, setLocalBlackName] = useState(initialConfig.localBlackName);
  const [playerName, setPlayerName] = useState(initialConfig.playerName);
  // The home picker describes the human side; botSide stores the bot's colour.
  const [sideChoice, setSideChoice] = useState<SideChoice>(
    otherColor(initialConfig.botSide),
  );
  const [elo, setElo] = useState(initialConfig.botElo);

  const effectiveElo = clampElo(elo);

  // Reveal sections as they scroll into view. Without JS (or with reduced
  // motion) everything stays visible.
  useLayoutEffect(() => {
    const root = document.getElementById('top');
    if (!root) return;
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]'));
    if (items.length === 0) return;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) {
      items.forEach((item) => item.classList.add('is-visible'));
      return;
    }

    root.classList.add('reveal-ready');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
    );
    items.forEach((item) => observer.observe(item));
    return () => {
      observer.disconnect();
      root.classList.remove('reveal-ready');
    };
  }, []);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const humanSide: 'w' | 'b' =
      sideChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : sideChoice;

    onStart({
      mode,
      localWhiteName: localWhiteName.trim().slice(0, 22),
      localBlackName: localBlackName.trim().slice(0, 22),
      playerName: playerName.trim().slice(0, 22),
      botSide: otherColor(humanSide),
      botElo: effectiveElo,
    });
  };

  const chooseMode = (nextMode: GameMode) => {
    setMode(nextMode);
    window.setTimeout(() => {
      document.getElementById('play')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  };

  const startSummary =
    mode === 'local'
      ? 'Pass & Play · White moves first'
      : `vs Bot · Est. ${effectiveElo}${
          sideChoice === 'random' ? ' · Random side' : ` · You play ${sideChoice === 'w' ? 'White' : 'Black'}`
        }`;

  return (
    <div className="site-shell" id="top">
      <header className="site-nav">
        <div className="container nav-inner">
          <a className="brand" href="#top" aria-label="Gravity Chess home">
            <span className="brand-mark" aria-hidden="true">
              <PieceImage code="wn" />
            </span>
            <span className="brand-name">
              Gravity<span>Chess</span>
            </span>
          </a>

          <nav className="nav-links" aria-label="Main navigation">
            <a href="#play">Start menu</a>
            <a href="#modes">Two modes</a>
            <a href="#rules">Rules</a>
          </nav>

          <div className="nav-actions">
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
            <a className="btn btn-primary btn-sm nav-cta" href="#play">
              Play now
              <ArrowRight size={16} strokeWidth={2.5} aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      <main>
        {/* ---------------------------------------------------------- */}
        {/*  Hero                                                       */}
        {/* ---------------------------------------------------------- */}
        <section className="hero" aria-labelledby="hero-title">
          <div className="container hero-inner">
            <div className="hero-copy">
              <span className="eyebrow-pill">
                <span className="pulse-dot" aria-hidden="true" />
                Vertical Gravity Chess · Bot + Pass &amp; Play
              </span>

              <h1 id="hero-title">
                Same pieces.
                <span className="headline-accent">New gravity.</span>
              </h1>

              <p className="hero-lead">
                A side-view chess game. Pawns march sideways. After every move, every
                column falls to the floor.
              </p>

              <div className="hero-actions">
                <a className="btn btn-primary btn-lg" href="#play">
                  <Play size={18} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                  Play now
                </a>
                <a className="btn btn-outline btn-lg" href="#rules">
                  See the rules
                  <ArrowDown size={18} strokeWidth={2.4} aria-hidden="true" />
                </a>
              </div>

              <dl className="hero-stats" aria-label="Game facts">
                <div>
                  <dt>Ways to play</dt>
                  <dd>2</dd>
                </div>
                <div>
                  <dt>Bot Est. Elo</dt>
                  <dd>400–2000</dd>
                </div>
              </dl>
            </div>

            <div className="hero-art">
              <div className="hero-board-wrap">
                <div className="hero-board-frame">
                  <HeroBoard />
                </div>

                <div className="float-card float-local">
                  <span className="float-icon" aria-hidden="true">
                    <ArrowLeftRight size={18} strokeWidth={2.4} />
                  </span>
                  <span className="float-text">
                    <strong>Pawns march sideways</strong>
                    <span>White → &nbsp;·&nbsp; ← Black</span>
                  </span>
                </div>

                <div className="float-card float-rules">
                  <span className="float-icon float-icon-gold" aria-hidden="true">
                    <ArrowDown size={18} strokeWidth={2.5} />
                  </span>
                  <span className="float-text">
                    <strong>Every move falls down</strong>
                    <span>Stacks drop straight to the floor</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- */}
        {/*  Start menu                                                 */}
        {/* ---------------------------------------------------------- */}
        <section className="play-section" id="play" aria-labelledby="play-title">
          <div className="container">
            <div className="section-heading" data-reveal>
              <span className="section-kicker">
                <span className="kicker-line" aria-hidden="true" />
                Start menu
              </span>
              <h2 id="play-title">Choose your game</h2>
            </div>

            <div className="play-card" data-reveal style={revealDelay(90)}>
              <form className="play-form" onSubmit={handleSubmit}>
                <div className="form-block">
                  <div className="form-block-head">
                    <span className="step-badge">1</span>
                    <div>
                      <h3>Pick a mode</h3>
                      <p>Two ways to play.</p>
                    </div>
                  </div>

                  <div className="mode-grid" role="radiogroup" aria-label="Game mode">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={mode === 'bot'}
                      className={`mode-card${mode === 'bot' ? ' is-selected' : ''}`}
                      onClick={() => setMode('bot')}
                    >
                      <span className="mode-icon" aria-hidden="true">
                        <Bot size={22} strokeWidth={2.2} />
                      </span>
                      <span className="mode-text">
                        <strong>Player vs Bot</strong>
                        <span>Pick your side and set the bot from Est. 400 to 2000.</span>
                      </span>
                      <span className="mode-check" aria-hidden="true">
                        {mode === 'bot' && <Check size={12} strokeWidth={3.2} />}
                      </span>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={mode === 'local'}
                      className={`mode-card${mode === 'local' ? ' is-selected' : ''}`}
                      onClick={() => setMode('local')}
                    >
                      <span className="mode-icon mode-icon-warm" aria-hidden="true">
                        <Users size={22} strokeWidth={2.2} />
                      </span>
                      <span className="mode-text">
                        <strong>Pass &amp; Play</strong>
                        <span>Two players. One phone. Take turns on the same board.</span>
                      </span>
                      <span className="mode-check" aria-hidden="true">
                        {mode === 'local' && <Check size={12} strokeWidth={3.2} />}
                      </span>
                    </button>
                  </div>
                </div>

                {mode === 'bot' ? (
                  <>
                    <div className="form-block">
                      <div className="form-block-head">
                        <span className="step-badge">2</span>
                        <div>
                          <h3>Your side and name</h3>
                          <p>Take White, Black, or let a coin flip decide.</p>
                        </div>
                      </div>

                      <div className="side-picker" role="radiogroup" aria-label="Your side">
                        {SIDE_OPTIONS.map((option) => {
                          const selected = sideChoice === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              className={`side-option${selected ? ' is-selected' : ''}`}
                              onClick={() => setSideChoice(option.value)}
                            >
                              <span
                                className={`side-option-art${
                                  option.value === 'b' ? ' side-option-art-dark' : ''
                                }`}
                                aria-hidden="true"
                              >
                                {option.value === 'random' ? (
                                  <Shuffle size={22} strokeWidth={2.2} />
                                ) : (
                                  <PieceImage code={option.value === 'w' ? 'wk' : 'bk'} />
                                )}
                              </span>
                              <span className="side-option-text">
                                <strong>{option.label}</strong>
                                <span>{option.hint}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <label className="name-field">
                        <span className="field-label">
                          <span className="role-dot role-dot-b" aria-hidden="true" />
                          Your name
                          <span className="field-hint">Optional</span>
                        </span>
                        <input
                          type="text"
                          value={playerName}
                          onChange={(event) => setPlayerName(cleanName(event.target.value))}
                          placeholder="You"
                          maxLength={22}
                          autoComplete="off"
                          spellCheck={false}
                        />
                      </label>
                    </div>

                    <div className="form-block">
                      <div className="form-block-head">
                        <span className="step-badge">3</span>
                        <div>
                          <h3>Bot strength</h3>
                          <p>Quick and loose at low ratings. Deeper and sharper at high ratings.</p>
                        </div>
                      </div>

                      <div className="elo-control">
                        <div className="elo-head">
                          <label className="hud-label" htmlFor="home-elo">
                            Bot Strength (Est. Elo)
                          </label>
                          <span className="elo-value">
                            <strong>{effectiveElo}</strong>
                            <span>{eloTitle(effectiveElo)}</span>
                          </span>
                        </div>

                        <input
                          id="home-elo"
                          className="elo-range"
                          type="range"
                          min={400}
                          max={2000}
                          step={100}
                          value={effectiveElo}
                          onChange={(event) => setElo(clampElo(Number(event.target.value)))}
                          aria-valuetext={`${effectiveElo}, ${eloTitle(effectiveElo)}`}
                        />

                        <div className="range-scale" aria-hidden="true">
                          <span>Est. 400 · Beginner</span>
                          <span>Est. 2000 · Master</span>
                        </div>

                        <div className="elo-presets" role="group" aria-label="Bot strength presets">
                          {ELO_PRESETS.map((preset) => (
                            <button
                              key={preset.elo}
                              type="button"
                              className={`elo-preset${
                                effectiveElo === preset.elo ? ' is-active' : ''
                              }`}
                              aria-pressed={effectiveElo === preset.elo}
                              onClick={() => setElo(preset.elo)}
                            >
                              <strong>{preset.elo}</strong>
                              <span>{preset.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="form-block">
                    <div className="form-block-head">
                      <span className="step-badge">2</span>
                      <div>
                        <h3>Who is playing?</h3>
                        <p>Leave a name blank to use a placeholder.</p>
                      </div>
                    </div>

                    <div className="name-fields">
                      <label className="name-field">
                        <span className="field-label">
                          <span className="role-dot role-dot-w" aria-hidden="true" />
                          White player
                          <span className="field-hint">Moves first</span>
                        </span>
                        <input
                          type="text"
                          value={localWhiteName}
                          onChange={(event) => setLocalWhiteName(cleanName(event.target.value))}
                          placeholder="Player 1"
                          maxLength={22}
                          autoComplete="off"
                          spellCheck={false}
                        />
                      </label>

                      <label className="name-field">
                        <span className="field-label">
                          <span className="role-dot role-dot-b" aria-hidden="true" />
                          Black player
                        </span>
                        <input
                          type="text"
                          value={localBlackName}
                          onChange={(event) => setLocalBlackName(cleanName(event.target.value))}
                          placeholder="Player 2"
                          maxLength={22}
                          autoComplete="off"
                          spellCheck={false}
                        />
                      </label>
                    </div>

                    <p className="local-note">
                      <Smartphone size={15} strokeWidth={2.3} aria-hidden="true" />
                      Pass the phone after each move. Undo takes back one move.
                    </p>
                  </div>
                )}

                <button type="submit" className="btn btn-primary btn-xl btn-block start-btn">
                  <Play size={19} fill="currentColor" strokeWidth={2} aria-hidden="true" />
                  Start game
                  <span className="start-btn-meta">{startSummary}</span>
                  <ArrowRight size={19} strokeWidth={2.6} aria-hidden="true" />
                </button>

                <p className="play-note">
                  <ShieldCheck size={15} strokeWidth={2.3} aria-hidden="true" />
                  No sign-up. Runs on this device.
                </p>
              </form>

              <aside className="play-aside" aria-label="Vertical Gravity Chess rules">
                <div className="aside-board-pattern" aria-hidden="true" />
                <PieceImage code="wq" className="aside-watermark aside-watermark-top" />
                <PieceImage code="bk" className="aside-watermark aside-watermark-bottom" />

                <div className="aside-content">
                  <span className="aside-kicker">Vertical Gravity Chess</span>
                  <h3>
                    Chess,
                    <br />
                    with gravity.
                  </h3>
                  <p>
                    Plan two squares ahead: where your piece moves, and where it lands.
                  </p>

                  <ul className="aside-list">
                    <li>
                      <CheckCircle2 size={18} strokeWidth={2.4} aria-hidden="true" />
                      Pawns march sideways
                    </li>
                    <li>
                      <CheckCircle2 size={18} strokeWidth={2.4} aria-hidden="true" />
                      All 8 columns fall after every move
                    </li>
                    <li>
                      <CheckCircle2 size={18} strokeWidth={2.4} aria-hidden="true" />
                      Kings must be safe after the drop
                    </li>
                    <li>
                      <CheckCircle2 size={18} strokeWidth={2.4} aria-hidden="true" />
                      Checkmate, promotion and draws all count
                    </li>
                  </ul>
                </div>

                <div className="aside-demo" aria-hidden="true">
                  <div className="aside-demo-stack">
                    <span className="aside-demo-cell">
                      <PieceImage code="wq" />
                    </span>
                    <span className="aside-demo-cell">
                      <PieceImage code="bn" />
                    </span>
                    <span className="aside-demo-cell">
                      <PieceImage code="wp" />
                    </span>
                  </div>
                  <span className="aside-demo-arrow">
                    <ArrowDown size={22} strokeWidth={2.6} />
                  </span>
                  <div className="aside-demo-text">
                    <strong>Before the fall</strong>
                    <span>Stacks close every gap, bottom to top.</span>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- */}
        {/*  Two modes                                                  */}
        {/* ---------------------------------------------------------- */}
        <section className="modes-section" id="modes" aria-labelledby="modes-title">
          <div className="container">
            <div className="section-heading" data-reveal>
              <span className="section-kicker">
                <span className="kicker-line" aria-hidden="true" />
                Two ways to play
              </span>
              <h2 id="modes-title">Play the bot or pass the phone.</h2>
            </div>

            <div className="mode-showcase">
              <article className="showcase-card showcase-bot" data-reveal>
                <div className="showcase-top">
                  <span className="showcase-icon" aria-hidden="true">
                    <Bot size={26} strokeWidth={2.1} />
                  </span>
                  <span className="showcase-tag">Solo</span>
                </div>
                <h3>Play Gravity Bot</h3>
                <p>
                  Pick a side and set the bot from 400 to 2000. Low ratings are quick and
                  loose. High ratings search deeper.
                </p>
                <ul className="showcase-list">
                  <li>
                    <Gauge size={16} strokeWidth={2.4} aria-hidden="true" />
                    Bot Strength (Est. Elo) from 400 to 2000
                  </li>
                  <li>
                    <Sparkles size={16} strokeWidth={2.4} aria-hidden="true" />
                    Think time stays off the board while you plan
                  </li>
                  <li>
                    <Trophy size={16} strokeWidth={2.4} aria-hidden="true" />
                    Undo your move and the bot reply
                  </li>
                </ul>
                <button
                  type="button"
                  className="btn btn-light btn-lg showcase-btn"
                  onClick={() => chooseMode('bot')}
                >
                  Set up vs Bot
                  <ArrowRight size={17} strokeWidth={2.5} aria-hidden="true" />
                </button>
              </article>

              <article className="showcase-card showcase-local" data-reveal style={revealDelay(90)}>
                <div className="showcase-top">
                  <span className="showcase-icon showcase-icon-warm" aria-hidden="true">
                    <Users size={26} strokeWidth={2.1} />
                  </span>
                  <span className="showcase-tag showcase-tag-warm">Couch play</span>
                </div>
                <h3>Share one phone</h3>
                <p>
                  Two players, one board. Tap a piece, tap a target, then pass the phone.
                </p>
                <ul className="showcase-list">
                  <li>
                    <MousePointerClick size={16} strokeWidth={2.4} aria-hidden="true" />
                    Tap-to-select and tap-to-move controls
                  </li>
                  <li>
                    <ArrowDown size={16} strokeWidth={2.4} aria-hidden="true" />
                    Board stays upright so gravity always pulls down
                  </li>
                  <li>
                    <Handshake size={16} strokeWidth={2.4} aria-hidden="true" />
                    Undo one move, resign or agree a draw
                  </li>
                </ul>
                <button
                  type="button"
                  className="btn btn-light btn-lg showcase-btn"
                  onClick={() => chooseMode('local')}
                >
                  Set up Pass &amp; Play
                  <ArrowRight size={17} strokeWidth={2.5} aria-hidden="true" />
                </button>
              </article>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- */}
        {/*  Rules                                                      */}
        {/* ---------------------------------------------------------- */}
        <section className="rules-section" id="rules" aria-labelledby="rules-title">
          <div className="container">
            <div className="section-heading" data-reveal>
              <span className="section-kicker">
                <span className="kicker-line" aria-hidden="true" />
                The new rules
              </span>
              <h2 id="rules-title">Same pieces. One big twist.</h2>
            </div>

            <ol className="turn-order" aria-label="Order of a turn" data-reveal>
              <li>
                <span className="turn-order-num">1</span>
                <strong>Pick a piece</strong>
                <span>See every legal destination on the current board.</span>
              </li>
              <li>
                <span className="turn-order-num">2</span>
                <strong>Move and capture</strong>
                <span>Move as usual. Pawns go sideways, not up the board.</span>
              </li>
              <li>
                <span className="turn-order-num">3</span>
                <strong>Gravity falls</strong>
                <span>Every column drops straight down toward the floor.</span>
              </li>
              <li>
                <span className="turn-order-num">4</span>
                <strong>Check your king</strong>
                <span>A move is illegal if your king is in check after the fall.</span>
              </li>
            </ol>

            <div className="rule-grid">
              <article className="rule-tile" data-reveal>
                <span className="rule-tile-icon" aria-hidden="true">
                  <ArrowLeftRight size={22} strokeWidth={2.2} />
                </span>
                <h3>Pawns march sideways</h3>
                <p>
                  White pawns move right, Black pawns move left. From their starting
                  column they may double-step. They capture one row up or down.
                </p>
              </article>

              <article className="rule-tile" data-reveal style={revealDelay(70)}>
                <span className="rule-tile-icon rule-tile-icon-gold" aria-hidden="true">
                  <ArrowDown size={22} strokeWidth={2.4} />
                </span>
                <h3>Every move triggers gravity</h3>
                <p>
                  Each column packs toward the floor and keeps its bottom-to-top order.
                  Pull a piece from under a stack and the whole stack falls.
                </p>
              </article>

              <article className="rule-tile" data-reveal style={revealDelay(140)}>
                <span className="rule-tile-icon" aria-hidden="true">
                  <ShieldCheck size={22} strokeWidth={2.2} />
                </span>
                <h3>Your king must survive the fall</h3>
                <p>
                  Rooks, bishops, queens, knights and kings move as in classic chess. A
                  move is legal only if your king is not attacked after gravity.
                </p>
              </article>

              <article className="rule-tile" data-reveal style={revealDelay(210)}>
                <span className="rule-tile-icon rule-tile-icon-gold" aria-hidden="true">
                  <Trophy size={22} strokeWidth={2.2} />
                </span>
                <h3>Promotion and endings</h3>
                <p>
                  A pawn on the far column promotes to a queen, rook, bishop or knight.
                  Checkmate wins. Stalemate, threefold repetition and insufficient
                  material are draws. No castling or en passant.
                </p>
              </article>
            </div>

            <div className="rules-band" data-reveal style={revealDelay(80)}>
              <div className="rules-band-head">
                <span className="rules-icon" aria-hidden="true">
                  <ShieldCheck size={24} strokeWidth={2.2} />
                </span>
                <div>
                  <h3>The board never flips.</h3>
                  <p>
                    The floor stays at the bottom on every screen. White starts on the
                    left, Black on the right.
                  </p>
                </div>
              </div>
              <ul className="rules-chips" aria-label="Supported rules">
                {[
                  'Sideways pawns',
                  'Column gravity',
                  'Post-gravity checks',
                  'Promotion',
                  'Checkmate',
                  'Stalemate',
                  'Threefold repetition',
                  'Insufficient material',
                ].map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <span className="brand-mark brand-mark-sm" aria-hidden="true">
              <PieceImage code="wn" />
            </span>
            <div>
              <strong>Gravity Chess</strong>
              <span>Vertical Gravity Chess. Classic pieces, new physics.</span>
            </div>
          </div>
          <p className="footer-note">Runs offline on this device.</p>
        </div>
      </footer>
    </div>
  );
}
