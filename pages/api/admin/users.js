import { withAdminAuth } from '../../../lib/auth';
import { prisma } from '../../../lib/database';

async function handler(req, res) {
  const { method } = req;

  try {
    if (method === 'GET') {
      // List users
      const { search, page = 1, limit = 20 } = req.query;

      const where = search ? {
        OR: [
          { username: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ],
      } : {};

      const [users, total] = await Promise.all([
        prisma.user.findMany({
          where,
          skip: (parseInt(page) - 1) * parseInt(limit),
          take: parseInt(limit),
          orderBy: { createdAt: 'desc' },
          include: {
            wallet: true,
          },
        }),
        prisma.user.count({ where }),
      ]);

      return res.json({
        users: users.map(u => ({
          id: u.id,
          username: u.username,
          email: u.email,
          balance: u.wallet ? parseFloat(u.wallet.balance) : 0,
          isBanned: u.isBanned,
          banReason: u.banReason,
          banUntil: u.banUntil,
          createdAt: u.createdAt,
          lastLogin: u.lastLogin,
        })),
        total,
        page: parseInt(page),
        totalPages: Math.ceil(total / parseInt(limit)),
      });
    }

    if (method === 'POST') {
      const { action, userId, data } = req.body;

      switch (action) {
        case 'ban':
          const { reason, duration } = data; // duration in minutes
          const banUntil = duration ? new Date(Date.now() + duration * 60000) : null;

          await prisma.user.update({
            where: { id: userId },
            data: {
              isBanned: true,
              banReason: reason,
              banUntil,
            },
          });

          // Log action
          await prisma.adminAction.create({
            data: {
              adminId: 'admin',
              action: 'BAN_USER',
              targetUserId: userId,
              details: `Banned for: ${reason}, until: ${banUntil}`,
            },
          });

          return res.json({ success: true, message: 'User banned' });

        case 'unban':
          await prisma.user.update({
            where: { id: userId },
            data: {
              isBanned: false,
              banReason: null,
              banUntil: null,
            },
          });

          await prisma.adminAction.create({
            data: {
              adminId: 'admin',
              action: 'UNBAN_USER',
              targetUserId: userId,
            },
          });

          return res.json({ success: true, message: 'User unbanned' });

        case 'edit_balance':
          const { amount, reason } = data;

          await prisma.wallet.update({
            where: { userId },
            data: {
              balance: {
                increment: amount,
              },
            },
          });

          // Create transaction record
          await prisma.transaction.create({
            data: {
              userId,
              type: amount > 0 ? 'BONUS' : 'GAME_LOSS',
              amount: Math.abs(amount),
              status: 'COMPLETED',
              notes: `Admin adjustment: ${reason}`,
              processedBy: 'admin',
            },
          });

          await prisma.adminAction.create({
            data: {
              adminId: 'admin',
              action: 'EDIT_BALANCE',
              targetUserId: userId,
              details: `Amount: ${amount}, Reason: ${reason}`,
            },
          });

          return res.json({ success: true, message: 'Balance updated' });

        default:
          return res.status(400).json({ error: 'Invalid action' });
      }
    }

    return res.status(405).json({ error: 'Method not allowed' });

  } catch (error) {
    console.error('Admin users error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAdminAuth(handler);
