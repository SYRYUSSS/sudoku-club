class DuelChannel < ApplicationCable::Channel
  def subscribed
    duel = DuelMatch.find_by(room_code: params[:room_code].to_s.upcase)
    return reject unless duel&.includes_player?(current_user)

    stream_from "duel_match_#{duel.id}"
  end
end
