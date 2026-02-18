import { withAdminAuth } from '../../../lib/auth';
import { chatModeration } from '../../../lib/chatModeration';
import { prisma } from '../../../lib/database';
import { redis } from '../../../lib/redis';

async function handler(req, res) {
  const { method } = req;

  try {
    if (method === 'GET') {
      // Get violations
      const violations = await redis.lrange('chat_violations', 0, 99);

      // Get banned words
      const bannedWords = await prisma.bannedWord.findMany({
        orderBy: { level: 'desc' },
      });

      return res.json({
        violations: violations.map(v => JSON.parse(v)),
        bannedWords,
      });
    }

    if (method === 'POST') {
      const { action, data } = req.body;

      switch (action) {
        case 'add_banned_word':
          const { word, level = 2 } = data;
          await chatModeration.addBannedWord(word, level);
          return res.json({ success: true, message: 'Word added to filter' });

        case 'remove_banned_word':
          const { word: wordToRemove } = data;
          await chatModeration.removeBannedWord(wordToRemove);
          return res.json({ success: true, message: 'Word removed from filter' });

        case 'delete_message':
          const { messageId } = data;
          await prisma.chatMessage.update({
            where: { id: messageId },
            data: { isDeleted: true },
          });
          return res.json({ success: true, message: 'Message deleted' });

        case 'mute_user':
          const { userId, duration, reason } = data;
          const muteUntil = new Date(Date.now() + duration * 60000);

          await prisma.user.update({
            where: { id: userId },
            data: {
              isBanned: true,
              banReason: `Chat mute: ${reason}`,
              banUntil: muteUntil,
            },
          });

          await prisma.adminAction.create({
            data: {
              adminId: 'admin',
              action: 'MUTE_USER',
              targetUserId: userId,
              details: `Duration: ${duration}min, Reason: ${reason}`,
            },
          });

          return res.json({ success: true, message: 'User muted' });

        default:
          return res.status(400).json({ error: 'Invalid action' });
      }
    }

    return res.status(405).json({ error: 'Method not allowed' });

  } catch (error) {
    console.error('Admin chat error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAdminAuth(handler);
