import { ProvablyFairService } from '../ProvablyFairService';

export class OkeyEngine {
  constructor() {
    this.colors = ['red', 'blue', 'green', 'black'];
    this.numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];
    this.tileCount = 106; // 4 colors × 13 numbers × 2 + 2 jokers
  }

  createDeck(serverSeed, clientSeed, nonce) {
    // Generate shuffle using provably fair
    let deck = [];

    // Create base deck
    for (let c = 0; c < 4; c++) {
      for (let n = 0; n < 13; n++) {
        deck.push({ color: this.colors[c], number: this.numbers[n], id: `${c}_${n}_1` });
        deck.push({ color: this.colors[c], number: this.numbers[n], id: `${c}_${n}_2` });
      }
    }
    // Add jokers (fake okey tiles)
    deck.push({ color: 'joker', number: 0, id: 'joker_1' });
    deck.push({ color: 'joker', number: 0, id: 'joker_2' });

    // Fisher-Yates shuffle using provably fair random
    const hash = ProvablyFairService.generateGameResult(
      serverSeed,
      clientSeed,
      nonce,
      'DICE' // Use dice for random bytes
    );

    // Generate enough random numbers for shuffle
    let randomBytes = '';
    for (let i = 0; i < 10; i++) {
      const result = ProvablyFairService.generateGameResult(
        serverSeed,
        clientSeed,
        nonce + i,
        'DICE'
      );
      randomBytes += Math.floor(result * 1000000).toString(16).padStart(6, '0');
    }

    // Shuffle
    for (let i = deck.length - 1; i > 0; i--) {
      const byteIndex = (deck.length - 1 - i) * 4;
      const randomValue = parseInt(randomBytes.substring(byteIndex, byteIndex + 4), 16);
      const j = randomValue % (i + 1);
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    return deck;
  }

  dealTiles(deck, playerCount = 4) {
    const hands = Array(playerCount).fill(null).map(() => []);
    const tilePerPlayer = 14;

    // Deal tiles
    let deckIndex = 0;
    for (let round = 0; round < tilePerPlayer; round++) {
      for (let player = 0; player < playerCount; player++) {
        hands[player].push(deck[deckIndex++]);
      }
    }

    // Indicator tile (determines okey)
    const indicator = deck[deckIndex++];
    const okeyTile = this.getOkeyTile(indicator);

    // Remaining is draw pile
    const drawPile = deck.slice(deckIndex);

    return {
      hands,
      indicator,
      okeyTile,
      drawPile,
      discardPile: [],
      currentPlayer: 0,
      phase: 'DRAW', // DRAW, PLAY
    };
  }

  getOkeyTile(indicator) {
    if (indicator.color === 'joker') {
      return { color: 'joker', number: 0, isOkey: true };
    }

    let nextNumber = indicator.number + 1;
    if (nextNumber > 13) nextNumber = 1;

    return {
      color: indicator.color,
      number: nextNumber,
      isOkey: true,
    };
  }

  isValidMove(hand, melds, tile, action) {
    // Simplified validation
    if (action === 'discard') {
      return hand.some(t => t.id === tile.id);
    }

    if (action === 'meld') {
      // Check if valid set or run
      return this.validateMeld([...melds, tile]);
    }

    return false;
  }

  validateMeld(tiles) {
    if (tiles.length < 3) return false;

    // Check for set (same number, different colors)
    const numbers = tiles.map(t => t.number);
    const colors = tiles.map(t => t.color);
    const uniqueColors = [...new Set(colors)];

    const isSet = numbers.every(n => n === numbers[0]) && 
                  uniqueColors.length === tiles.length;

    // Check for run (same color, consecutive numbers)
    const isRun = colors.every(c => c === colors[0]) &&
                  this.isConsecutive(numbers.sort((a, b) => a - b));

    return isSet || isRun;
  }

  isConsecutive(numbers) {
    for (let i = 1; i < numbers.length; i++) {
      if (numbers[i] !== numbers[i - 1] + 1) return false;
    }
    return true;
  }

  checkWin(hand, melds) {
    // 101 Okey: All tiles must be in valid melds
    // Simplified: check if hand is empty or all tiles used in melds
    return hand.length === 0 || this.allTilesInMelds(hand, melds);
  }

  allTilesInMelds(hand, melds) {
    // Check if remaining hand tiles can form valid melds
    // This is a simplified check
    return hand.length <= 1; // Can win with 1 tile left (gosterge)
  }

  calculateScore(hand) {
    // Sum of tile values
    return hand.reduce((sum, tile) => {
      if (tile.color === 'joker') return sum + 25;
      if (tile.isOkey) return sum + 15;
      return sum + tile.number;
    }, 0);
  }
}

export default OkeyEngine;
