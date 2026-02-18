import jwt from 'jsonwebtoken';
import { prisma } from '../database';

export function withAuth(handler) {
  return async (req, res) => {
    try {
      const token = req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return res.status(401).json({ error: 'No token provided' });
      }

      const decoded = jwt.verify(token, process.env.NEXTAUTH_SECRET);
      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: { wallet: true },
      });

      if (!user || user.isBanned) {
        return res.status(401).json({ error: 'User not found or banned' });
      }

      req.user = user;
      return handler(req, res);
    } catch (error) {
      return res.status(401).json({ error: 'Invalid token' });
    }
  };
}

export function withAdminAuth(handler) {
  return async (req, res) => {
    try {
      const token = req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        return res.status(401).json({ error: 'No token provided' });
      }

      // Check admin secret
      if (token !== process.env.ADMIN_SECRET) {
        return res.status(403).json({ error: 'Invalid admin credentials' });
      }

      return handler(req, res);
    } catch (error) {
      return res.status(401).json({ error: 'Authentication failed' });
    }
  };
}

export function generateToken(userId) {
  return jwt.sign({ userId }, process.env.NEXTAUTH_SECRET, { expiresIn: '7d' });
}
