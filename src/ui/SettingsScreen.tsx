import { clampStars } from '../engine/stars'
import { useState } from 'react'
import { rookie, settings as defaults } from '../rules/rookie-v0.3.1'
import type { Player, RatingKey, Settings, Slot, Team } from '../rules/types'
import { loadSettings, loadTeams, saveSettings, saveTeams, type Prefs } from '../store'
import { TopBar } from './common'

const RATING_KEYS: RatingKey[] = ['SHORT', 'DEEP', 'RUN', 'RUN STOP', 'BLITZ', 'COVER', 'KICK', 'READ', 'YAC', 'CONTEST', 'BLOCK', 'BALL']
const SLOTS: Slot[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'K', 'DL', 'LB', 'CB', 'S']

/** The knobs shown on screen. Everything else is changed in src/rules/rookie-v0.3.1.ts. */
const KNOBS: { key: keyof Settings; label: string; min: number; max: number }[] = [
  { key: 'matchupBonus', label: 'Matchup bonus', min: 0, max: 6 },
  { key: 'drivesPerTeam', label: 'Drives per team', min: 1, max: 8 },
  { key: 'momentumCap', label: 'Momentum cap', min: 1, max: 6 },
  { key: 'momentumPerDrive', label: 'Momentum per drive', min: 0, max: 3 },
]

export function SettingsScreen({ prefs, setPrefs, onBack, onLab }: {
  prefs: Prefs; setPrefs: (p: Prefs) => void; onBack: () => void; onLab: () => void
}) {
  const [settings, setSettings] = useState(loadSettings)
  const [teams, setTeams] = useState<Team[]>(loadTeams)
  const [editing, setEditing] = useState<string | null>(null)

  const setKnob = (key: keyof Settings, value: number) => {
    const next = { ...settings, [key]: value }
    setSettings(next)
    const changed: Partial<Settings> = {}
    for (const k of KNOBS) if (next[k.key] !== defaults[k.key]) (changed as Record<string, unknown>)[k.key] = next[k.key]
    if (next.handRule !== defaults.handRule) changed.handRule = next.handRule
    if (next.onsideKick !== defaults.onsideKick) changed.onsideKick = next.onsideKick
    saveSettings(Object.keys(changed).length ? changed : null)
  }

  /** On/off rules (not numbers): saved only when different from the rules file. */
  const setRule = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch }
    setSettings(next)
    const saved: Partial<Settings> = {}
    for (const k of KNOBS) if (next[k.key] !== defaults[k.key]) (saved as Record<string, unknown>)[k.key] = next[k.key]
    if (next.handRule !== defaults.handRule) saved.handRule = next.handRule
    if (next.onsideKick !== defaults.onsideKick) saved.onsideKick = next.onsideKick
    saveSettings(Object.keys(saved).length ? saved : null)
  }

  const updateTeam = (t: Team) => {
    const next = teams.map((x) => (x.id === t.id ? t : x))
    setTeams(next)
    saveTeams(next)
  }

  const team = teams.find((t) => t.id === editing)

  return (
    <main className="screen">
      <TopBar title="Settings" onBack={editing ? () => setEditing(null) : onBack} />

      {!team && (
        <>
          <section className="card">
            <h2>Rules for new games</h2>
            <p className="muted">{rookie.version}. Changes apply to the next new game; each game keeps the settings it started with.</p>
            {KNOBS.map((k) => (
              <div className="stepper" key={k.key}>
                <span>{k.label}{settings[k.key] !== defaults[k.key] ? ' ✱' : ''}</span>
                <button onClick={() => setKnob(k.key, Math.max(k.min, (settings[k.key] as number) - 1))}>−</button>
                <b>{k.key === 'matchupBonus' ? `+${settings[k.key]}` : String(settings[k.key])}</b>
                <button onClick={() => setKnob(k.key, Math.min(k.max, (settings[k.key] as number) + 1))}>+</button>
              </div>
            ))}
            <label className="check">
              <input type="checkbox" checked={settings.handRule === 'refill'} onChange={(e) => setRule({ handRule: e.target.checked ? 'refill' : 'classic' })} />
              Refill and Earn cards{settings.handRule !== defaults.handRule ? ' ✱' : ''}
            </label>
            <p className="muted">
              {settings.handRule === 'refill'
                ? 'Each new drive, both coaches draw up to 4 cards. The offense draws 1 after a first down or touchdown; the defense draws 1 after a sack, turnover or 4th-down stop.'
                : 'Old rule: each new drive, both coaches draw 1 card.'}
            </p>
            <label className="check">
              <input type="checkbox" checked={!!settings.onsideKick} onChange={(e) => setRule({ onsideKick: e.target.checked })} />
              Onside kicks{settings.onsideKick !== defaults.onsideKick ? ' ✱' : ''}
            </label>
            <p className="muted">After a touchdown, a team that's still behind may try one onside kick per game: roll a 6 to keep the ball at the 50 with an extra drive.</p>
            <button className="ghost" onClick={() => { setSettings({ ...defaults }); saveSettings(null) }}>Reset to rules file</button>
          </section>

          <section className="card">
            <h2>Play flow</h2>
            <label className="check">
              <input type="checkbox" checked={prefs.checkMath} onChange={(e) => setPrefs({ ...prefs, checkMath: e.target.checked })} />
              "Check my math" on
            </label>
            <label className="check">
              <input type="checkbox" checked={prefs.showDiceGrid} onChange={(e) => setPrefs({ ...prefs, showDiceGrid: e.target.checked })} />
              Show the dice grid before the roll
            </label>
            <p className="muted">The dice grid only shows when "Check my math" is off.</p>
            <label className="check">
              <input type="checkbox" checked={prefs.portraits} onChange={(e) => setPrefs({ ...prefs, portraits: e.target.checked })} />
              Show player portraits
            </label>
            <p className="muted">Players without a portrait (or with this off) show their position in a team-color circle.</p>
          </section>

          <section className="card">
            <h2>Teams and rosters</h2>
            {teams.map((t) => (
              <button key={t.id} className="big" style={{ borderColor: t.color }} onClick={() => setEditing(t.id)}>
                {t.name}
              </button>
            ))}
            <button className="ghost" onClick={() => {
              if (window.confirm('Put every team back to the rules file version?')) {
                saveTeams(null)
                setTeams(structuredClone(rookie.teams))
              }
            }}>Reset teams to rules file</button>
          </section>

          {/* Grown-ups only: kept small so kids don't wander in. */}
          <button className="ghost lab-link" onClick={onLab}>Lab</button>
        </>
      )}

      {team && <TeamEditor team={team} onChange={updateTeam} />}
    </main>
  )
}

