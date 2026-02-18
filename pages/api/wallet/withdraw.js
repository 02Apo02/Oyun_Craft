import { withAuth } from '../../../lib/auth';
import { withdrawalRateLimit } from '../../../lib/rateLimiter';
import { prisma } from '../../../lib/database';
import { redis, checkWithdrawalCooldown, setWithdrawalTimestamp } from '../../../lib/redis';
import { pusherServer, CHANNELS, EVENTS } from '../../../lib/pusher';

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Rate limit
  const rateCheck = await withdrawalRateLimit(req, res);
  if (rateCheck !== true) return;

  const { amount, toAddress } = req.body;
  const userId = req.user.id;

  // Validation
  if (!amount || amount <= 0) {
    return res.status(400).json({ error: 'Invalid amount' });
  }

  if (!toAddress || !toAddress.match(/^T[a-zA-Z0-9]{33}$/)) {
    return res.status(400).json({ error: 'Invalid TRC20 address' });
  }

  // Min/max limits
  if (amount < 10) {
    return res.status(400).json({ error: 'Minimum withdrawal is 10 USDT' });
  }

  if (amount > 10000) {
    return res.status(400).json({ error: 'Maximum withdrawal is 10000 USDT' });
  }

  try {
    // Check cooldown
    const cooldown = await checkWithdrawalCooldown(userId);
    if (!cooldown.canWithdraw) {
      return res.status(400).json({
        error: `Withdrawal cooldown active. Wait ${cooldown.remainingHours} hours`,
      });
    }

    const wallet = await prisma.wallet.findUnique({
      where: { userId },
    });

    // Check balance
    if (parseFloat(wallet.balance) < amount) {
      return res.status(400).json({ error: 'Insufficient balance' });
    }

    // Check daily limit
    const dailyLimit = 5000; // USDT
    const dailyWithdrawn = parseFloat(wallet.dailyWithdrawn);
    const lastWithdrawal = wallet.lastWithdrawal;

    // Reset daily if new day
    const isNewDay = !lastWithdrawal || 
      new Date(lastWithdrawal).toDateString() !== new Date().toDateString();

    const currentDaily = isNewDay ? 0 : dailyWithdrawn;

    if (currentDaily + amount > dailyLimit) {
      return res.status(400).json({
        error: `Daily limit exceeded. Remaining: ${dailyLimit - currentDaily} USDT`,
      });
    }

    // Calculate fee (1%)
    const fee = amount * 0.01;
    const netAmount = amount - fee;

    // Deduct balance
    await prisma.wallet.update({
      where: { userId },
      data: {
        balance: { decrement: amount },
        totalWithdrawn: { increment: netAmount },
        dailyWithdrawn: isNewDay ? amount : { increment: amount },
        lastWithdrawal: new Date(),
      },
    });

    // Create transaction (pending)
    const transaction = await prisma.transaction.create({
      data: {
        userId,
        type: 'WITHDRAW',
        amount: netAmount,
        status: 'PENDING',
        toAddress,
        fee,
        notes: `Withdrawal to ${toAddress}`,
      },
    });

    // Set cooldown
    await setWithdrawalTimestamp(userId);

    // Notify user
    await pusherServer.trigger(CHANNELS.USER(userId), EVENTS.USER_BALANCE, {
      balance: parseFloat(wallet.balance) - amount,
    });

    // Notify admin (via webhook or queue)
    await redis.lpush('admin_notifications', JSON.stringify({
      type: 'WITHDRAWAL_REQUEST',
      transactionId: transaction.id,
      userId,
      amount: netAmount,
      toAddress,
      timestamp: Date.now(),
    }));

    return res.json({
      success: true,
      transactionId: transaction.id,
      amount: netAmount,
      fee,
      status: 'PENDING',
      message: 'Withdrawal request submitted. Awaiting admin approval.',
    });

  } catch (error) {
    console.error('Withdrawal error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
