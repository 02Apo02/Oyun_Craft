import { ProvablyFairService } from '../ProvablyFairService';

export class BackgammonEngine {
  constructor() {
    this.boardSize = 24;
    this.initialSetup = {
      white: { 0: 2, 11: 5, 16: 3, 18: 5 }, // Starting positions
      black: { 23: 2, 12: 5, 7: 3, 5: 5 },
    };
  }

  createGame(serverSeed, clientSeed, nonce) {
    return {
      board: this.initializeBoard(),
      bar: { white: 0, black: 0 },
      off: { white: 0, black: 0 },
      currentPlayer: 'white',
      dice: [],
      movesLeft: [],
      phase: 'ROLL', // ROLL, MOVE
      turn: 1,
      history: [],
    };
  }

  initializeBoard() {
    const board = Array(24).fill(null).map(() => ({ white: 0, black: 0 }));

    // White pieces
    board[0].white = 2;
    board[11].white = 5;
    board[16].white = 3;
    board[18].white = 5;

    // Black pieces
    board[23].black = 2;
    board[12].black = 5;
    board[7].black = 3;
    board[5].black = 5;

    return board;
  }

  rollDice(serverSeed, clientSeed, nonce, rollCount = 0) {
    const dice1 = this.generateDie(serverSeed, clientSeed, nonce, rollCount * 2);
    const dice2 = this.generateDie(serverSeed, clientSeed, nonce, rollCount * 2 + 1);

    const dice = [dice1, dice2];

    // Double
    if (dice1 === dice2) {
      dice.push(dice1, dice2); // 4 moves
    }

    return {
      dice,
      isDouble: dice1 === dice2,
      total: dice.reduce((a, b) => a + b, 0),
    };
  }

  generateDie(serverSeed, clientSeed, nonce, offset) {
    const result = ProvablyFairService.generateGameResult(
      serverSeed,
      clientSeed,
      nonce + offset,
      'DICE'
    );
    return Math.floor(result / 16.67) + 1; // 1-6
  }

  getValidMoves(gameState, from) {
    const moves = [];
    const player = gameState.currentPlayer;
    const opponent = player === 'white' ? 'black' : 'white';
    const direction = player === 'white' ? 1 : -1;

    for (const die of gameState.movesLeft) {
      const to = from + (die * direction);

      // Bearing off
      if (this.canBearOff(gameState, player) && this.isValidBearOff(from, to, player)) {
        moves.push({ from, to: 'off', die });
        continue;
      }

      // Regular move
      if (to >= 0 && to < 24) {
        const targetPoint = gameState.board[to];
        // Can move if opponent has 0 or 1 piece there
        if (targetPoint[opponent] <= 1) {
          moves.push({ from, to, die });
        }
      }
    }

    return moves;
  }

  canBearOff(gameState, player) {
    // All pieces in home board
    const homeStart = player === 'white' ? 18 : 0;
    const homeEnd = player === 'white' ? 23 : 5;

    for (let i = 0; i < 24; i++) {
      if (i < homeStart || i > homeEnd) {
        if (gameState.board[i][player] > 0) return false;
      }
    }
    return gameState.bar[player] === 0;
  }

  isValidBearOff(from, to, player) {
    if (player === 'white') {
      return from >= 18 && to >= 24;
    } else {
      return from <= 5 && to < 0;
    }
  }

  makeMove(gameState, from, to, die) {
    const player = gameState.currentPlayer;
    const opponent = player === 'white' ? 'black' : 'white';

    // Remove from source
    if (from === 'bar') {
      gameState.bar[player]--;
    } else {
      gameState.board[from][player]--;
    }

    // Add to destination or bear off
    if (to === 'off') {
      gameState.off[player]++;
    } else {
      // Hit opponent if single piece
      if (gameState.board[to][opponent] === 1) {
        gameState.board[to][opponent]--;
        gameState.bar[opponent]++;
      }
      gameState.board[to][player]++;
    }

    // Remove used die
    const dieIndex = gameState.movesLeft.indexOf(die);
    if (dieIndex > -1) {
      gameState.movesLeft.splice(dieIndex, 1);
    }

    // Record move
    gameState.history.push({ player, from, to, die });

    return gameState;
  }

  checkWin(gameState) {
    if (gameState.off.white === 15) return 'white';
    if (gameState.off.black === 15) return 'black';
    return null;
  }

  switchTurn(gameState) {
    gameState.currentPlayer = gameState.currentPlayer === 'white' ? 'black' : 'white';
    gameState.phase = 'ROLL';
    gameState.dice = [];
    gameState.movesLeft = [];
    gameState.turn++;
    return gameState;
  }

  // Calculate pip count (distance to bear off)
  calculatePips(gameState, player) {
    let pips = 0;
    const direction = player === 'white' ? 1 : -1;
    const home = player === 'white' ? 24 : 1;

    // Bar pieces
    pips += gameState.bar[player] * 25;

    // Board pieces
    for (let i = 0; i < 24; i++) {
      const count = gameState.board[i][player];
      if (count > 0) {
        const distance = player === 'white' ? (24 - i) : (i + 1);
        pips += count * distance;
      }
    }

    return pips;
  }
}

export default BackgammonEngine;
