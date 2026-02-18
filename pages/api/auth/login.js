import bcrypt from 'bcryptjs';
import { prisma } from '../../../lib/database';
import { generateToken } from '../../../lib/auth';

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  try {
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: username, mode: 'insensitive' } },
          { email: { equals: username, mode: 'insensitive' } },
        ],
      },
      include: {
        wallet: true,
      },
    });

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Check if banned
    if (user.isBanned) {
      if (user.banUntil && user.banUntil > new Date()) {
        return res.status(403).json({
          error: 'Account banned',
          reason: user.banReason,
          until: user.banUntil,
        });
      } else if (user.banUntil && user.banUntil <= new Date()) {
        // Auto unban
        await prisma.user.update({
          where: { id: user.id },
          data: { isBanned: false, banReason: null, banUntil: null },
        });
      } else {
        return res.status(403).json({
          error: 'Account permanently banned',
          reason: user.banReason,
        });
      }
    }

    // Verify password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Update last login
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLogin: new Date() },
    });

    // Generate token
    const token = generateToken(user.id);

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        balance: parseFloat(user.wallet.balance),
        level: user.level,
        vipLevel: user.vipLevel,
        trc20Address: user.wallet.trc20Address,
      },
    });

  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default handler;
