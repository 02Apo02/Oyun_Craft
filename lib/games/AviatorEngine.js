import { ProvablyFairService } from '../ProvablyFairService';
import { redis } from '../redis';
import { pusherServer, CHANNELS, EVENTS } from '../pusher';

export class AviatorEngine {
  constructor() {
    this.gameState = 'WAITING'; // WAITING, FLYING, CRASHED
    this.currentMultiplier = 1.00;
    this.startTime = null;
    this.crashPoint = null;
    this.bets = new Map(); // userId -> { amount, autoCashout, cashedOut }
    this.players = new Map(); // All players in current round
    this.roundId = null;
    this.serverSeed = null;
    this.clientSeed = 'client-seed-v1'; // Can be rotated
    this.nonce = 0;
  }

  async initializeRound() {
    this.roundId = `aviator_${Date.now()}`;
    this.gameState = 'WAITING';
    this.currentMultiplier = 1.00;
    this.bets.clear();
    this.players.clear();
    this.serverSeed = ProvablyFairService.generateServerSeed();
    this.nonce++;

    // Calculate crash point immediately (provably fair)
    this.crashPoint = ProvablyFairService.calculateAviatorResult(
      this.serverSeed,
      this.clientSeed,
      this.nonce,
      'AVIATOR'
    );

    // Cache round data
    await redis.setex(`aviator:${this.roundId}`, 300, JSON.stringify({
      serverSeedHash: ProvablyFairService.hashServerSeed(this.serverSeed),
      crashPoint: this.crashPoint,
      state: 'WAITING',
    }));

    // Notify players
    await pusherServer.trigger(CHANNELS.AVIATOR, EVENTS.AVIATOR_CRASH, {
      roundId: this.roundId,
      serverSeedHash: ProvablyFairService.hashServerSeed(this.serverSeed),
      status: 'waiting',
      nextRoundIn: 5000,
    });

    // Start betting phase (5 seconds)
    setTimeout(() => this.startFlying(), 5000);
  }

  async startFlying() {
    this.gameState = 'FLYING';
    this.startTime = Date.now();

    await pusherServer.trigger(CHANNELS.AVIATOR, EVENTS.AVIATOR_FLYING, {
      roundId: this.roundId,
      status: 'flying',
      startTime: this.startTime,
    });

    // Start multiplier update loop
    this.updateLoop();

    // Schedule crash
    const crashTime = this.calculateCrashTime();
    setTimeout(() => this.crash(), crashTime);
  }

  calculateCrashTime() {
    // How long to reach crash point at 1.01x per 100ms
    // Formula: multiplier = 1.006 ^ (time / 100ms) approximately
    // Simplified: linear growth for visual, actual check against crashPoint
    const growthRate = 0.015; // 1.5% per tick
    let time = 0;
    let multiplier = 1.00;

    while (multiplier < this.crashPoint) {
      multiplier *= (1 + growthRate);
      time += 100;
      if (time > 30000) break; // Max 30 seconds
    }

    return time;
  }

  async updateLoop() {
    if (this.gameState !== 'FLYING') return;

    const elapsed = Date.now() - this.startTime;
    // Exponential growth formula
    this.currentMultiplier = Math.pow(1.009, elapsed / 50);

    if (this.currentMultiplier >= this.crashPoint) {
      this.currentMultiplier = this.crashPoint;
    }

    await pusherServer.trigger(CHANNELS.AVIATOR, 'multiplier-update', {
      multiplier: this.currentMultiplier.toFixed(2),
      elapsed,
    });

    if (this.currentMultiplier < this.crashPoint) {
      setTimeout(() => this.updateLoop(), 50);
    }
  }

  async crash() {
    if (this.gameState === 'CRASHED') return;

    this.gameState = 'CRASHED';
    this.currentMultiplier = this.crashPoint;

    // Process losing bets
    for (const [userId, bet] of this.bets) {
      if (!bet.cashedOut) {
        await this.processLoss(userId, bet);
      }
    }

    // Reveal server seed
    await pusherServer.trigger(CHANNELS.AVIATOR, EVENTS.AVIATOR_CRASH, {
      roundId: this.roundId,
      crashPoint: this.crashPoint.toFixed(2),
      serverSeed: this.serverSeed,
      status: 'crashed',
    });

    // Save to database
    await this.saveRoundHistory();

    // Start next round after 3 seconds
    setTimeout(() => this.initializeRound(), 3000);
  }

  async placeBet(userId, amount, autoCashout = null) {
    if (this.gameState !== 'WAITING') {
      throw new Error('Betting closed');
    }

    if (this.bets.has(userId)) {
      throw new Error('Already bet this round');
    }

    // Deduct balance (check in API route)
    this.bets.set(userId, {
      amount,
      autoCashout,
      cashedOut: false,
      cashoutMultiplier: null,
    });

    this.players.set(userId, {
      bet: amount,
      username: null, // Will be filled from API
    });

    await pusherServer.trigger(CHANNELS.AVIATOR, EVENTS.AVIATOR_BET, {
      userId,
      amount,
      playerCount: this.bets.size,
    });

    return { success: true, roundId: this.roundId };
  }

  async cashout(userId) {
    if (this.gameState !== 'FLYING') {
      throw new Error('Cannot cashout now');
    }

    const bet = this.bets.get(userId);
    if (!bet || bet.cashedOut) {
      throw new Error('No active bet');
    }

    const multiplier = this.currentMultiplier;
    const winAmount = bet.amount * multiplier;

    bet.cashedOut = true;
    bet.cashoutMultiplier = multiplier;

    await pusherServer.trigger(CHANNELS.AVIATOR, EVENTS.AVIATOR_CASHOUT, {
      userId,
      multiplier: multiplier.toFixed(2),
      winAmount: winAmount.toFixed(2),
    });

    return { multiplier, winAmount };
  }

  async autoCashoutCheck() {
    if (this.gameState !== 'FLYING') return;

    for (const [userId, bet] of this.bets) {
      if (!bet.cashedOut && bet.autoCashout && this.currentMultiplier >= bet.autoCashout) {
        await this.cashout(userId);
      }
    }
  }

  async processLoss(userId, bet) {
    // Already deducted, just record
    await pusherServer.trigger(CHANNELS.USER(userId), 'bet-lost', {
      roundId: this.roundId,
      amount: bet.amount,
    });
  }

  async saveRoundHistory() {
    // Bulk insert to database
    const records = [];
    for (const [userId, bet] of this.bets) {
      records.push({
        userId,
        roundId: this.roundId,
        betAmount: bet.amount,
        winAmount: bet.cashedOut ? bet.amount * bet.cashoutMultiplier : 0,
        multiplier: bet.cashoutMultiplier || 0,
        crashedAt: this.crashPoint,
      });
    }

    // Save via API batch insert
    await redis.setex(`aviator_history:${this.roundId}`, 86400, JSON.stringify({
      roundId: this.roundId,
      crashPoint: this.crashPoint,
      serverSeed: this.serverSeed,
      bets: records,
    }));
  }

  getCurrentState() {
    return {
      roundId: this.roundId,
      state: this.gameState,
      multiplier: this.currentMultiplier.toFixed(2),
      players: this.players.size,
      serverSeedHash: this.serverSeed ? ProvablyFairService.hashServerSeed(this.serverSeed) : null,
    };
  }
}

// Singleton instance
let aviatorInstance = null;

export function getAviatorEngine() {
  if (!aviatorInstance) {
    aviatorInstance = new AviatorEngine();
    aviatorInstance.initializeRound();
  }
  return aviatorInstance;
}

export default AviatorEngine;
