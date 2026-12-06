# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[7.2].define(version: 2026_12_06_000000) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "plpgsql"

  create_table "duel_matches", force: :cascade do |t|
    t.string "room_code", null: false
    t.string "status", default: "waiting", null: false
    t.string "difficulty", null: false
    t.jsonb "puzzle", null: false
    t.jsonb "solution", null: false
    t.bigint "player_one_id", null: false
    t.bigint "player_two_id"
    t.bigint "winner_id"
    t.integer "player_one_elapsed_seconds"
    t.integer "player_two_elapsed_seconds"
    t.datetime "player_one_finished_at"
    t.datetime "player_two_finished_at"
    t.datetime "started_at"
    t.datetime "finished_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["player_one_id"], name: "index_duel_matches_on_player_one_id"
    t.index ["player_two_id"], name: "index_duel_matches_on_player_two_id"
    t.index ["room_code"], name: "index_duel_matches_on_room_code", unique: true
    t.index ["status"], name: "index_duel_matches_on_status"
    t.index ["winner_id"], name: "index_duel_matches_on_winner_id"
  end

  create_table "game_sessions", force: :cascade do |t|
    t.string "difficulty", null: false
    t.jsonb "puzzle", default: [], null: false
    t.jsonb "solution", default: [], null: false
    t.jsonb "board", default: [], null: false
    t.jsonb "notes", default: {}, null: false
    t.integer "mistakes", default: 0, null: false
    t.integer "elapsed_seconds", default: 0, null: false
    t.boolean "completed", default: false, null: false
    t.string "player_name"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "user_id"
    t.index ["completed"], name: "index_game_sessions_on_completed"
    t.index ["elapsed_seconds"], name: "index_game_sessions_on_elapsed_seconds"
    t.index ["user_id"], name: "index_game_sessions_on_user_id"
  end

  create_table "users", force: :cascade do |t|
    t.string "name", null: false
    t.string "email", null: false
    t.string "password_digest", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index "lower((email)::text)", name: "index_users_on_lower_email", unique: true
  end

  add_foreign_key "duel_matches", "users", column: "player_one_id"
  add_foreign_key "duel_matches", "users", column: "player_two_id"
  add_foreign_key "duel_matches", "users", column: "winner_id"
  add_foreign_key "game_sessions", "users"
end
