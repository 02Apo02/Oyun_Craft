import { withAuth } from '../../../lib/auth';
import { gameRateLimit } from '../../../lib/rateLimiter';
import { SlotEngine } from '../../../lib/games/SlotEngine';
import { updateBalance, createGameHistory, prisma } from '../../../lib/database';
import { ProvablyFairService } from '../../../lib/ProvablyFairService';
import { pusherServer, CHANNELS, EVENTS } from '../../../lib/pusher';

const slotEngine = new SlotEngine();

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rateCheck = await gameRateLimit(req, res);
  if (rateCheck !== true) return;

  const { action, betAmount, lines = 9 } = req.body;
  const userId = req.user.id;

  if (action !== 'spin') {
    return res.status(400).json({ error: 'Invalid action' });
  }

  const totalBet = betAmount * lines;

  // Check balance
  if (parseFloat(req.user.wallet.balance) < totalBet) {
    return res.status(400).json({ error: 'Insufficient balance' });
  }

  try {
    // Generate provably fair seeds
    const serverSeed = ProvablyFairService.generateServerSeed();
    const clientSeed = req.body.clientSeed || 'default-client-seed';
    const nonce = Date.now();

    // Deduct bet
    await updateBalance(userId, -totalBet, 'GAME_LOSS');

    // Spin
    const result = slotEngine.spin(serverSeed, clientSeed, nonce);
    const winAmount = result.totalWin * betAmount;

    // Add winnings
    if (winAmount > 0) {
      await updateBalance(userId, winAmount, 'GAME_WIN');
    }

    // Save to database
    const gameHistory = await createGameHistory(
      userId,
      'SLOT',
      totalBet,
      winAmount,
      {
        grid: result.grid,
        wins: result.wins,
        lines,
        betPerLine: betAmount,
      },
      result.totalWin > 0 ? result.totalWin : null
    );

    // Save provably fair data
    await ProvablyFairService.saveGameData(
      gameHistory.id,
      serverSeed,
      clientSeed,
      nonce
    );

    // Notify client
    await pusherServer.trigger(CHANNELS.USER(userId), EVENTS.USER_BALANCE, {
      balance: parseFloat(req.user.wallet.balance) - totalBet + winAmount,
    });

    return res.json({
      success: true,
      grid: result.grid,
      wins: result.wins,
      winAmount,
      totalBet,
      serverSeedHash: ProvablyFairService.hashServerSeed(serverSeed),
    });

  } catch (error) {
    console.error('Slot error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
