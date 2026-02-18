import { withAuth } from '../../../lib/auth';
import { prisma } from '../../../lib/database';

async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { room = 'global', limit = 50, before } = req.query;

  try {
    const messages = await prisma.chatMessage.findMany({
      where: {
        room,
        isDeleted: false,
        ...(before && {
          createdAt: {
            lt: new Date(before),
          },
        }),
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: parseInt(limit),
      include: {
        user: {
          select: {
            username: true,
            vipLevel: true,
          },
        },
      },
    });

    return res.json({
      messages: messages.reverse().map(m => ({
        id: m.id,
        username: m.user.username,
        vipLevel: m.user.vipLevel,
        message: m.message,
        timestamp: m.createdAt,
      })),
    });

  } catch (error) {
    console.error('Chat history error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
