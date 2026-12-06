class CreateDuelMatches < ActiveRecord::Migration[7.2]
  def change
    create_table :duel_matches do |t|
      t.string :room_code, null: false
      t.string :status, null: false, default: "waiting"
      t.string :difficulty, null: false
      t.jsonb :puzzle, null: false
      t.jsonb :solution, null: false
      t.references :player_one, null: false, foreign_key: { to_table: :users }
      t.references :player_two, null: true, foreign_key: { to_table: :users }
      t.references :winner, null: true, foreign_key: { to_table: :users }
      t.integer :player_one_elapsed_seconds
      t.integer :player_two_elapsed_seconds
      t.datetime :player_one_finished_at
      t.datetime :player_two_finished_at
      t.datetime :started_at
      t.datetime :finished_at

      t.timestamps
    end

    add_index :duel_matches, :room_code, unique: true
    add_index :duel_matches, :status
  end
end
