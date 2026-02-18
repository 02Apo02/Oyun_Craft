import { withAuth } from '../../../lib/auth';
import { prisma } from '../../../lib/database';

async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const wallet = await prisma.wallet.findUnique({
      where: { userId: req.user.id },
    });

    if (!wallet) {
      return res.status(404).json({ error: 'Wallet not found' });
    }

    return res.json({
      balance: parseFloat(wallet.balance),
      totalDeposited: parseFloat(wallet.totalDeposited),
      totalWithdrawn: parseFloat(wallet.totalWithdrawn),
      totalWagered: parseFloat(wallet.totalWagered),
      totalWon: parseFloat(wallet.totalWon),
      trc20Address: wallet.trc20Address,
    });
  } catch (error) {
    console.error('Balance error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
