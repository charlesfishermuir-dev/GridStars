import { useEffect, useMemo, useState } from 'react'
import { replay } from './engine/game'
import { canRedraw, withFreshHands } from './engine/hands'
import { activeMs } from './engine/playtest'
import type { Action, GameOverInfo, GameSetup, SavedGame } from './engine/types'
import {
  loadCurrent, loadHistory, loadPrefs, loadSeasons, removeFromHistory, saveCurrent, savePrefs, setInSeason, startNewSeason,
  upsertHistory, type Prefs,
} from './store'
import { GameOver } from './ui/GameOver'
import { History } from './ui/History'
import { Home } from './ui/Home'
import { NewGame } from './ui/NewGame'
import { PlayFlow } from './ui/PlayFlow'
import { ResultView } from './ui/ResultView'
import { Scoreboard } from './ui/Scoreboard'
import { SettingsScreen } from './ui/SettingsScreen'
import { SeasonScreen } from './ui/SeasonScreen'
import { LabScreen } from './ui/LabScreen'
import { CardsScreen } from './ui/CardsScreen'
import { StatsScreen } from './ui/StatsScreen'
import { setSoundOn, sfx } from './ui/sound'
import { setPortraitsOn } from './ui/Portrait'

export type Screen =
  | { name: 'home' }
  | { name: 'new' }
  | { name: 'board' }
  | { name: 'play' }
  | { name: 'result' }
  | { name: 'stats' }
  | { name: 'over' }
  | { name: 'history' }
  | { name: 'past'; id: string }
  | { name: 'pastStats'; id: string }
  | { name: 'settings' }
  | { name: 'season' }
  | { name: 'lab' }
  | { name: 'cards' }

const blankInfo: GameOverInfo = { venue: 'Home', teachMin: '', kidAgain: 'n/a', parentAgain: 'n/a', emails: '', notes: '' }

/**
 * A game against the computer saved before real hands existed: deal fresh hands now, from this play on.
 * (Earlier plays are left exactly as they were.)
 */
function withHands(g: SavedGame | null): SavedGame | null {
  if (!g) return g
  const fixed = withFreshHands(g, Math.floor(Math.random() * 2 ** 31))
  if (fixed !== g) saveCurrent(fixed)
  return fixed
}