function TeamEditor({ team, onChange }: { team: Team; onChange: (t: Team) => void }) {
  const setPlayer = (id: string, p: Player) => onChange({ ...team, players: team.players.map((x) => (x.id === id ? p : x)) })
  const starStars = team.players.filter((p) => !p.bench).reduce((n, p) => n + p.stars, 0)
  return (
    <>
      <section className="card">
        <label>Team name <input value={team.name} onChange={(e) => onChange({ ...team, name: e.target.value })} /></label>
        <label>Short name (for "Hawks 32") <input value={team.short} onChange={(e) => onChange({ ...team, short: e.target.value })} /></label>
        <label>Color <input type="color" value={team.color} onChange={(e) => onChange({ ...team, color: e.target.value })} /></label>
        <p className="muted">Starters total {starStars} Stars. Blank rating = no rating (counts as 0).</p>
      </section>
      {team.players.map((p) => (
        <section className="card player-edit" key={p.id}>
          <div className="row">
            <select value={p.slot} onChange={(e) => setPlayer(p.id, { ...p, slot: e.target.value as Slot })}>
              {SLOTS.map((s) => <option key={s}>{s}</option>)}
            </select>
            <input className="grow" value={p.name} onChange={(e) => setPlayer(p.id, { ...p, name: e.target.value })} />
          </div>
          <div className="row">
            <label>Club <input value={p.club} onChange={(e) => setPlayer(p.id, { ...p, club: e.target.value })} /></label>
            <label>Stars (1–5) <input type="number" inputMode="numeric" min={1} max={5} value={p.stars} onChange={(e) => setPlayer(p.id, { ...p, stars: clampStars(Number(e.target.value)) })} /></label>
            <label className="check"><input type="checkbox" checked={p.bench} onChange={(e) => setPlayer(p.id, { ...p, bench: e.target.checked })} /> Bench</label>
          </div>
          <div className="ratings">
            {RATING_KEYS.map((k) => (
              <label key={k}>
                {k}
                <input
                  type="number" inputMode="numeric" value={p.ratings[k] ?? ''}
                  onChange={(e) => {
                    const ratings = { ...p.ratings }
                    if (e.target.value === '') delete ratings[k]
                    else ratings[k] = Number(e.target.value)
                    setPlayer(p.id, { ...p, ratings })
                  }}
                />
              </label>
            ))}
          </div>
        </section>
      ))}
    </>
  )
}
