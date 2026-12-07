require "test_helper"
require_relative "../support/sudoku_test_data"

class DuelsFlowTest < ActionDispatch::IntegrationTest
  include SudokuTestData

  test "two authenticated players join a room, submit solutions, and receive the winner and both times" do
    post "/api/v1/duels", params: duel_payload, as: :json
    assert_response :unauthorized

    register("creator@example.com", "Создатель")
    creator_id = response.parsed_body.dig("user", "id")
    post "/api/v1/duels", params: duel_payload, as: :json
    assert_response :created
    room = response.parsed_body
    room_code = room.fetch("room_code")
    assert_equal "waiting", room.fetch("status")
    assert_not room.key?("solution")

    logout
    register("outsider@example.com", "Посторонний")
    get "/api/v1/duels/#{room_code}", as: :json
    assert_response :forbidden

    logout
    register("opponent@example.com", "Соперник")
    opponent_id = response.parsed_body.dig("user", "id")
    post "/api/v1/duels/#{room_code}/join", as: :json
    assert_response :success
    assert_equal "active", response.parsed_body.fetch("status")
    assert_equal opponent_id, response.parsed_body.dig("player_two", "id")

    wrong_board = SOLUTION.map(&:dup)
    wrong_board[0][0] = 9
    post "/api/v1/duels/#{room_code}/finish", params: { board: wrong_board }, as: :json
    assert_response :unprocessable_entity
    assert_nil DuelMatch.find_by!(room_code: room_code).winner_id

    post "/api/v1/duels/#{room_code}/finish", params: { board: SOLUTION }, as: :json
    assert_response :success
    assert_equal opponent_id, response.parsed_body.fetch("winner_id")
    assert_equal "active", response.parsed_body.fetch("status")
    assert response.parsed_body.dig("player_two", "elapsed_seconds").positive?

    logout
    login("creator@example.com", "Создатель")
    post "/api/v1/duels/#{room_code}/finish", params: { board: SOLUTION }, as: :json
    assert_response :success
    final_result = response.parsed_body
    assert_equal "finished", final_result.fetch("status")
    assert_equal opponent_id, final_result.fetch("winner_id")
    assert_equal creator_id, final_result.dig("player_one", "id")
    assert response.parsed_body.dig("player_one", "elapsed_seconds").positive?
    assert response.parsed_body.dig("player_two", "elapsed_seconds").positive?
  end

  test "a player cannot join their own room or join a room that is already full" do
    register("owner@example.com", "Владелец")
    post "/api/v1/duels", params: duel_payload, as: :json
    assert_response :created
    room_code = response.parsed_body.fetch("room_code")

    post "/api/v1/duels/#{room_code}/join", as: :json
    assert_response :unprocessable_entity

    logout
    register("joiner@example.com", "Игрок")
    post "/api/v1/duels/#{room_code}/join", as: :json
    assert_response :success
    post "/api/v1/duels/#{room_code}/join", as: :json
    assert_response :unprocessable_entity
  end

  private

  def register(email, name)
    post "/api/v1/auth/register", params: registration_params(email, name), as: :json
    assert_response :created
  end

  def login(email, name)
    post "/api/v1/auth/login", params: { email: email, password: "sudoku-pass-123" }, as: :json
    assert_response :success
    assert_equal name, response.parsed_body.dig("user", "name")
  end

  def logout
    delete "/api/v1/auth/logout", as: :json
    assert_response :success
  end

  def registration_params(email, name)
    { user: { name: name, email: email, password: "sudoku-pass-123", password_confirmation: "sudoku-pass-123" } }
  end

  def duel_payload
    { difficulty: "easy", puzzle: puzzle_grid, solution: SOLUTION }
  end
end
