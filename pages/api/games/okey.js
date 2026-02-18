import { withAuth } from '../../../lib/auth';
import { gameRateLimit } from '../../../lib/rateLimiter';
import { OkeyEngine } from '../../../lib/games/OkeyEngine';
import { redis } from '../../../lib/redis';

const okeyEngine = new OkeyEngine();

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rateCheck = await gameRateLimit(req, res);
  if (rateCheck !== true) return;

  const { action, roomId } = req.body;
  const userId = req.user.id;

  try {
    switch (action) {
      case 'create_room':
        const roomId = `okey_${Date.now()}`;
        const serverSeed = require('crypto').randomBytes(32).toString('hex');

        const deck = okeyEngine.createDeck(serverSeed, 'client', 1);
        const deal = okeyEngine.dealTiles(deck, 4);

        await redis.setex(`okey_room:${roomId}`, 3600, JSON.stringify({
          id: roomId,
          players: [userId],
          state: 'waiting',
          deck: deal,
          serverSeed,
          createdAt: Date.now(),
        }));

        return res.json({
          roomId,
          status: 'created',
          hand: deal.hands[0],
          okeyTile: deal.okeyTile,
        });

      case 'join_room':
        const room = await redis.get(`okey_room:${roomId}`);
        if (!room) {
          return res.status(404).json({ error: 'Room not found' });
        }

        const roomData = JSON.parse(room);
        if (roomData.players.length >= 4) {
          return res.status(400).json({ error: 'Room full' });
        }

        roomData.players.push(userId);
        await redis.setex(`okey_room:${roomId}`, 3600, JSON.stringify(roomData));

        return res.json({
          roomId,
          status: 'joined',
          players: roomData.players.length,
        });

      default:
        return res.status(400).json({ error: 'Invalid action' });
    }
  } catch (error) {
    console.error('Okey error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
