import { tc } from './fx'
import { Portrait } from './Portrait'
import { useState } from 'react'
import type { Call, Slot } from '../rules/types'
import {
  ALL_CALLS, ALL_RATINGS, ALL_SLOTS, callsForSlot, cardEntries, cardsUsingPlayer, filterCards, filterPlayers,
  playerEntries, ratingUses, type CardEntry, type DbFilter, type PlayerEntry,
} from '../engine/carddb'
import { loadTeams } from '../store'
import { TopBar, signed } from './common'

/** Read-only: every Player and every Rookie card. No collecting or unlocking. */
export function CardsScreen({ onBack }: { onBack: () => void }) {
  const teams = loadTeams()
  const [tab, setTab] = useState<'players' | 'cards'>('players')
  const [f, setF] = useState<DbFilter>({ team: null, slot: null, call: null, side: null })
  const [openPlayer, setOpenPlayer] = useState<PlayerEntry | null>(null)
  const [openCard, setOpenCard] = useState<CardEntry | null>(null)
  const cards = cardEntries(teams)
  const players = playerEntries(teams)

  if (openPlayer) {
    const { player, team } = openPlayer
    const uses = cardsUsingPlayer(player, team, teams)
    return (
      <main className="screen">
        <TopBar title={player.name} onBack={() => setOpenPlayer(null)} />
        <section className="card" style={{ borderColor: team.color }}>
          <Portrait name={player.name} slot={player.slot} size={96} color={team.color} />
          <h2 style={{ color: tc(team.color) }}>{player.slot} · {team.name}</h2>
          <p className="muted">
            <span className="stars">{'★'.repeat(player.stars)}</span> {player.stars} Stars{player.pro ? ` · Pro: ${player.pro}` : ''} · {player.club || 'no club'} ·{' '}
            {player.bench ? 'Bench (not in Rookie games)' : 'Starter'}
          </p>
          <table className="lab-table">
            <tbody>
              {ALL_RATINGS.map((k) => (
                <tr key={k} className={player.ratings[k] === undefined ? 'muted' : ''}>
                  <td>{k}</td><td>{player.ratings[k] === undefined ? '—' : signed(player.ratings[k]!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">Plays in: {callsForSlot(player.slot).join(', ') || '—'}</p>
        </section>
        <section className="card">
          <h2>Cards that use {player.name.split(' ')[0]}'s numbers</h2>
          {uses.length === 0 && <p className="muted">None. (Every card for {callsForSlot(player.slot).join('/') || 'those calls'} still adds to the call number.)</p>}
          {uses.map((u, i) => (
            <button key={i} className="playcard" onClick={() => { setOpenPlayer(null); setOpenCard(u.entry) }}>
              <b>{u.entry.card.name}</b>
              <span className="cardmeta">uses {u.key} {signed(player.ratings[u.key] ?? 0)} · {u.inDeck ? `in the ${team.short} deck` : `not in the ${team.short} deck`}</span>
              <span className="cardtext">{u.entry.card.text}</span>
            </button>
          ))}
        </section>
      </main>
    )
  }

  if (openCard) {
    const { card, decks } = openCard
    const uses = ratingUses(card)
    return (
      <main className="screen">
        <TopBar title={card.name} onBack={() => setOpenCard(null)} />
        <section className="card">
          <h2>{card.side === 'offense' ? 'Offense' : 'Defense'} card</h2>
          <p className="big-text">"{card.text}"</p>
          <table className="lab-table">
            <tbody>
              <tr><td>Cost</td><td>{card.cost ? `${card.cost} Momentum` : 'free'}</td></tr>
              <tr><td>Fits</td><td>{card.useWith.join(', ')}</td></tr>
              {uses.map((u, i) => <tr key={i}><td>Uses</td><td>{u.key} of {u.who}</td></tr>)}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h2>In these decks</h2>
          {teams.map((t) => {
            const d = decks.find((x) => x.teamId === t.id)
            return (
              <div className="partrow" key={t.id}>
                <span style={{ color: tc(t.color) }}>{t.name}</span>
                <b>{d ? `${d.copies} ${d.copies === 1 ? 'copy' : 'copies'}` : '—'}</b>
              </div>
            )
          })}
        </section>
      </main>
    )
  }

  const shownPlayers = filterPlayers(players, f)
  const shownCards = filterCards(cards, f)
  const sel = <K extends keyof DbFilter>(key: K, label: string, options: { v: string; t: string }[]) => (
    <label>
      {label}
      <select value={f[key] ?? ''} onChange={(e) => setF({ ...f, [key]: e.target.value || null })}>
        <option value="">All</option>
        {options.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
      </select>
    </label>
  )

  return (
    <main className="screen">
      <TopBar title="Cards" onBack={onBack} />
      <div className="seg">
        <button className={tab === 'players' ? 'on' : ''} onClick={() => setTab('players')}>Players ({shownPlayers.length})</button>
        <button className={tab === 'cards' ? 'on' : ''} onClick={() => setTab('cards')}>Play cards ({shownCards.length})</button>
      </div>
      <section className="card db-filters">
        {sel('team', 'Team', teams.map((t) => ({ v: t.id, t: t.name })))}
        {sel('slot', 'Position', ALL_SLOTS.map((s: Slot) => ({ v: s, t: s })))}
        {sel('call', 'Call', ALL_CALLS.map((c: Call) => ({ v: c, t: c })))}
        {sel('side', 'Type', [{ v: 'offense', t: 'Offense' }, { v: 'defense', t: 'Defense' }])}
      </section>

      {tab === 'players' && (
        <div className="playerlist">
          {shownPlayers.length === 0 && <p className="muted">No Players match.</p>}
          {shownPlayers.map((e) => (
            <button key={e.team.id + e.player.id} className="player" style={{ borderLeft: `6px solid ${e.team.color}` }} onClick={() => setOpenPlayer(e)}>
              <span className="slot">{e.player.slot}</span>
              <span className="pname">
                <Portrait name={e.player.name} slot={e.player.slot} size={36} color={e.team.color} />
                {e.player.name}{e.player.bench ? ' (bench)' : ''}
                <span className="pmeta">
                  <span className="stars" aria-label={`${e.player.stars} Stars`}>{'★'.repeat(e.player.stars)}</span>
                  {e.player.club ? ` · ${e.player.club}` : ''}
                </span>
              </span>
              <span className="db-team" style={{ background: e.team.color }}>{e.team.short}</span>
            </button>
          ))}
        </div>
      )}
      {tab === 'cards' && (
        <div className="cardlist">
          {shownCards.length === 0 && <p className="muted">No cards match.</p>}
          {shownCards.map((e) => (
            <button key={e.card.id} className="playcard" onClick={() => setOpenCard(e)}>
              <b>{e.card.name}</b>
              <span className="cardmeta">
                {e.card.side === 'offense' ? 'Offense' : 'Defense'} · {e.card.useWith.join('/')} · cost {e.card.cost} ·{' '}
                {e.decks.map((d) => `${teams.find((t) => t.id === d.teamId)?.short ?? d.team} ×${d.copies}`).join(', ')}
              </span>
              <span className="cardtext">{e.card.text}</span>
            </button>
          ))}
        </div>
      )}
    </main>
  )
}
