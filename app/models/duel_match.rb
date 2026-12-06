class DuelMatch < ApplicationRecord
  ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".freeze
  STATUSES = %w[waiting active finished].freeze

  belongs_to :player_one, class_name: "User"
  belongs_to :player_two, class_name: "User", optional: true
  belongs_to :winner, class_name: "User", optional: true

  before_validation :generate_room_code, on: :create

  validates :room_code, presence: true, uniqueness: true
  validates :difficulty, inclusion: { in: GameSession::DIFFICULTIES }
  validates :status, inclusion: { in: STATUSES }
  validate :puzzle_and_solution_are_consistent

  def waiting?
    status == "waiting"
  end

  def active?
    status == "active"
  end

  def includes_player?(user)
    user && [player_one_id, player_two_id].include?(user.id)
  end

  def join!(user)
    with_lock do
      raise ArgumentError, "Комната уже заполнена или началась" unless waiting?
      raise ArgumentError, "Нельзя присоединиться к своей комнате" if player_one_id == user.id

      update!(player_two: user, status: "active", started_at: Time.current)
    end
  end

  def finish_player!(user, submitted_board)
    raise ArgumentError, "В этой комнате нет такой партии" unless includes_player?(user)
    raise ArgumentError, "Для победы нужно правильно решить судоку" unless submitted_board == solution

    with_lock do
      raise ArgumentError, "Дуэль уже завершена" unless active?

      now = Time.current
      elapsed = [(now - started_at).floor, 1].max

      if user.id == player_one_id
        return self if player_one_finished_at

        self.player_one_elapsed_seconds = elapsed
        self.player_one_finished_at = now
      else
        return self if player_two_finished_at

        self.player_two_elapsed_seconds = elapsed
        self.player_two_finished_at = now
      end

      self.winner_id ||= user.id
      if player_one_finished_at && player_two_finished_at
        self.status = "finished"
        self.finished_at = now
      end
      save!
    end
    self
  end

  def public_payload
    {
      room_code: room_code,
      status: status,
      difficulty: difficulty,
      puzzle: puzzle,
      started_at: started_at,
      finished_at: finished_at,
      winner_id: winner_id,
      winner_name: winner&.display_name,
      player_one: {
        id: player_one_id,
        name: player_one.display_name,
        elapsed_seconds: player_one_elapsed_seconds,
        finished: player_one_finished_at.present?
      },
      player_two: player_two && {
        id: player_two_id,
        name: player_two.display_name,
        elapsed_seconds: player_two_elapsed_seconds,
        finished: player_two_finished_at.present?
      }
    }
  end

  def broadcast_state
    ActionCable.server.broadcast("duel_match_#{id}", public_payload)
  end

  private

  def generate_room_code
    return if room_code.present?

    loop do
      self.room_code = Array.new(6) { ROOM_CODE_ALPHABET[SecureRandom.random_number(ROOM_CODE_ALPHABET.length)] }.join
      break unless self.class.exists?(room_code: room_code)
    end
  end

  def puzzle_and_solution_are_consistent
    unless valid_grid?(puzzle, allow_empty: true) && valid_grid?(solution, allow_empty: false) && valid_solution?(solution)
      errors.add(:puzzle, "должна быть корректная сетка судоку и её решение")
      return
    end

    if puzzle.flatten.none?(&:zero?)
      errors.add(:puzzle, "должна содержать незаполненные клетки")
      return
    end

    9.times do |row|
      9.times do |column|
        next if puzzle[row][column].zero? || puzzle[row][column] == solution[row][column]

        errors.add(:puzzle, "не совпадает с решением")
        return
      end
    end
  end

  def valid_grid?(grid, allow_empty:)
    grid.is_a?(Array) && grid.length == 9 && grid.all? do |line|
      line.is_a?(Array) && line.length == 9 && line.all? do |value|
        value.is_a?(Integer) && (allow_empty ? value.between?(0, 9) : value.between?(1, 9))
      end
    end
  end

  def valid_solution?(grid)
    expected = (1..9).to_a
    return false unless grid.all? { |line| line.sort == expected }
    return false unless 9.times.all? { |column| grid.map { |line| line[column] }.sort == expected }

    3.times.all? do |box_row|
      3.times.all? do |box_column|
        values = 3.times.flat_map do |row|
          3.times.map { |column| grid[box_row * 3 + row][box_column * 3 + column] }
        end
        values.sort == expected
      end
    end
  end
end