export default function App() {
  const [game, setGameRaw] = useState<SavedGame | null>(() => withHands(loadCurrent()))
  const [history, setHistory] = useState<SavedGame[]>(() => loadHistory())
  const [prefs, setPrefsRaw] = useState<Prefs>(() => loadPrefs())
  const [seasons, setSeasons] = useState(() => loadSeasons())
  const [screen, setScreen] = useState<Screen>(() => {
    const g = loadCurrent()
    if (!g) return { name: 'home' }
    return g.finished ? { name: 'over' } : { name: 'board' }
  })

  const state = useMemo(() => (game ? replay(game.setup, game.actions) : null), [game])

  // Save after every change, so a refresh or closed tab never loses a game.
  const setGame = (g: SavedGame | null) => {
    setGameRaw(g)
    saveCurrent(g)
    if (g?.finished) {
      const wasInHistory = loadHistory().some((h) => h.setup.id === g.setup.id)
      setHistory(upsertHistory(g))
      // A newly finished game joins the current season automatically.
      if (!wasInHistory && !seasons.past.some((s) => s.gameIds.includes(g.setup.id))) setSeasons(setInSeason(g.setup.id, true))
    }
  }
  const setPrefs = (p: Prefs) => {
    setPrefsRaw(p)
    savePrefs(p)
  }

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  useEffect(() => setSoundOn(prefs.sound), [prefs.sound])
  // set during render, so screens drawn right after the switch already use it
  setPortraitsOn(prefs.portraits)

  const startGame = (setup: GameSetup) => {
    setGame({
      setup,
      actions: [],
      timer: { startedAt: Date.now(), pausedAt: null, pausedMs: 0, endedAt: null },
      info: { ...blankInfo },
      finished: false,
    })
    setScreen({ name: 'board' })
  }

  /** Adds a play/punt/field goal (or several: computer vs computer). Returns false if the engine refused it. */
  const commit = (action: Action | Action[]): boolean => {
    if (!game) return false
    const at = activeMs(game.timer)
    const actions = [...game.actions, ...(Array.isArray(action) ? action : [action]).map((a) => ({ ...a, at }))]
    let next
    try {
      next = replay(game.setup, actions)
    } catch (err) {
      alertSoft(String(err))
      return false
    }
    const over = next.phase === 'over'
    const timer = { ...game.timer }
    if (over) {
      if (timer.pausedAt !== null) {
        timer.pausedMs += Date.now() - timer.pausedAt
        timer.pausedAt = null
      }
      timer.endedAt = Date.now()
    }
    setGame({ ...game, actions, timer, finished: over })
    return true
  }

  const undo = () => {
    if (!game || game.actions.length === 0) return
    const wasFinished = game.finished
    const timer = { ...game.timer }
    if (timer.endedAt !== null) {
      // time spent on the Game Over screen doesn't count as play time
      timer.pausedMs += Date.now() - timer.endedAt
      timer.endedAt = null
    }
    setGame({ ...game, actions: game.actions.slice(0, -1), finished: false, timer })
    if (wasFinished) setHistory(removeFromHistory(game.setup.id))
    setScreen({ name: 'board' })
  }

  const togglePause = () => {
    if (!game) return
    const t = { ...game.timer }
    if (t.pausedAt === null) t.pausedAt = Date.now()
    else {
      t.pausedMs += Date.now() - t.pausedAt
      t.pausedAt = null
    }
    setGame({ ...game, timer: t })
  }

  const updateInfo = (info: GameOverInfo) => game && setGame({ ...game, info })
  const updatePastInfo = (g: SavedGame, info: GameOverInfo) => {
    const updated = { ...g, info }
    setHistory(upsertHistory(updated))
    if (game?.setup.id === g.setup.id) setGameRaw(updated), saveCurrent(updated)
  }

  const go = (s: Screen) => setScreen(s)

  switch (screen.name) {
    case 'new':
      return <NewGame onStart={startGame} onBack={() => go({ name: 'home' })} />
    case 'settings':
      return <SettingsScreen prefs={prefs} setPrefs={setPrefs} onLab={() => go({ name: 'lab' })} onBack={() => go(game && !game.finished ? { name: 'board' } : { name: 'home' })} />
    case 'history':
      return (
        <History
          games={history} onOpen={(id) => go({ name: 'past', id })} onBack={() => go({ name: 'home' })}
          seasonName={seasons.current.name} inSeason={(id) => seasons.current.gameIds.includes(id)}
          onToggleSeason={(id, on) => setSeasons(setInSeason(id, on))}
        />
      )
    case 'cards':
      return <CardsScreen onBack={() => go({ name: 'home' })} />
    case 'lab':
      return <LabScreen onBack={() => go({ name: 'settings' })} />
    case 'season':
      return (
        <SeasonScreen
          seasons={seasons} history={history} onBack={() => go({ name: 'home' })}
          onNewSeason={() => setSeasons(startNewSeason())}
        />
      )
    case 'past':
    case 'pastStats': {
      const g = history.find((h) => h.setup.id === screen.id)
      if (!g) return <Home hasGame={!!game && !game.finished} go={go} />
      const st = replay(g.setup, g.actions)
      if (screen.name === 'pastStats')
        return <StatsScreen setup={g.setup} state={st} onBack={() => go({ name: 'past', id: g.setup.id })} />
      return (
        <GameOver
          game={g} state={st} past
          onInfo={(info) => updatePastInfo(g, info)}
          onStats={() => go({ name: 'pastStats', id: g.setup.id })}
          onDone={() => go({ name: 'history' })}
        />
      )
    }
  }

  if (!game || !state || screen.name === 'home') {
    return <Home hasGame={!!game && !game.finished} go={go} />
  }

  switch (screen.name) {
    case 'play':
      return (
        <PlayFlow
          setup={game.setup} state={state} checkMath={prefs.checkMath} showDiceGrid={prefs.showDiceGrid}
          setCheckMath={(v) => setPrefs({ ...prefs, checkMath: v })}
          onCommit={(a) => commit(a) && go({ name: 'result' })}
          onCancel={() => go({ name: 'board' })}
        />
      )
    case 'result':
      return (
        <ResultView
          setup={game.setup} state={state}
          onNext={() => go(state.phase === 'over' ? { name: 'over' } : { name: 'board' })}
          onUndo={undo}
        />
      )
    case 'stats':
      return <StatsScreen setup={game.setup} state={state} onBack={() => go(game.finished ? { name: 'over' } : { name: 'board' })} />
    case 'over':
      if (!game.finished) break
      return (
        <GameOver
          game={game} state={state}
          onInfo={updateInfo}
          onStats={() => go({ name: 'stats' })}
          onUndo={undo}
          onDone={() => {
            setGame(null)
            go({ name: 'home' })
          }}
        />
      )
  }

  return (
    <Scoreboard
      game={game} state={state}
      sound={prefs.sound} onSound={() => {
        // turned on inside the tap itself, so phones allow the sound
        setSoundOn(!prefs.sound)
        if (!prefs.sound) sfx('whistle')
        setPrefs({ ...prefs, sound: !prefs.sound })
      }}
      onPlay={() => go({ name: 'play' })}
      onKick={(a) => commit(a) && go({ name: 'result' })}
      onSim={(as) => commit(as) && go({ name: 'over' })}
      onRedraw={(side) => {
        // The one redraw, before the first snap. It changes only the deal, so replay stays exact.
        const hs = game.setup.hands
        if (!hs || !canRedraw(game.setup, game.actions.length, side)) return
        const redraw: [boolean, boolean] = [...(hs.redraw ?? [false, false])] as [boolean, boolean]
        redraw[side] = true
        setGame({ ...game, setup: { ...game.setup, hands: { ...hs, redraw } } })
      }}
      onUndo={undo}
      onPause={togglePause}
      go={go}
      onAbandon={() => {
        setGame(null)
        go({ name: 'home' })
      }}
    />
  )
}

function alertSoft(msg: string) {
  console.error(msg)
}
