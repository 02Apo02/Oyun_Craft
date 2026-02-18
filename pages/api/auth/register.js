import bcrypt from 'bcryptjs';
import { prisma } from '../../../lib/database';
import { generateToken } from '../../../lib/auth';

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { username, email, password, referralCode } = req.body;

  // Validation
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ error: 'Username must be 3-20 characters' });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  try {
    // Check if username exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { username: { equals: username, mode: 'insensitive' } },
          ...(email ? [{ email: { equals: email, mode: 'insensitive' } }] : []),
        ],
      },
    });

    if (existingUser) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user with wallet
    const user = await prisma.user.create({
      data: {
        username,
        email,
        password: hashedPassword,
        wallet: {
          create: {
            balance: 1000, // Demo starting balance
          },
        },
      },
      include: {
        wallet: true,
      },
    });

    // Handle referral
    if (referralCode) {
      const referrer = await prisma.user.findFirst({
        where: { username: referralCode },
      });

      if (referrer) {
        await prisma.referral.create({
          data: {
            referrerId: referrer.id,
            referredId: user.id,
          },
        });

        // Give bonus to referrer
        await prisma.wallet.update({
          where: { userId: referrer.id },
          data: {
            balance: { increment: 100 },
          },
        });
      }
    }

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
      },
    });

  } catch (error) {
    console.error('Register error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default handler;
