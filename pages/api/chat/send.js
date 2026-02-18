import { withAuth } from '../../../lib/auth';
import { chatRateLimit } from '../../../lib/rateLimiter';
import { chatModeration } from '../../../lib/chatModeration';
import { prisma } from '../../../lib/database';
import { redis } from '../../../lib/redis';
import { pusherServer, CHANNELS, EVENTS } from '../../../lib/pusher';

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Rate limit
  const rateCheck = await chatRateLimit(req, res);
  if (rateCheck !== true) return;

  const { message, room = 'global' } = req.body;
  const userId = req.user.id;
  const username = req.user.username;

  // Validate message
  if (!message || message.trim().length === 0) {
    return res.status(400).json({ error: 'Empty message' });
  }

  if (message.length > 200) {
    return res.status(400).json({ error: 'Message too long (max 200 chars)' });
  }

  try {
    // Check moderation
    const moderation = await chatModeration.checkMessage(message, userId);

    if (!moderation.allowed) {
      if (moderation.reason === 'banned') {
        return res.status(403).json({
          error: 'You have been banned for violating chat rules',
          violations: moderation.violations,
        });
      }

      return res.status(400).json({
        error: 'Message blocked due to inappropriate content',
        violations: moderation.violations,
      });
    }

    const finalMessage = moderation.filtered || message;

    // Save to database
    const chatMessage = await prisma.chatMessage.create({
      data: {
        userId,
        room,
        message: finalMessage,
      },
    });

    // Broadcast via Pusher
    await pusherServer.trigger(CHANNELS.GLOBAL_CHAT, EVENTS.CHAT_MESSAGE, {
      id: chatMessage.id,
      userId,
      username,
      message: finalMessage,
      room,
      timestamp: chatMessage.createdAt,
    });

    return res.json({
      success: true,
      message: finalMessage,
      id: chatMessage.id,
    });

  } catch (error) {
    console.error('Chat error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
