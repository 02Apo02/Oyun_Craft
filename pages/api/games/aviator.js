import { withAuth } from '../../../lib/auth';
import { gameRateLimit } from '../../../lib/rateLimiter';
import { getAviatorEngine } from '../../../lib/games/AviatorEngine';
import { updateBalance, createGameHistory } from '../../../lib/database';
import { ProvablyFairService } from '../../../lib/ProvablyFairService';
import { pusherServer, CHANNELS, EVENTS } from '../../../lib/pusher';

const aviator = getAviatorEngine();

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Rate limit check
  const rateCheck = await gameRateLimit(req, res);
  if (rateCheck !== true) return;

  const { action, amount, autoCashout } = req.body;
  const userId = req.user.id;

  try {
    switch (action) {
      case 'bet':
        // Check balance
        if (parseFloat(req.user.wallet.balance) < amount) {
          return res.status(400).json({ error: 'Insufficient balance' });
        }

        // Deduct balance
        await updateBalance(userId, -amount, 'GAME_LOSS');

        // Place bet
        const betResult = await aviator.placeBet(userId, amount, autoCashout);

        // Notify user of balance update
        await pusherServer.trigger(CHANNELS.USER(userId), EVENTS.USER_BALANCE, {
          balance: parseFloat(req.user.wallet.balance) - amount,
        });

        return res.json(betResult);

      case 'cashout':
        const cashoutResult = await aviator.cashout(userId);

        if (cashoutResult) {
          const winAmount = parseFloat(cashoutResult.winAmount.toFixed(2));

          // Add winnings
          await updateBalance(userId, winAmount, 'GAME_WIN');

          // Save history
          await createGameHistory(
            userId,
            'AVIATOR',
            amount,
            winAmount,
            { multiplier: cashoutResult.multiplier },
            cashoutResult.multiplier
          );

          // Update balance in real-time
          await pusherServer.trigger(CHANNELS.USER(userId), EVENTS.USER_BALANCE, {
            balance: parseFloat(req.user.wallet.balance) + winAmount,
          });

          return res.json({
            success: true,
            multiplier: cashoutResult.multiplier.toFixed(2),
            winAmount,
          });
        }

        return res.status(400).json({ error: 'Cannot cashout' });

      case 'state':
        return res.json(aviator.getCurrentState());

      default:
        return res.status(400).json({ error: 'Invalid action' });
    }
  } catch (error) {
    console.error('Aviator error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
