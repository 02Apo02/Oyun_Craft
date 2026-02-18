import { withAuth } from '../../../lib/auth';
import { gameRateLimit } from '../../../lib/rateLimiter';
import { BackgammonEngine } from '../../../lib/games/BackgammonEngine';
import { redis } from '../../../lib/redis';

const backgammonEngine = new BackgammonEngine();

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rateCheck = await gameRateLimit(req, res);
  if (rateCheck !== true) return;

  const { action, roomId, move } = req.body;
  const userId = req.user.id;

  try {
    switch (action) {
      case 'create_room':
        const newRoomId = `tavla_${Date.now()}`;
        const serverSeed = require('crypto').randomBytes(32).toString('hex');

        const gameState = backgammonEngine.createGame(serverSeed, 'client', 1);

        await redis.setex(`tavla_room:${newRoomId}`, 3600, JSON.stringify({
          id: newRoomId,
          players: { white: userId, black: null },
          state: gameState,
          serverSeed,
          betAmount: req.body.betAmount || 0,
        }));

        return res.json({
          roomId: newRoomId,
          status: 'created',
          color: 'white',
          board: gameState.board,
        });

      case 'join_room':
        const room = await redis.get(`tavla_room:${roomId}`);
        if (!room) {
          return res.status(404).json({ error: 'Room not found' });
        }

        const roomData = JSON.parse(room);
        if (roomData.players.black) {
          return res.status(400).json({ error: 'Room full' });
        }

        roomData.players.black = userId;
        await redis.setex(`tavla_room:${roomId}`, 3600, JSON.stringify(roomData));

        return res.json({
          roomId,
          status: 'joined',
          color: 'black',
          board: roomData.state.board,
        });

      case 'roll':
        const gameRoom = await redis.get(`tavla_room:${roomId}`);
        if (!gameRoom) {
          return res.status(404).json({ error: 'Room not found' });
        }

        const gameData = JSON.parse(gameRoom);
        const roll = backgammonEngine.rollDice(
          gameData.serverSeed,
          'client',
          gameData.state.turn
        );

        gameData.state.dice = roll.dice;
        gameData.state.movesLeft = [...roll.dice];
        gameData.state.phase = 'MOVE';

        await redis.setex(`tavla_room:${roomId}`, 3600, JSON.stringify(gameData));

        return res.json({
          dice: roll.dice,
          isDouble: roll.isDouble,
          currentPlayer: gameData.state.currentPlayer,
        });

      default:
        return res.status(400).json({ error: 'Invalid action' });
    }
  } catch (error) {
    console.error('Backgammon error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
