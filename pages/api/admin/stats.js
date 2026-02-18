import { withAdminAuth } from '../../../lib/auth';
import { prisma } from '../../../lib/database';
import { redis } from '../../../lib/redis';

async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      totalUsers,
      newUsersToday,
      totalGamesToday,
      totalWageredToday,
      pendingWithdrawals,
      onlineUsers,
    ] = await Promise.all([
      // Total users
      prisma.user.count(),

      // New users today
      prisma.user.count({
        where: {
          createdAt: {
            gte: today,
          },
        },
      }),

      // Games played today
      prisma.gameHistory.count({
        where: {
          createdAt: {
            gte: today,
          },
        },
      }),

      // Total wagered today
      prisma.gameHistory.aggregate({
        where: {
          createdAt: {
            gte: today,
          },
        },
        _sum: {
          betAmount: true,
        },
      }),

      // Pending withdrawals
      prisma.transaction.count({
        where: {
          type: 'WITHDRAW',
          status: 'PENDING',
        },
      }),

      // Online users (from Redis)
      redis.hlen('online_users'),
    ]);

    // Recent transactions
    const recentTransactions = await prisma.transaction.findMany({
      where: {
        type: 'WITHDRAW',
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 10,
      include: {
        user: {
          select: {
            username: true,
          },
        },
      },
    });

    // Chat violations
    const violations = await redis.lrange('chat_violations', 0, 9);

    return res.json({
      stats: {
        totalUsers,
        newUsersToday,
        totalGamesToday,
        totalWageredToday: totalWageredToday._sum.betAmount || 0,
        pendingWithdrawals,
        onlineUsers: onlineUsers || 0,
      },
      recentTransactions: recentTransactions.map(t => ({
        id: t.id,
        username: t.user.username,
        amount: parseFloat(t.amount),
        status: t.status,
        toAddress: t.toAddress,
        createdAt: t.createdAt,
      })),
      recentViolations: violations.map(v => JSON.parse(v)),
    });

  } catch (error) {
    console.error('Admin stats error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAdminAuth(handler);
