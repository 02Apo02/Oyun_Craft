import { PrismaClient } from '@prisma/client';
import { createClient } from '@supabase/supabase-js';

const globalForPrisma = globalThis;

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

// Supabase client for auth and realtime
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// Database helper functions
export async function getUserWithWallet(userId) {
  return await prisma.user.findUnique({
    where: { id: userId },
    include: { wallet: true },
  });
}

export async function updateBalance(userId, amount, type = 'GAME_WIN') {
  const wallet = await prisma.wallet.findUnique({
    where: { userId },
  });

  if (!wallet) throw new Error('Wallet not found');

  const newBalance = parseFloat(wallet.balance) + amount;

  if (newBalance < 0) throw new Error('Insufficient balance');

  return await prisma.wallet.update({
    where: { userId },
    data: {
      balance: newBalance,
      ...(amount > 0 && type === 'GAME_WIN' ? { totalWon: { increment: amount } } : {}),
      ...(amount < 0 ? { totalWagered: { increment: Math.abs(amount) } } : {}),
    },
  });
}

export async function createGameHistory(userId, gameType, betAmount, winAmount, result, multiplier = null) {
  return await prisma.gameHistory.create({
    data: {
      userId,
      gameType,
      betAmount,
      winAmount,
      multiplier,
      result: JSON.stringify(result),
    },
  });
}
