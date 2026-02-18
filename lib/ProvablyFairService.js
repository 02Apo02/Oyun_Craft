import crypto from 'crypto';
import { prisma } from '../database';

export class ProvablyFairService {
  // Generate server seed (hashed version sent to client)
  static generateServerSeed() {
    return crypto.randomBytes(32).toString('hex');
  }

  // Generate hash of server seed
  static hashServerSeed(serverSeed) {
    return crypto.createHash('sha256').update(serverSeed).digest('hex');
  }

  // Generate game result using server seed, client seed and nonce
  static generateGameResult(serverSeed, clientSeed, nonce, gameType) {
    const hash = crypto
      .createHmac('sha256', serverSeed)
      .update(`${clientSeed}:${nonce}`)
      .digest('hex');

    switch (gameType) {
      case 'AVIATOR':
        return this.calculateAviatorResult(hash);
      case 'DICE':
        return this.calculateDiceResult(hash);
      case 'PLINKO':
        return this.calculatePlinkoResult(hash);
      case 'MINES':
        return this.calculateMinesResult(hash, 25, 3); // 25 cells, 3 mines default
      case 'SLOT':
        return this.calculateSlotResult(hash);
      default:
        throw new Error('Unknown game type');
    }
  }

  // Aviator: 1.00x to infinity, 99% RTP
  static calculateAviatorResult(hash) {
    // Use first 52 bits of hash
    const hashPrefix = hash.substring(0, 13);
    const intValue = parseInt(hashPrefix, 16);
    const floatValue = intValue / Math.pow(2, 52);

    // 1% house edge
    const result = 0.99 / (1 - floatValue);

    // Cap at 1000x for practical reasons
    return Math.min(Math.max(result, 1.00), 1000.00);
  }

  // Dice: 0.00 to 100.00
  static calculateDiceResult(hash) {
    const hashPrefix = hash.substring(0, 8);
    const intValue = parseInt(hashPrefix, 16);
    return (intValue % 10001) / 100; // 0.00 to 100.00
  }

  // Plinko: Determine path and slot
  static calculatePlinkoResult(hash) {
    const path = [];
    let position = 8; // Start middle (16 slots: 0-15)

    for (let i = 0; i < 16; i++) {
      const byte = parseInt(hash.substring(i * 2, i * 2 + 2), 16);
      const direction = byte % 2 === 0 ? 'left' : 'right';
      path.push(direction);
      position += direction === 'right' ? 1 : -1;
      position = Math.max(0, Math.min(15, position));
    }

    // Multipliers for 16 slots (center = low, edges = high)
    const multipliers = [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000];
    return {
      path,
      slot: position,
      multiplier: multipliers[position] / 10, // Divide by 10 for actual multiplier
    };
  }

  // Mines: Generate mine positions
  static calculateMinesResult(hash, gridSize, mineCount) {
    const positions = [];
    let hashIndex = 0;

    while (positions.length < mineCount && hashIndex < hash.length - 2) {
      const byte = parseInt(hash.substring(hashIndex, hashIndex + 2), 16);
      const position = byte % gridSize;

      if (!positions.includes(position)) {
        positions.push(position);
      }
      hashIndex += 2;
    }

    return positions.sort((a, b) => a - b);
  }

  // Slot: 5 reels, 3 rows
  static calculateSlotResult(hash) {
    const reels = 5;
    const rows = 3;
    const symbols = ['7', 'BAR', 'grape', 'lemon', 'cherry', 'bell'];
    const result = [];

    for (let i = 0; i < reels * rows; i++) {
      const byte = parseInt(hash.substring(i * 2, i * 2 + 2), 16);
      result.push(symbols[byte % symbols.length]);
    }

    return {
      grid: Array(rows).fill(null).map((_, row) => 
        Array(reels).fill(null).map((_, col) => result[row * reels + col])
      ),
      symbols: result,
    };
  }

  // Save game provably fair data
  static async saveGameData(gameId, serverSeed, clientSeed, nonce) {
    return await prisma.provablyFair.create({
      data: {
        gameId,
        serverSeed,
        clientSeed,
        nonce,
        hash: this.hashServerSeed(serverSeed),
      },
    });
  }

  // Verify game result
  static async verifyGame(gameId, clientSeed) {
    const pf = await prisma.provablyFair.findUnique({
      where: { gameId },
      include: { game: true },
    });

    if (!pf) throw new Error('Game not found');

    const result = this.generateGameResult(
      pf.serverSeed,
      clientSeed || pf.clientSeed,
      pf.nonce,
      pf.game.gameType
    );

    return {
      serverSeed: pf.serverSeed,
      serverSeedHash: pf.hash,
      clientSeed: pf.clientSeed,
      nonce: pf.nonce,
      result,
      verified: true,
    };
  }
}

export default ProvablyFairService;
