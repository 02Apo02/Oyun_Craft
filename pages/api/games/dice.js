import { withAuth } from '../../../lib/auth';
import { gameRateLimit } from '../../../lib/rateLimiter';
import { DiceEngine } from '../../../lib/games/DiceEngine';
import { updateBalance, createGameHistory } from '../../../lib/database';
import { ProvablyFairService } from '../../../lib/ProvablyFairService';
import { pusherServer, CHANNELS, EVENTS } from '../../../lib/pusher';

const diceEngine = new DiceEngine();

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rateCheck = await gameRateLimit(req, res);
  if (rateCheck !== true) return;

  const { betAmount, target, isOver, clientSeed } = req.body;
  const userId = req.user.id;

  // Validate bet
  const validation = diceEngine.validateBet(target, isOver);
  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  // Check balance
  if (parseFloat(req.user.wallet.balance) < betAmount) {
    return res.status(400).json({ error: 'Insufficient balance' });
  }

  try {
    // Generate seeds
    const serverSeed = ProvablyFairService.generateServerSeed();
    const nonce = Date.now();

    // Deduct bet
    await updateBalance(userId, -betAmount, 'GAME_LOSS');

    // Roll
    const rollResult = diceEngine.roll(serverSeed, clientSeed || 'default', nonce);
    const gameResult = diceEngine.calculateWin(rollResult.result, target, isOver);

    const winAmount = gameResult.win ? betAmount * gameResult.multiplier : 0;

    // Add winnings
    if (winAmount > 0) {
      await updateBalance(userId, winAmount, 'GAME_WIN');
    }

    // Save history
    const gameHistory = await createGameHistory(
      userId,
      'DICE',
      betAmount,
      winAmount,
      {
        roll: rollResult.result,
        target,
        isOver,
        win: gameResult.win,
        multiplier: gameResult.multiplier,
      },
      gameResult.multiplier
    );

    await ProvablyFairService.saveGameData(
      gameHistory.id,
      serverSeed,
      clientSeed || 'default',
      nonce
    );

    // Update balance
    await pusherServer.trigger(CHANNELS.USER(userId), EVENTS.USER_BALANCE, {
      balance: parseFloat(req.user.wallet.balance) - betAmount + winAmount,
    });

    return res.json({
      success: true,
      roll: rollResult.result,
      target,
      isOver,
      win: gameResult.win,
      multiplier: gameResult.multiplier,
      winAmount,
      serverSeedHash: ProvablyFairService.hashServerSeed(serverSeed),
    });

  } catch (error) {
    console.error('Dice error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
