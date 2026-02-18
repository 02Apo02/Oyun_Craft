import { ProvablyFairService } from '../ProvablyFairService';

export class SlotEngine {
  constructor() {
    this.symbols = {
      '7': { payout: [0, 0, 50, 200, 1000], weight: 1 },
      'BAR': { payout: [0, 0, 20, 50, 200], weight: 2 },
      'grape': { payout: [0, 0, 10, 30, 100], weight: 3 },
      'lemon': { payout: [0, 0, 5, 15, 50], weight: 4 },
      'cherry': { payout: [0, 2, 5, 10, 30], weight: 5 },
      'bell': { payout: [0, 0, 8, 20, 60], weight: 3 },
    };
    this.reels = 5;
    this.rows = 3;
    this.paylines = [
      [1, 1, 1, 1, 1], // Middle
      [0, 0, 0, 0, 0], // Top
      [2, 2, 2, 2, 2], // Bottom
      [0, 1, 2, 1, 0], // V shape
      [2, 1, 0, 1, 2], // Inverted V
    ];
  }

  spin(serverSeed, clientSeed, nonce) {
    const result = ProvablyFairService.generateGameResult(
      serverSeed,
      clientSeed,
      nonce,
      'SLOT'
    );

    const grid = result.grid;
    const wins = this.calculateWins(grid);

    return {
      grid,
      wins,
      totalWin: wins.reduce((sum, win) => sum + win.payout, 0),
    };
  }

  calculateWins(grid) {
    const wins = [];

    for (const payline of this.paylines) {
      const symbols = payline.map((row, col) => grid[row][col]);
      const match = this.checkMatch(symbols);

      if (match.count >= 3) {
        const symbolData = this.symbols[match.symbol];
        wins.push({
          payline,
          symbol: match.symbol,
          count: match.count,
          payout: symbolData.payout[match.count - 1],
        });
      }
    }

    return wins;
  }

  checkMatch(symbols) {
    if (symbols.length === 0) return { symbol: null, count: 0 };

    let currentSymbol = symbols[0];
    let count = 1;

    for (let i = 1; i < symbols.length; i++) {
      if (symbols[i] === currentSymbol) {
        count++;
      } else {
        break;
      }
    }

    return { symbol: currentSymbol, count };
  }

  // Calculate RTP check
  simulateRTP(spins = 100000) {
    const serverSeed = ProvablyFairService.generateServerSeed();
    let totalBet = 0;
    let totalWin = 0;

    for (let i = 0; i < spins; i++) {
      const result = this.spin(serverSeed, 'client', i);
      totalBet += 1;
      totalWin += result.totalWin;
    }

    return { rtp: (totalWin / totalBet) * 100, totalBet, totalWin };
  }
}

export default SlotEngine;
