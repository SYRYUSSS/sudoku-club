require "test_helper"
require_relative "../support/sudoku_test_data"

class DuelMatchTest < ActiveSupport::TestCase
  include SudokuTestData

  setup do
    @player_one = User.create!(name: "Первый игрок", email: "duel-one@example.com", password: "sudoku-pass-123")
    @player_two = User.create!(name: "Второй игрок", email: "duel-two@example.com", password: "sudoku-pass-123")
    @duel = DuelMatch.create!(player_one: @player_one, difficulty: "easy", puzzle: puzzle_grid, solution: SOLUTION.map(&:dup))
  end

  test "creates a waiting room with a unique six character code and keeps the solution private" do
    assert_match(/\A[A-HJ-NP-Z2-9]{6}\z/, @duel.room_code)
    assert @duel.waiting?
    assert_nil @duel.player_two
    assert_not @duel.public_payload.key?(:solution)
  end

  test "starts when another player joins and rejects the creator joining their own room" do
    assert_raises(ArgumentError) { @duel.join!(@player_one) }
    assert @duel.reload.waiting?

    @duel.join!(@player_two)

    assert @duel.reload.active?
    assert_equal @player_two, @duel.player_two
    assert_not_nil @duel.started_at
  end

  test "rejects an incorrect board without recording a winner" do
    @duel.join!(@player_two)
    wrong_board = SOLUTION.map(&:dup)
    wrong_board[0][0] = 9

    assert_raises(ArgumentError) { @duel.finish_player!(@player_one, wrong_board) }
    assert_nil @duel.reload.winner_id
    assert_nil @duel.player_one_finished_at
  end

  test "records first and second finish times and keeps the first solver as winner" do
    travel_to Time.zone.local(2026, 12, 7, 12, 0, 0)
    @duel.join!(@player_two)

    travel 12.seconds
    @duel.finish_player!(@player_one, SOLUTION.map(&:dup))
    @duel.reload
    assert_equal @player_one.id, @duel.winner_id
    assert_equal 12, @duel.player_one_elapsed_seconds
    assert @duel.active?
    assert_nil @duel.player_two_elapsed_seconds

    travel 8.seconds
    @duel.finish_player!(@player_two, SOLUTION.map(&:dup))
    @duel.reload

    assert_equal @player_one.id, @duel.winner_id
    assert_equal 20, @duel.player_two_elapsed_seconds
    assert_equal "finished", @duel.status
    assert_not_nil @duel.finished_at
  end

  test "rejects a puzzle whose clue conflicts with its solution" do
    invalid_puzzle = puzzle_grid
    invalid_puzzle[0][0] = 9
    duel = DuelMatch.new(player_one: @player_one, difficulty: "easy", puzzle: invalid_puzzle, solution: SOLUTION.map(&:dup))

    assert_not duel.valid?
    assert_includes duel.errors.attribute_names, :puzzle
  end
end
