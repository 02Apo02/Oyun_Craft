import { ProvablyFairService } from '../ProvablyFairService';

export class DiceEngine {
  roll(serverSeed, clientSeed, nonce) {
    const result = ProvablyFairService.generateGameResult(
      serverSeed,
      clientSeed,
      nonce,
      'DICE'
    );

    return {
      result: parseFloat(result.toFixed(2)),
    };
  }

  calculateWin(rollResult, target, isOver) {
    const win = isOver ? rollResult > target : rollResult < target;

    // Calculate multiplier based on probability
    // P(win) = target / 100 for under, (100 - target) / 100 for over
    const winProbability = isOver ? (100 - target) / 100 : target / 100;
    const multiplier = (0.99 / winProbability); // 1% house edge

    return {
      win,
      multiplier: parseFloat(multiplier.toFixed(4)),
      roll: rollResult,
    };
  }

  // Validate bet parameters
  validateBet(target, isOver) {
    if (target < 1 || target > 99) {
      return { valid: false, error: 'Target must be between 1 and 99' };
    }

    // Max multiplier check (prevent extreme bets)
    const winProbability = isOver ? (100 - target) / 100 : target / 100;
    const multiplier = 0.99 / winProbability;

    if (multiplier > 9900) { // Max 9900x
      return { valid: false, error: 'Target too extreme' };
    }

    return { valid: true };
  }
}

export default DiceEngine;
