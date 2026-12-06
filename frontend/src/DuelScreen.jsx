import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, Copy, Flag, LoaderCircle, Swords, Trophy, Users } from 'lucide-react'
import { createConsumer } from '@rails/actioncable'
import { createPuzzle, DIFFICULTIES, formatTime } from './sudoku'
import { API_BASE, apiFetch } from './api'

const copyGrid = (grid) => grid.map((line) => [...line])

function initialBoard(match, userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(`sudoku-duel-${match.room_code}-${userId}`) || 'null')
    if (saved?.length === 9) return saved
  } catch { /* start from the shared puzzle when local progress is unavailable */ }
  return copyGrid(match.puzzle)
}

export default function DuelScreen({ user, onBack }) {
  const [difficulty, setDifficulty] = useState('easy')
  const [joinCode, setJoinCode] = useState('')
  const [match, setMatch] = useState(null)
  const [board, setBoard] = useState(null)
  const [selected, setSelected] = useState([0, 0])
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const finishPending = useRef(false)
  const codeLoaded = useRef('')

  const applyMatch = useCallback((data) => {
    if (codeLoaded.current !== data.room_code) {
      codeLoaded.current = data.room_code
      setBoard(initialBoard(data, user.id))
      setSelected([0, 0])
    }
    setMatch(data)
  }, [user.id])

  const request = useCallback(async (path, options) => {
    const response = await apiFetch(path, options)
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || data.errors?.join(', ') || 'Не удалось выполнить запрос')
    return data
  }, [])

  const createRoom = async () => {
    setBusy(true)
    setError('')
    try {
      const puzzle = createPuzzle(difficulty)
      const data = await request('/duels', {
        method: 'POST',
        body: JSON.stringify({ difficulty, puzzle: puzzle.puzzle, solution: puzzle.solution }),
      })
      applyMatch(data)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  const joinRoom = async (event) => {
    event.preventDefault()
    if (joinCode.trim().length < 6) return setError('Введите шестизначный код комнаты')
    setBusy(true)
    setError('')
    try {
      const data = await request(`/duels/${encodeURIComponent(joinCode.trim().toUpperCase())}/join`, { method: 'POST' })
      applyMatch(data)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!match?.room_code) return undefined
    let alive = true
    const load = async () => {
      try {
        const data = await request(`/duels/${encodeURIComponent(match.room_code)}`)
        if (alive) setMatch(data)
      } catch (requestError) {
        if (alive) setError(requestError.message)
      }
    }
    const timer = setInterval(load, 1800)
    const cableUrl = `${API_BASE.replace(/\/api\/v1\/?$/, '').replace(/^http/, 'ws')}/cable`
    const consumer = createConsumer(cableUrl)
    const subscription = consumer.subscriptions.create({ channel: 'DuelChannel', room_code: match.room_code }, {
      received: (data) => { if (alive) setMatch(data) },
    })
    return () => {
      alive = false
      clearInterval(timer)
      subscription.unsubscribe()
      consumer.disconnect()
    }
  }, [match?.room_code, request])

  useEffect(() => {
    if (!match?.started_at || match.status !== 'active') return undefined
    const update = () => setElapsed(Math.max(0, Math.floor((Date.now() - Date.parse(match.started_at)) / 1000)))
    update()
    const timer = setInterval(update, 1000)
    return () => clearInterval(timer)
  }, [match?.started_at, match?.status])

  useEffect(() => {
    if (!match || !board) return
    localStorage.setItem(`sudoku-duel-${match.room_code}-${user.id}`, JSON.stringify(board))
  }, [board, match?.room_code, user.id])

  const isPlayerOne = Number(match?.player_one?.id) === Number(user.id)
  const myPlayer = match ? (isPlayerOne ? match.player_one : match.player_two) : null
  const hasFinished = Boolean(myPlayer?.finished)
  const won = Number(match?.winner_id) === Number(user.id)
  const progress = useMemo(() => board?.flat().filter(Boolean).length || 0, [board])

  const enterValue = (value) => {
    if (!match || !board || match.status !== 'active' || hasFinished) return
    const [row, column] = selected
    if (match.puzzle[row][column]) return
    const next = copyGrid(board)
    next[row][column] = value
    setBoard(next)
    const completelyFilled = next.every((line) => line.every((cell) => cell > 0))
    if (completelyFilled && !finishPending.current) {
      finishPending.current = true
      request(`/duels/${encodeURIComponent(match.room_code)}/finish`, {
        method: 'POST',
        body: JSON.stringify({ board: next }),
      }).then(setMatch).catch((requestError) => setError(requestError.message)).finally(() => { finishPending.current = false })
    }
  }

  useEffect(() => {
    if (!match || match.status !== 'active' || hasFinished || match.status === 'finished') return undefined
    const onKeyDown = (event) => {
      if (event.target instanceof HTMLInputElement) return
      if (/^[1-9]$/.test(event.key)) enterValue(Number(event.key))
      else if (event.key === 'Backspace' || event.key === 'Delete' || event.key === '0') enterValue(0)
      else if (event.key.startsWith('Arrow')) {
        event.preventDefault()
        const delta = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key]
        setSelected(([row, column]) => [Math.max(0, Math.min(8, row + delta[0])), Math.max(0, Math.min(8, column + delta[1]))])
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [match, board, selected, hasFinished])

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(match.room_code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch { setError('Не удалось скопировать код — выделите его и скопируйте вручную') }
  }

  const leaveRoom = () => {
    setMatch(null)
    setBoard(null)
    setError('')
    codeLoaded.current = ''
    finishPending.current = false
  }

  return (
    <main className="app-shell duel-shell">
      <header className="topbar duel-topbar">
        <a className="brand" href="#top" aria-label="Sudoku Club"><span className="brand-mark"><span>9</span><span>×</span><span>9</span></span><span className="brand-name">sudoku<span>club</span></span></a>
        <span className="duel-user"><i>{user.name?.charAt(0).toUpperCase()}</i>{user.name}</span>
        <button className="duel-back" onClick={onBack}><ArrowLeft size={15} /> К игре</button>
      </header>

      <section className="duel-intro">
        <div className="eyebrow"><Swords size={14} /> ИГРА НА СКОРОСТЬ</div>
        <h1>Дуэль <span>1 на 1</span></h1>
        <p>Решайте одну и ту же судоку одновременно. Первое правильное решение определит победителя.</p>
      </section>

      {!match && <section className="duel-lobby">
        <article className="duel-option-card">
          <span className="duel-card-icon"><Swords size={20} /></span>
          <div className="section-kicker">СОЗДАТЬ КОМНАТУ</div>
          <h2>Пригласите соперника</h2>
          <p>Выберите сложность и отправьте другу код комнаты.</p>
          <label className="duel-label">Сложность
            <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
              {Object.entries(DIFFICULTIES).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
            </select>
          </label>
          <button className="primary-button duel-primary" onClick={createRoom} disabled={busy}>{busy ? <LoaderCircle className="duel-spin" size={16} /> : <Users size={16} />} Создать дуэль</button>
        </article>
        <article className="duel-option-card">
          <span className="duel-card-icon mint"><Users size={20} /></span>
          <div className="section-kicker">ПРИСОЕДИНИТЬСЯ</div>
          <h2>Введите код комнаты</h2>
          <p>Попросите соперника поделиться шестизначным кодом.</p>
          <form onSubmit={joinRoom}>
            <label className="duel-label">Код комнаты
              <input value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="Например, A7K3NP" maxLength={6} />
            </label>
            <button className="primary-button duel-primary" type="submit" disabled={busy}>{busy ? <LoaderCircle className="duel-spin" size={16} /> : <ArrowLeft className="duel-join-arrow" size={16} />} Войти в комнату</button>
          </form>
        </article>
        {error && <p className="duel-error">{error}</p>}
      </section>}

      {match && match.status === 'waiting' && <section className="duel-waiting">
        <div className="duel-waiting-icon"><Users size={25} /></div>
        <div className="section-kicker">КОМНАТА СОЗДАНА</div>
        <h2>Ждём соперника</h2>
        <p>Отправьте этот код второму игроку. Дуэль начнётся, когда он присоединится.</p>
        <button className="duel-code-button" onClick={copyCode}><b>{match.room_code}</b>{copied ? <Check size={17} /> : <Copy size={17} />}</button>
        <span className="duel-waiting-meta">{DIFFICULTIES[match.difficulty]?.label} · код можно ввести на другом компьютере</span>
        {error && <p className="duel-error">{error}</p>}
        <button className="text-button" onClick={leaveRoom}>Отменить и вернуться</button>
      </section>}

      {match && match.status !== 'waiting' && board && <section className="duel-arena">
        <div className="duel-arena-top">
          <div><div className="section-kicker">КОМНАТА {match.room_code}</div><h2>{match.status === 'finished' ? 'Дуэль завершена' : 'Решайте быстрее соперника'}</h2></div>
          <span className={`duel-status ${match.status === 'finished' ? 'done' : ''}`}><i />{match.status === 'finished' ? 'ИТОГ' : hasFinished ? 'РЕШЕНО · ЖДЁМ СОПЕРНИКА' : 'ДУЭЛЬ ИДЁТ'}</span>
        </div>

        <div className="duel-scoreboard">
          {[match.player_one, match.player_two].map((player) => {
            const me = Number(player?.id) === Number(user.id)
            const playerWon = Number(match.winner_id) === Number(player?.id)
            const seconds = player?.elapsed_seconds ?? (me ? elapsed : null)
            return <article className={`duel-player-card ${me ? 'is-me' : ''} ${playerWon ? 'is-winner' : ''}`} key={player.id}>
              <span className="duel-avatar">{player.name?.charAt(0).toUpperCase()}</span>
              <div><small>{me ? 'ВЫ' : 'СОПЕРНИК'}</small><b>{player.name}</b></div>
              <strong>{seconds == null ? '--:--' : formatTime(seconds)}</strong>
              {player.finished && <span className="duel-finished">{playerWon ? <Trophy size={13} /> : <Check size={13} />}{playerWon ? 'Победитель' : 'Решено'}</span>}
            </article>
          })}
        </div>

        {match.status === 'finished' ? <div className={`duel-result ${won ? 'win' : 'loss'}`}>
          {won ? <Trophy size={22} /> : <Flag size={22} />}
          <div><b>{won ? 'Вы победили!' : `${match.winner_name || 'Соперник'} победил`}</b><span>{match.player_one.name} — {formatTime(match.player_one.elapsed_seconds)} · {match.player_two.name} — {formatTime(match.player_two.elapsed_seconds)}</span></div>
        </div> : hasFinished ? <div className="duel-result waiting-result"><Check size={21} /><div><b>Вы решили за {formatTime(myPlayer.elapsed_seconds)}</b><span>Соперник продолжает. Итоговые времена появятся после его решения.</span></div></div> : Number(match.winner_id) !== Number(user.id) && match.winner_id ? <div className="duel-result waiting-result"><Trophy size={21} /><div><b>{match.winner_name || 'Соперник'} решил первым</b><span>Решите поле, чтобы завершить дуэль и увидеть оба времени.</span></div></div> : null}

        <div className="duel-play-area">
          <div className="duel-board" role="grid" aria-label="Поле дуэли">
            {board.map((line, row) => line.map((value, column) => {
              const fixed = Boolean(match.puzzle[row][column])
              const activeCell = selected[0] === row && selected[1] === column
              return <button type="button" role="gridcell" key={`${row}-${column}`} disabled={fixed || hasFinished || match.status === 'finished'} onClick={() => setSelected([row, column])} className={`duel-cell ${fixed ? 'fixed' : ''} ${activeCell ? 'selected' : ''} ${column % 3 === 2 && column !== 8 ? 'box-right' : ''} ${row % 3 === 2 && row !== 8 ? 'box-bottom' : ''}`}>{value || ''}</button>
            }))}
          </div>
          <aside className="duel-controls">
            <div className="duel-clock"><span className="section-kicker">ВАШЕ ВРЕМЯ</span><b>{formatTime(hasFinished ? myPlayer.elapsed_seconds : elapsed)}</b><small>Заполнено {progress} из 81 клеток</small></div>
            <div className="duel-number-pad">{Array.from({ length: 9 }, (_, index) => index + 1).map((number) => <button type="button" key={number} onClick={() => enterValue(number)} disabled={hasFinished || match.status === 'finished'}>{number}</button>)}</div>
            <button type="button" className="duel-erase" onClick={() => enterValue(0)} disabled={hasFinished || match.status === 'finished'}>Стереть клетку</button>
            {error && <p className="duel-error">{error}</p>}
          </aside>
        </div>
        {match.status === 'finished' && <button className="primary-button duel-primary duel-again" onClick={leaveRoom}>В меню дуэлей</button>}
      </section>}
    </main>
  )
}
