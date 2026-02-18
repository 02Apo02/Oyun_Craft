import { withAuth } from '../../../lib/auth';
import { prisma } from '../../../lib/database';

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { trc20Address } = req.body;
  const userId = req.user.id;

  // Validate TRC20 address
  if (!trc20Address || !trc20Address.match(/^T[a-zA-Z0-9]{33}$/)) {
    return res.status(400).json({ error: 'Invalid TRC20 address format' });
  }

  try {
    await prisma.wallet.update({
      where: { userId },
      data: { trc20Address },
    });

    return res.json({
      success: true,
      message: 'TRC20 address updated successfully',
    });
  } catch (error) {
    console.error('Update address error:', error);
    return res.status(500).json({ error: error.message });
  }
}

export default withAuth(handler);
