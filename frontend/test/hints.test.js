import test from 'node:test'
import assert from 'node:assert/strict'
import { fillHintCell, findHintTarget } from '../src/sudoku.js'

const solution = `
534678912
672195348
198342567
859761423
426853791
713924856
961537284
287419635
345286179
`.trim().split('\n').map((line) => [...line].map(Number))

function makeGame() {
  const puzzle = solution.map((line) => [...line])
  puzzle[0][1] = 0
  puzzle[4][4] = 0
  return {
    puzzle,
    solution: solution.map((line) => [...line]),
    board: puzzle.map((line) => [...line]),
    notes: Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => [])),
    mistakes: 1,
    completed: false,
  }
}

test('hint fills the selected editable cell before other empty cells', () => {
  const game = makeGame()

  assert.deepEqual(findHintTarget(game, 4, 4), [4, 4])
})

test('hint falls back to the first unsolved cell and returns null for a solved board', () => {
  const game = makeGame()

  assert.deepEqual(findHintTarget(game, 0, 0), [0, 1])
  game.board = game.solution.map((line) => [...line])
  assert.equal(findHintTarget(game, 0, 0), null)
})

test('hint replaces a wrong entry, clears matching notes in its row, column and box, and does not mutate old state', () => {
  const game = makeGame()
  game.board[0][1] = 9
  game.notes[0][1] = [2, 3, 4]
  game.notes[0][0] = [3, 7]
  game.notes[1][1] = [3, 8]
  game.notes[1][2] = [3, 5]
  game.notes[4][4] = [3, 6]

  const updated = fillHintCell(game, 0, 1)

  assert.equal(updated.board[0][1], 3)
  assert.deepEqual(updated.notes[0][1], [])
  assert.deepEqual(updated.notes[0][0], [7])
  assert.deepEqual(updated.notes[1][1], [8])
  assert.deepEqual(updated.notes[1][2], [5])
  assert.deepEqual(updated.notes[4][4], [3, 6])
  assert.equal(updated.mistakes, 1)
  assert.equal(updated.completed, false)
  assert.equal(game.board[0][1], 9)
  assert.deepEqual(game.notes[0][0], [3, 7])
})

test('hint marks the game complete when it fills the final missing cell', () => {
  const game = makeGame()
  game.puzzle[4][4] = solution[4][4]
  game.board = game.puzzle.map((line) => [...line])

  const updated = fillHintCell(game, 0, 1)

  assert.equal(updated.completed, true)
  assert.deepEqual(updated.board, updated.solution)
})
