module Api
  module V1
    class DuelsController < ApplicationController
      before_action :authenticate_user!
      before_action :set_duel, only: %i[show join finish]
      before_action :authorize_duel!, only: %i[show finish]

      def create
        game = GameSession.new(
          difficulty: params[:difficulty],
          puzzle: params[:puzzle],
          solution: params[:solution],
          board: params[:puzzle],
          notes: Array.new(9) { Array.new(9) { [] } },
          mistakes: 0,
          elapsed_seconds: 0
        )
        unless game.valid?
          return render json: { errors: game.errors.full_messages }, status: :unprocessable_entity
        end

        duel = DuelMatch.create!(
          player_one: current_user,
          difficulty: game.difficulty,
          puzzle: game.puzzle,
          solution: game.solution
        )
        render json: duel.public_payload, status: :created
      end

      def show
        render json: @duel.public_payload
      end

      def join
        @duel.join!(current_user)
        @duel.broadcast_state
        render json: @duel.public_payload
      rescue ArgumentError => error
        render json: { error: error.message }, status: :unprocessable_entity
      end

      def finish
        @duel.finish_player!(current_user, params[:board])
        @duel.broadcast_state
        render json: @duel.public_payload
      rescue ArgumentError => error
        render json: { error: error.message }, status: :unprocessable_entity
      end

      private

      def set_duel
        @duel = DuelMatch.find_by!(room_code: params[:room_code].to_s.upcase)
      end

      def authorize_duel!
        return if @duel.includes_player?(current_user)

        render json: { error: "Вы не участник этой дуэли" }, status: :forbidden
      end
    end
  end
end
