import { ProvablyFairService } from '../ProvablyFairService';

export class PlinkoEngine {
  constructor() {
    this.rows = 16;
    this.slots = 17; // 0-16
    this.multipliers = {
      low: [1000, 130, 26, 9, 4, 2, 0.2, 0.2, 0.2, 0.2, 2, 4, 9, 26, 130, 1000, 1000],
      medium: [620, 83, 18, 7, 3, 1.5, 0.4, 0.4, 0.4, 0.4, 1.5, 3, 7, 18, 83, 620, 620],
      high: [290, 41, 10, 5, 2, 1, 0.5, 0.5, 0.5, 0.5, 1, 2, 5, 10, 41, 290, 290],
    };
  }

  dropBall(serverSeed, clientSeed, nonce, riskLevel = 'medium') {
    const result = ProvablyFairService.generateGameResult(
      serverSeed,
      clientSeed,
      nonce,
      'PLINKO'
    );

    const path = result.path;
    const slot = result.slot;
    const multiplier = this.multipliers[riskLevel][slot] / 10;

    return {
      path,
      slot,
      multiplier: parseFloat(multiplier.toFixed(2)),
      riskLevel,
    };
  }

  calculateWin(betAmount, result) {
    return betAmount * result.multiplier;
  }

  // RTP simulation
  simulateRTP(riskLevel = 'medium', drops = 100000) {
    const serverSeed = ProvablyFairService.generateServerSeed();
    let totalBet = 0;
    let totalWin = 0;

    for (let i = 0; i < drops; i++) {
      const result = this.dropBall(serverSeed, 'client', i, riskLevel);
      totalBet += 1;
      totalWin += result.multiplier;
    }

    return { 
      rtp: (totalWin / totalBet) * 100, 
      totalBet, 
      totalWin,
      riskLevel 
    };
  }
}

export default PlinkoEngine;
