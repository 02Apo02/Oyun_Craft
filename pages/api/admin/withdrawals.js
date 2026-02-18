import { withAdminAuth } from '../../../lib/auth';
import { prisma } from '../../../lib/database';
import { pusherServer, CHANNELS, EVENTS } from '../../../lib/pusher';

async function handler(req, res) {
  const { method } = req;

  try {
    if (method === 'GET') {
      const { status = 'PENDING', page = 1, limit = 20 } = req.query;

      const where = {
        type: 'WITHDRAW',
        ...(status !== 'ALL' && { status }),
      };

      const [transactions, total] = await Promise.all([
        prisma.transaction.findMany({
          where,
          skip: (parseInt(page) - 1) * parseInt(limit),
          take: parseInt(limit),
          orderBy: { createdAt: 'desc' },
          include: {
            user: {
              select: {
                username: true,
                wallet: {
                  select: {
                    trc20Address: true,
                  },
                },
              },
            },
          },
        }),
        prisma.transaction.count({ where }),
      ]);

      return res.json({
        withdrawals: transactions.map(t => ({
          id: t.id,
          username: t.user.username,
          amount: parseFloat(t.amount),
          fee: parseFloat(t.fee),
          status: t.status,
          toAddress: t.toAddress,
          userWalletAddress: t.user.wallet?.trc20Address,
          txHash: t.txHash,
          createdAt: t.createdAt,
          processedBy: t.processedBy,
        })),
        total,
        page: parseInt(page),
        totalPages: Math.ceil(total / parseInt(limit)),
      });
    }

    if (method === 'POST') {
      const { action, transactionId, data } = req.body;

      const transaction = await prisma.transaction.findUnique({
        where: { id: transactionId },
        include: { user: true },
      });

      if (!transaction) {
        return res.status(404).json({ error: 'Transaction not found' });
      }

      switch (action) {
        case 'approve':
          const { txHash } = data;

          await prisma.transaction.update({
            where: { id: transactionId },
            data: {
              status: 'COMPLETED',
              txHash,
              processedBy: 'admin',
            },
          });

          // Notify user
          await pusherServer.trigger(
            CHANNELS.USER(transaction.userId),
            'withdrawal-completed',
            {
              transactionId,
              amount: parseFloat(transaction.amount),
              txHash,
            }
          );

          await prisma.adminAction.create({
            data: {
              adminId: 'admin',
              action: 'APPROVE_WITHDRAWAL',
              targetUserId: transaction.userId,
              details: `Amount: ${transaction.amount}, TX: ${txHash}`,
            },
          });

          return res.json({ success: true, message: 'Withdrawal approved' });

        case 'reject':
          const { reason } = data;

          // Refund user
          await prisma.wallet.update({
            where: { userId: transaction.userId },
            data: {
              balance: {
                increment: transaction.amount + transaction.fee,
              },
            },
          });

          await prisma.transaction.update({
            where: { id: transactionId },
            data: {
              status: 'CANCELLED',
              notes: `Rejected: ${reason}`,
              processedBy: 'admin',
            },
          });

          // Notify user
          await pusherServer.trigger(
            CHANNELS.USER(transaction.userId),
            EVENTS.USER_BALANCE,
            {
              refunded: true,
              amount: parseFloat(transaction.amount) + parseFloat(transaction.fee),
            }
          );

          await prisma.adminAction.create({
            data: {
              adminId: 'admin',
              action: 'REJECT_WITHDRAWAL',
              targetUserId: transaction.userId,
              details: `Amount: ${transaction.amount}, Reason: ${reason}`,
            },
          });

          return res.json({ success: true, message: 'Withdrawal rejected and refunded' });

        case 'manual_review':
          await prisma.transaction.update({
            where: { id: transactionId },
            data: {
              status: 'MANUAL_REVIEW',
              processedBy: 'admin',
            },
          });

          return res.json({ success: true, message: 'Marked for manual review' });

        default:
          return res.status(400).json({ error: 'Invalid action' });
      }
    }

    return res.status(405).json({ error: 'Method not allowed' });

  } catch (error) {
    console.error('Admin withdrawals error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAdminAuth(handler);
