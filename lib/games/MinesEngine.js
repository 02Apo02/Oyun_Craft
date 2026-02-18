import { ProvablyFairService } from '../ProvablyFairService';

export class MinesEngine {
  constructor() {
    this.gridSize = 25; // 5x5
  }

  createGame(serverSeed, clientSeed, nonce, mineCount) {
    const mines = ProvablyFairService.generateGameResult(
      serverSeed,
      clientSeed,
      nonce,
      'MINES'
    );

    // Adjust mine count if needed
    const actualMines = mines.slice(0, Math.min(mineCount, 24));

    return {
      mines: actualMines,
      revealed: [],
      multiplier: 1.00,
      gameOver: false,
      won: false,
    };
  }

  revealTile(gameState, tileIndex) {
    if (gameState.gameOver || gameState.revealed.includes(tileIndex)) {
      return { valid: false, reason: 'Invalid move' };
    }

    const isMine = gameState.mines.includes(tileIndex);

    if (isMine) {
      gameState.gameOver = true;
      gameState.won = false;
      gameState.revealed.push(tileIndex);
      return {
        valid: true,
        hitMine: true,
        gameOver: true,
        revealedMines: gameState.mines,
      };
    }

    gameState.revealed.push(tileIndex);

    // Calculate new multiplier
    const safeTiles = this.gridSize - gameState.mines.length;
    const revealedSafe = gameState.revealed.length;

    // House edge 1%
    gameState.multiplier = this.calculateMultiplier(
      gameState.mines.length,
      revealedSafe
    );

    // Check if all safe tiles revealed
    if (revealedSafe === safeTiles) {
      gameState.gameOver = true;
      gameState.won = true;
    }

    return {
      valid: true,
      hitMine: false,
      multiplier: gameState.multiplier,
      gameOver: gameState.gameOver,
      won: gameState.won,
    };
  }

  calculateMultiplier(mineCount, revealedCount) {
    // Formula: (25 / (25 - mineCount)) * ((25 - mineCount - revealedCount) / (25 - revealedCount))
    // Simplified with house edge
    const grid = 25;
    let multiplier = 1.00;

    for (let i = 0; i < revealedCount; i++) {
      multiplier *= (grid - i) / (grid - mineCount - i);
    }

    return multiplier * 0.99; // 1% house edge
  }

  cashout(gameState, betAmount) {
    if (gameState.gameOver) {
      return { valid: false, reason: 'Game already over' };
    }

    const winAmount = betAmount * gameState.multiplier;
    gameState.gameOver = true;
    gameState.won = true;

    return {
      valid: true,
      winAmount,
      multiplier: gameState.multiplier,
    };
  }
}

export default MinesEngine;
