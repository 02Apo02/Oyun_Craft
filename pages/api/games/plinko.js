import { withAuth } from '../../../lib/auth';
import { gameRateLimit } from '../../../lib/rateLimiter';
import { PlinkoEngine } from '../../../lib/games/PlinkoEngine';
import { updateBalance, createGameHistory } from '../../../lib/database';
import { ProvablyFairService } from '../../../lib/ProvablyFairService';
import { pusherServer, CHANNELS, EVENTS } from '../../../lib/pusher';

const plinkoEngine = new PlinkoEngine();

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rateCheck = await gameRateLimit(req, res);
  if (rateCheck !== true) return;

  const { betAmount, riskLevel = 'medium', clientSeed, balls = 1 } = req.body;
  const userId = req.user.id;

  const totalBet = betAmount * balls;

  // Check balance
  if (parseFloat(req.user.wallet.balance) < totalBet) {
    return res.status(400).json({ error: 'Insufficient balance' });
  }

  try {
    // Generate seeds
    const serverSeed = ProvablyFairService.generateServerSeed();
    const nonce = Date.now();

    // Deduct bet
    await updateBalance(userId, -totalBet, 'GAME_LOSS');

    // Drop balls
    const results = [];
    let totalWin = 0;

    for (let i = 0; i < balls; i++) {
      const result = plinkoEngine.dropBall(
        serverSeed,
        clientSeed || 'default',
        nonce + i,
        riskLevel
      );

      const winAmount = betAmount * result.multiplier;
      totalWin += winAmount;

      results.push({
        path: result.path,
        slot: result.slot,
        multiplier: result.multiplier,
        winAmount,
      });
    }

    // Add winnings
    if (totalWin > 0) {
      await updateBalance(userId, totalWin, 'GAME_WIN');
    }

    // Save history (aggregate)
    const gameHistory = await createGameHistory(
      userId,
      'PLINKO',
      totalBet,
      totalWin,
      {
        riskLevel,
        balls,
        results,
      },
      totalWin / totalBet // avg multiplier
    );

    await ProvablyFairService.saveGameData(
      gameHistory.id,
      serverSeed,
      clientSeed || 'default',
      nonce
    );

    // Update balance
    await pusherServer.trigger(CHANNELS.USER(userId), EVENTS.USER_BALANCE, {
      balance: parseFloat(req.user.wallet.balance) - totalBet + totalWin,
    });

    return res.json({
      success: true,
      results,
      totalBet,
      totalWin,
      serverSeedHash: ProvablyFairService.hashServerSeed(serverSeed),
    });

  } catch (error) {
    console.error('Plinko error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
