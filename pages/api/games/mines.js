import { withAuth } from '../../../lib/auth';
import { gameRateLimit } from '../../../lib/rateLimiter';
import { MinesEngine } from '../../../lib/games/MinesEngine';
import { updateBalance, createGameHistory, prisma } from '../../../lib/database';
import { ProvablyFairService } from '../../../lib/ProvablyFairService';
import { redis } from '../../../lib/redis';
import { pusherServer, CHANNELS, EVENTS } from '../../../lib/pusher';

const minesEngine = new MinesEngine();

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rateCheck = await gameRateLimit(req, res);
  if (rateCheck !== true) return;

  const { action, betAmount, mineCount, tileIndex, gameId } = req.body;
  const userId = req.user.id;

  try {
    switch (action) {
      case 'start':
        if (parseFloat(req.user.wallet.balance) < betAmount) {
          return res.status(400).json({ error: 'Insufficient balance' });
        }

        // Generate game
        const serverSeed = ProvablyFairService.generateServerSeed();
        const clientSeed = req.body.clientSeed || 'default';
        const nonce = Date.now();

        const gameState = minesEngine.createGame(serverSeed, clientSeed, nonce, mineCount);
        const newGameId = `mines_${userId}_${Date.now()}`;

        // Cache game state
        await redis.setex(`mines:${newGameId}`, 3600, JSON.stringify({
          ...gameState,
          betAmount,
          userId,
          serverSeed,
          clientSeed,
          nonce,
        }));

        // Deduct bet
        await updateBalance(userId, -betAmount, 'GAME_LOSS');

        return res.json({
          gameId: newGameId,
          gridSize: 25,
          mineCount,
          serverSeedHash: ProvablyFairService.hashServerSeed(serverSeed),
        });

      case 'reveal':
        const cached = await redis.get(`mines:${gameId}`);
        if (!cached) {
          return res.status(404).json({ error: 'Game not found' });
        }

        const gameState = JSON.parse(cached);
        if (gameState.userId !== userId) {
          return res.status(403).json({ error: 'Not your game' });
        }

        const revealResult = minesEngine.revealTile(gameState, tileIndex);

        if (revealResult.hitMine) {
          // Game over - save history
          const gameHistory = await createGameHistory(
            userId,
            'MINES',
            gameState.betAmount,
            0,
            {
              mines: gameState.mines,
              revealed: gameState.revealed,
              hitTile: tileIndex,
            }
          );

          await ProvablyFairService.saveGameData(
            gameHistory.id,
            gameState.serverSeed,
            gameState.clientSeed,
            gameState.nonce
          );

          await redis.del(`mines:${gameId}`);

          return res.json({
            ...revealResult,
            gameOver: true,
            mines: gameState.mines,
          });
        }

        // Update cache
        await redis.setex(`mines:${gameId}`, 3600, JSON.stringify(gameState));

        return res.json({
          ...revealResult,
          revealed: gameState.revealed,
        });

      case 'cashout':
        const cashoutCached = await redis.get(`mines:${gameId}`);
        if (!cashoutCached) {
          return res.status(404).json({ error: 'Game not found' });
        }

        const cashoutGame = JSON.parse(cashoutCached);
        if (cashoutGame.userId !== userId) {
          return res.status(403).json({ error: 'Not your game' });
        }

        const cashoutResult = minesEngine.cashout(cashoutGame, cashoutGame.betAmount);

        if (cashoutResult.valid) {
          // Add winnings
          await updateBalance(userId, cashoutResult.winAmount, 'GAME_WIN');

          // Save history
          const gameHistory = await createGameHistory(
            userId,
            'MINES',
            cashoutGame.betAmount,
            cashoutResult.winAmount,
            {
              mines: cashoutGame.mines,
              revealed: cashoutGame.revealed,
              cashedOut: true,
            },
            cashoutResult.multiplier
          );

          await ProvablyFairService.saveGameData(
            gameHistory.id,
            cashoutGame.serverSeed,
            cashoutGame.clientSeed,
            cashoutGame.nonce
          );

          await redis.del(`mines:${gameId}`);

          // Update balance
          await pusherServer.trigger(CHANNELS.USER(userId), EVENTS.USER_BALANCE, {
            balance: parseFloat(req.user.wallet.balance) + cashoutResult.winAmount,
          });

          return res.json({
            success: true,
            winAmount: cashoutResult.winAmount,
            multiplier: cashoutResult.multiplier,
            mines: cashoutGame.mines,
          });
        }

        return res.status(400).json({ error: cashoutResult.reason });

      default:
        return res.status(400).json({ error: 'Invalid action' });
    }
  } catch (error) {
    console.error('Mines error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
