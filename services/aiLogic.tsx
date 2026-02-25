import { Card, Suit, Player, PlayedCard, SuitOrder, AIStrategy, TrumpBid } from '../types';
import { determineTrickWinner } from './gameLogic';

// ============================================================================
// DEBUG & LOGGING CONFIGURATION
// ============================================================================
const DEBUG_MODE = true;  // Set to false to disable console logs

// Game log storage
interface TrickLog {
  trickNumber: number;
  cards: { playerId: number; playerName: string; card: string }[];
  winnerId: number;
  ledSuit: Suit;
}

interface RoundLog {
  roundNumber: number;
  trumpSuit: Suit;
  trumpBidderId: number;
  isUnder: boolean;
  initialHands: Record<number, string[]>;
  bids: Record<number, { bid: number; playerName: string }>;
  tricks: TrickLog[];
  results: Record<number, { bid: number; won: number; score: number }>;
}

interface GameLog {
  gameId: string;
  startTime: string;
  playerNames: string[];
  rounds: RoundLog[];
}

class GameLogger {
  private static instance: GameLogger;
  private currentGame: GameLog | null = null;
  private currentRound: RoundLog | null = null;
  private trickNumber: number = 0;

  private constructor() {}

  public static getInstance(): GameLogger {
    if (!GameLogger.instance) {
      GameLogger.instance = new GameLogger();
    }
    return GameLogger.instance;
  }

  public startGame(playerNames: string[]) {
    this.currentGame = {
      gameId: `game-${Date.now()}`,
      startTime: new Date().toISOString(),
      playerNames,
      rounds: []
    };
    debugLog('GAME-LOG', `Started new game: ${this.currentGame.gameId}`);
  }

  public startRound(roundNumber: number, trumpSuit: Suit, trumpBidderId: number, initialHands: Record<number, Card[]>, isUnder: boolean) {
    const handsAsStrings: Record<number, string[]> = {};
    Object.entries(initialHands).forEach(([id, cards]) => {
      handsAsStrings[parseInt(id)] = cards.map(c => cardToString(c));
    });

    this.currentRound = {
      roundNumber,
      trumpSuit,
      trumpBidderId,
      isUnder,
      initialHands: handsAsStrings,
      bids: {},
      tricks: [],
      results: {}
    };
    this.trickNumber = 0;
    debugLog('GAME-LOG', `Started round ${roundNumber}, Trump: ${trumpSuit}, Under: ${isUnder}`);
  }

  public logBid(playerId: number, playerName: string, bid: number) {
    if (this.currentRound) {
      this.currentRound.bids[playerId] = { bid, playerName };
      debugLog('GAME-LOG', `${playerName} bid ${bid}`);
    }
  }

  public logTrick(cards: PlayedCard[], winnerId: number, ledSuit: Suit, playerNames: string[]) {
    if (this.currentRound) {
      this.trickNumber++;
      const trickLog: TrickLog = {
        trickNumber: this.trickNumber,
        cards: cards.map(pc => ({
          playerId: pc.playerId,
          playerName: playerNames[pc.playerId],
          card: cardToString(pc.card)
        })),
        winnerId,
        ledSuit
      };
      this.currentRound.tricks.push(trickLog);
      debugLog('GAME-LOG', `Trick ${this.trickNumber}: ${cards.map(pc => `${playerNames[pc.playerId]}:${cardToString(pc.card)}`).join(' → ')} | Winner: ${playerNames[winnerId]}`);
    }
  }

  public endRound(results: Record<number, { bid: number; won: number; score: number }>) {
    if (this.currentRound && this.currentGame) {
      this.currentRound.results = results;
      this.currentGame.rounds.push(this.currentRound);
      debugLog('GAME-LOG', `Round ${this.currentRound.roundNumber} complete`);
      this.currentRound = null;
    }
  }

  public getFullLog(): GameLog | null {
    return this.currentGame;
  }

  public exportLog(): string {
    return JSON.stringify(this.currentGame, null, 2);
  }

  public downloadLog() {
    if (!this.currentGame) return;
    const blob = new Blob([this.exportLog()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `whist-game-${this.currentGame.gameId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  public getRoundLog(roundNumber: number): string | null {
    if (!this.currentGame) return null;
    const round = this.currentGame.rounds.find(r => r.roundNumber === roundNumber);
    if (!round) return null;
    
    // Format the round log in a readable way
    const lines: string[] = [];
    lines.push(`═══════════════════════════════════════════`);
    lines.push(`ROUND ${round.roundNumber} LOG`);
    lines.push(`═══════════════════════════════════════════`);
    lines.push(`Trump: ${round.trumpSuit} (bid by Player ${round.trumpBidderId})`);
    lines.push(`Mode: ${round.isUnder ? 'UNDER' : 'OVER'}`);
    lines.push(``);
    
    // Initial hands
    lines.push(`── INITIAL HANDS ──`);
    Object.entries(round.initialHands).forEach(([playerId, cards]) => {
      const playerName = this.currentGame!.playerNames[parseInt(playerId)] || `Player ${playerId}`;
      lines.push(`${playerName}: ${(cards as string[]).join(', ')}`);
    });
    lines.push(``);
    
    // Bids
    lines.push(`── BIDS ──`);
    Object.entries(round.bids).forEach(([playerId, bidInfo]) => {
      lines.push(`${bidInfo.playerName}: ${bidInfo.bid}`);
    });
    lines.push(``);
    
    // Tricks
    lines.push(`── TRICKS ──`);
    round.tricks.forEach(trick => {
      const cardsPlayed = trick.cards.map(c => `${c.playerName}:${c.card}`).join(' → ');
      const winnerName = trick.cards.find(c => c.playerId === trick.winnerId)?.playerName || `Player ${trick.winnerId}`;
      lines.push(`Trick ${trick.trickNumber}: ${cardsPlayed} | Winner: ${winnerName}`);
    });
    lines.push(``);
    
    // Results
    lines.push(`── RESULTS ──`);
    Object.entries(round.results).forEach(([playerId, result]) => {
      const playerName = this.currentGame!.playerNames[parseInt(playerId)] || `Player ${playerId}`;
      const status = result.bid === result.won ? '✓' : '✗';
      const diff = result.won - result.bid;
      lines.push(`${playerName}: Bid ${result.bid}, Won ${result.won} (${diff >= 0 ? '+' : ''}${diff}) → ${result.score} pts ${status}`);
    });
    lines.push(`═══════════════════════════════════════════`);
    
    return lines.join('\n');
  }

  public getCurrentRoundLog(): string | null {
    if (!this.currentRound) return null;
    
    // Format current round (may be incomplete)
    const round = this.currentRound;
    const lines: string[] = [];
    lines.push(`═══════════════════════════════════════════`);
    lines.push(`ROUND ${round.roundNumber} LOG (Current)`);
    lines.push(`═══════════════════════════════════════════`);
    lines.push(`Trump: ${round.trumpSuit} (bid by Player ${round.trumpBidderId})`);
    lines.push(`Mode: ${round.isUnder ? 'UNDER' : 'OVER'}`);
    lines.push(``);
    
    // Initial hands
    lines.push(`── INITIAL HANDS ──`);
    Object.entries(round.initialHands).forEach(([playerId, cards]) => {
      const playerName = this.currentGame?.playerNames[parseInt(playerId)] || `Player ${playerId}`;
      lines.push(`${playerName}: ${(cards as string[]).join(', ')}`);
    });
    lines.push(``);
    
    // Bids
    if (Object.keys(round.bids).length > 0) {
      lines.push(`── BIDS ──`);
      Object.entries(round.bids).forEach(([playerId, bidInfo]) => {
        lines.push(`${bidInfo.playerName}: ${bidInfo.bid}`);
      });
      lines.push(``);
    }
    
    // Tricks so far
    if (round.tricks.length > 0) {
      lines.push(`── TRICKS ──`);
      round.tricks.forEach(trick => {
        const cardsPlayed = trick.cards.map(c => `${c.playerName}:${c.card}`).join(' → ');
        const winnerName = trick.cards.find(c => c.playerId === trick.winnerId)?.playerName || `Player ${trick.winnerId}`;
        lines.push(`Trick ${trick.trickNumber}: ${cardsPlayed} | Winner: ${winnerName}`);
      });
    }
    lines.push(`═══════════════════════════════════════════`);
    
    return lines.join('\n');
  }

  public async copyRoundLog(roundNumber: number): Promise<boolean> {
    const log = this.getRoundLog(roundNumber);
    if (!log) return false;
    
    try {
      await navigator.clipboard.writeText(log);
      return true;
    } catch (err) {
      console.error('Failed to copy log:', err);
      return false;
    }
  }
}

export const gameLogger = GameLogger.getInstance();

// ============================================================================
// DEBUG UTILITIES
// ============================================================================
function debugLog(category: string, ...args: any[]) {
  if (DEBUG_MODE) {
    console.log(`🤖 [${category}]`, ...args);
  }
}

function cardToString(card: Card): string {
  const rankNames: Record<number, string> = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J' };
  const suitSymbols: Record<string, string> = { 
    'Clubs': '♣', 'Diamonds': '♦', 'Hearts': '♥', 'Spades': '♠' 
  };
  const rank = rankNames[card.rank] || card.rank.toString();
  const suit = suitSymbols[card.suit] || card.suit;
  return `${rank}${suit}`;
}

function handToString(cards: Card[]): string {
  return cards.map(cardToString).join(', ');
}

// ============================================================================
// CONSTANTS & CONFIGURATION
// ============================================================================
const MC_ITERATIONS = 200;
const SIM_TIME_CAP_MS = 140;
const ENDGAME_THRESHOLD = 4;

const DIFFICULTY_SETTINGS = {
  easy: { mcIterations: 50, randomness: 0.25, aggressionMod: 0.8 },
  medium: { mcIterations: 200, randomness: 0.1, aggressionMod: 1.0 },
  hard: { mcIterations: 400, randomness: 0, aggressionMod: 1.1 }
};

// ============================================================================
// GAME TRACKER - Persistent Memory Across Tricks
// ============================================================================
class GameTracker {
  private static instance: GameTracker;
  public playedCards: Set<string> = new Set();
  public voids: Map<number, Set<Suit>> = new Map();
  public roundHand: Card[] = [];
  public currentRoundId: string = "";
  public trumpsPlayed: number = 0;

  private constructor() {}

  public static getInstance(): GameTracker {
    if (!GameTracker.instance) GameTracker.instance = new GameTracker();
    return GameTracker.instance;
  }

  public reset(roundId: string, hand: Card[]) {
    this.playedCards.clear();
    this.voids.clear();
    this.roundHand = [...hand];
    this.currentRoundId = roundId;
    this.trumpsPlayed = 0;
  }

  public trackCard(card: Card, playerId: number, ledSuit: Suit | null) {
    this.playedCards.add(card.id);
    if (ledSuit && card.suit !== ledSuit && card.suit !== Suit.NoTrump) {
      if (!this.voids.has(playerId)) this.voids.set(playerId, new Set());
      this.voids.get(playerId)!.add(ledSuit);
    }
  }

  public isPlayerVoid(playerId: number, suit: Suit): boolean {
    return this.voids.get(playerId)?.has(suit) || false;
  }

  public getRemainingCards(): Card[] {
    const suits = [Suit.Clubs, Suit.Diamonds, Suit.Hearts, Suit.Spades];
    const all: Card[] = [];
    suits.forEach(s => {
      for (let r = 2; r <= 14; r++) {
        const id = `${s}-${r}`;
        if (!this.playedCards.has(id)) all.push({ suit: s, rank: r, id });
      }
    });
    return all;
  }

  public getRemainingInSuit(suit: Suit): Card[] {
    return this.getRemainingCards().filter(c => c.suit === suit);
  }
  
  public countRemainingTrumps(trumpSuit: Suit, myHand: Card[]): { mine: number; opponents: number } {
    const myTrumps = myHand.filter(c => c.suit === trumpSuit || String(c.suit) === String(trumpSuit)).length;
    const allRemainingTrumps = this.getRemainingInSuit(trumpSuit).length;
    return { mine: myTrumps, opponents: Math.max(0, allRemainingTrumps - myTrumps) };
  }
}

const tracker = GameTracker.getInstance();

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================
function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function groupBySuit(cards: Card[]): Map<Suit, Card[]> {
  const map = new Map<Suit, Card[]>();
  cards.forEach(c => {
    if (!map.has(c.suit)) map.set(c.suit, []);
    map.get(c.suit)!.push(c);
  });
  map.forEach(cards => {
    cards.sort((a, b) => b.rank - a.rank);
  });
  return map;
}

function getLegalMoves(hand: Card[], ledSuit: Suit | null): Card[] {
  if (!ledSuit) return hand;
  const following = hand.filter(c => c.suit === ledSuit);
  return following.length > 0 ? following : hand;
}

// ============================================================================
// HAND EVALUATION FUNCTIONS
// ============================================================================

/**
 * Evaluate a suit's strength for TRUMP BIDDING
 * Returns score, count, and high honors count
 */
function evaluateSuitAsTrump(cards: Card[], suit: Suit): { score: number; count: number; honors: number } {
  const suitCards = cards.filter(c => c.suit === suit).sort((a, b) => b.rank - a.rank);
  if (suitCards.length === 0) return { score: 0, count: 0, honors: 0 };

  let score = 0;

  const hasAce = suitCards.some(c => c.rank === 14);
  const hasKing = suitCards.some(c => c.rank === 13);
  const hasQueen = suitCards.some(c => c.rank === 12);
  const hasJack = suitCards.some(c => c.rank === 11);
  
  const honors = suitCards.filter(c => c.rank >= 11).length;

  if (hasAce) score += 1.5;
  if (hasKing) score += hasAce ? 1.2 : 0.5;
  if (hasQueen) score += (hasAce || hasKing) ? 0.7 : 0.2;
  if (hasJack) score += (hasAce || hasKing || hasQueen) ? 0.4 : 0.1;

  if (suitCards.length >= 5) score += (suitCards.length - 4) * 0.8;
  if (suitCards.length >= 7) score += 0.5;

  score += suitCards.length * 0.2;

  return { score, count: suitCards.length, honors };
}

/**
 * Evaluate hand for NO TRUMP bidding
 */
function evaluateNoTrumpHand(cards: Card[]): { score: number; viable: boolean } {
  const bySuit = groupBySuit(cards);
  const suits = [Suit.Clubs, Suit.Diamonds, Suit.Hearts, Suit.Spades];
  
  let score = 0;
  let stoppedSuits = 0;
  
  suits.forEach(suit => {
    const suitCards = bySuit.get(suit) || [];
    
    const hasAce = suitCards.some(c => c.rank === 14);
    const hasKingWithLength = suitCards.some(c => c.rank === 13) && suitCards.length >= 2;
    const hasQueenWithLength = suitCards.some(c => c.rank === 12) && suitCards.length >= 3;
    
    if (hasAce || hasKingWithLength || hasQueenWithLength) {
      stoppedSuits++;
    }
    
    if (hasAce) score += 1.0;
    if (suitCards.some(c => c.rank === 13)) score += hasAce ? 0.8 : 0.4;
    if (suitCards.some(c => c.rank === 12)) score += 0.2;
  });

  const viable = stoppedSuits >= 3;
  return { score, viable };
}

/**
 * Evaluate expected tricks for TRICK BIDDING
 * FIXED: Better valuation for honor sequences (KQJ)
 */
function evaluateTrickBidHand(hand: Card[], trumpSuit: Suit, isUnder: boolean): number {
  const bySuit = groupBySuit(hand);
  
  let trumpCards = bySuit.get(trumpSuit) || [];
  if (trumpCards.length === 0) {
    trumpCards = hand.filter(c => String(c.suit) === String(trumpSuit));
  }
  
  let expected = 0;
  const breakdown: string[] = [];

  debugLog('TRICK-EVAL', `Hand: ${handToString(hand)}`);
  debugLog('TRICK-EVAL', `Trump: ${trumpSuit}, Trump cards: ${trumpCards.length}, isUnder: ${isUnder}`);

  if (trumpSuit === Suit.NoTrump) {
    bySuit.forEach((cards, suit) => {
      if (cards[0]?.rank === 14) {
        expected += 0.9;
        breakdown.push(`A${suit}: +0.9`);
      }
      if (cards[0]?.rank === 13 && cards.length >= 2) {
        expected += 0.6;
        breakdown.push(`K${suit}: +0.6`);
      }
      if (cards[0]?.rank === 12 && cards.length >= 3) {
        expected += 0.4;
        breakdown.push(`Q${suit}: +0.4`);
      }
      const hasKing = cards.some(c => c.rank === 13);
      const hasQueen = cards.some(c => c.rank === 12);
      const hasJack = cards.some(c => c.rank === 11);
      if (hasKing && hasQueen && hasJack && cards[0]?.rank !== 14) {
        expected += 0.8;
        breakdown.push(`KQJ${suit}: +0.8`);
      }
    });
  } else {
    const trumpLength = trumpCards.length;
    
    trumpCards.forEach((card) => {
      if (card.rank === 14) {
        expected += 0.95;
        breakdown.push(`A trump: +0.95`);
      } else if (card.rank === 13) {
        expected += 0.85;
        breakdown.push(`K trump: +0.85`);
      } else if (card.rank === 12) {
        // Queen is more valuable in Under (less trumps around, Q often beats J/10)
        const qValue = isUnder ? 0.8 : 0.7;
        expected += qValue;
        breakdown.push(`Q trump: +${qValue}`);
      } else if (card.rank === 11) {
        expected += 0.55;
        breakdown.push(`J trump: +0.55`);
      } else if (card.rank === 10) {
        expected += 0.45;
        breakdown.push(`10 trump: +0.45`);
      } else if (card.rank === 9) {
        expected += 0.3;
        breakdown.push(`9 trump: +0.3`);
      } else if (card.rank >= 6) {
        expected += 0.15;
        breakdown.push(`${card.rank} trump: +0.15`);
      }
    });

    if (trumpLength >= 4) {
      const extraTrumps = trumpLength - 3;
      const longBonus = extraTrumps * 0.4;
      expected += longBonus;
      breakdown.push(`Long trump (${trumpLength}): +${longBonus.toFixed(2)}`);
    }

    const sideSuits = [Suit.Clubs, Suit.Diamonds, Suit.Hearts, Suit.Spades].filter(s => 
      s !== trumpSuit && String(s) !== String(trumpSuit)
    );
    
    sideSuits.forEach(suit => {
      const cards = bySuit.get(suit) || hand.filter(c => String(c.suit) === String(suit));
      if (cards.length === 0) {
        if (trumpLength >= 2) {
          const ruffValue = Math.min(1.5, (trumpLength - 1) * 0.4);
          expected += ruffValue;
          breakdown.push(`Void ${suit}: +${ruffValue.toFixed(2)}`);
        }
        return;
      }
      
      const sorted = [...cards].sort((a, b) => b.rank - a.rank);
      const hasAce = sorted[0]?.rank === 14;
      const hasKing = sorted.some(c => c.rank === 13);
      const hasQueen = sorted.some(c => c.rank === 12);
      const hasJack = sorted.some(c => c.rank === 11);
      const hasTen = sorted.some(c => c.rank === 10);
      const hasNine = sorted.some(c => c.rank === 9);
      
      // === A-K-Q SEQUENCES - Very strong, likely 3+ tricks in long suits ===
      if (hasAce && hasKing && hasQueen) {
        if (hasJack && cards.length >= 5) {
          // A-K-Q-J in 5+ cards = ~3.5 tricks (after 4 rounds, the 5th card wins)
          expected += 3.3;
          breakdown.push(`AKQJ${suit} (5+ cards): +3.3`);
        } else if (hasJack && cards.length === 4) {
          // A-K-Q-J in 4 cards = ~3 tricks
          expected += 2.8;
          breakdown.push(`AKQJ${suit} (4 cards): +2.8`);
        } else if (cards.length >= 5) {
          // A-K-Q in 5+ cards = ~2.8 tricks (10-9 may become winners)
          expected += 2.6;
          breakdown.push(`AKQ${suit} (5+ cards): +2.6`);
        } else if (cards.length === 4) {
          // A-K-Q in 4 cards = ~2.3 tricks
          expected += 2.2;
          breakdown.push(`AKQ${suit} (4 cards): +2.2`);
        } else {
          // A-K-Q in 3 cards = ~2 tricks
          expected += 1.9;
          breakdown.push(`AKQ${suit}: +1.9`);
        }
      }
      // K-Q-J sequence (no Ace)
      else if (hasKing && hasQueen && hasJack && !hasAce) {
        if (cards.length >= 5) {
          expected += 1.8;
          breakdown.push(`KQJ${suit} (5+ cards): +1.8`);
        } else if (cards.length >= 4) {
          expected += 1.3;
          breakdown.push(`KQJ${suit} (4 cards): +1.3`);
        } else {
          expected += 0.9;
          breakdown.push(`KQJ${suit}: +0.9`);
        }
      }
      // A-K without Queen
      else if (hasAce && hasKing && !hasQueen) {
        if (cards.length >= 4) {
          expected += 1.9;
          breakdown.push(`AK${suit} (4+ cards): +1.9`);
        } else if (cards.length === 3) {
          expected += 1.7;
          breakdown.push(`AK${suit} (3 cards): +1.7`);
        }
        // AK doubleton handled below
      }
      // K-Q without J or A
      else if (hasKing && hasQueen && !hasAce && !hasJack) {
        if (cards.length >= 4) {
          expected += 1.0;
          breakdown.push(`KQ${suit} (long): +1.0`);
        } else {
          expected += 0.6;
          breakdown.push(`KQ${suit}: +0.6`);
        }
      }
      // Q-J-10 sequence
      else if (hasQueen && hasJack && hasTen && !hasKing && !hasAce) {
        if (cards.length >= 5) {
          expected += 1.0;
          breakdown.push(`QJT${suit} (long): +1.0`);
        } else {
          expected += 0.5;
          breakdown.push(`QJT${suit}: +0.5`);
        }
      }
      // Singleton
      else if (cards.length === 1) {
        if (hasAce) {
          // Singleton Ace = GUARANTEED trick
          expected += 1.0;
          breakdown.push(`A${suit} (singleton): +1.0`);
        } else if (hasKing) {
          expected += 0.4;
          breakdown.push(`K${suit} (singleton): +0.4`);
        }
        if (trumpLength >= 3 && !hasAce) {
          expected += 0.5;
          breakdown.push(`Singleton ${suit} (ruff): +0.5`);
        }
      }
      // Doubleton
      else if (cards.length === 2) {
        if (hasAce && hasKing) {
          // A-K doubleton = 2 guaranteed tricks
          expected += 2.0;
          breakdown.push(`AK${suit} (doubleton): +2.0`);
        } else if (hasAce && hasQueen) {
          expected += 1.4;
          breakdown.push(`AQ${suit}: +1.4`);
        } else if (hasAce) {
          // Doubleton Ace = guaranteed trick + ruff potential
          expected += 1.0;
          breakdown.push(`A${suit} (doubleton): +1.0`);
          if (trumpLength >= 3) {
            expected += 0.4;
            breakdown.push(`Doubleton ${suit} (ruff): +0.4`);
          }
        } else if (hasKing && hasQueen) {
          expected += 0.8;
          breakdown.push(`KQ${suit}: +0.8`);
        } else if (hasKing) {
          expected += 0.35;
          breakdown.push(`K${suit} (doubleton): +0.35`);
        }
        if (trumpLength >= 4 && !hasAce) {
          expected += 0.4;
          breakdown.push(`Doubleton ${suit} (ruff): +0.4`);
        }
      }
      // 3+ cards (not covered by sequences above)
      else if (!hasAce || (!hasKing && !hasQueen)) {
        // Only enter here if we didn't already handle A-K-Q sequences
        if (hasAce) {
          expected += 0.95;
          breakdown.push(`A${suit}: +0.95`);
          
          if (hasKing) {
            expected += 0.8;
            breakdown.push(`K${suit} (with A): +0.8`);
            
            if (hasQueen) {
              expected += 0.6;
              breakdown.push(`Q${suit} (with AK): +0.6`);
            }
          } else if (hasQueen) {
            expected += 0.5;
            breakdown.push(`Q${suit} (with A): +0.5`);
          }
        } else if (hasKing) {
          if (cards.length >= 4) {
            expected += 0.55;
            breakdown.push(`K${suit} (4+ cards): +0.55`);
          } else {
            expected += 0.35;
            breakdown.push(`K${suit}: +0.35`);
          }
        }
      }
    });
  }

  debugLog('TRICK-EVAL', `Breakdown: ${breakdown.join(', ')}`);
  debugLog('TRICK-EVAL', `Total expected: ${expected.toFixed(2)}`);
  
  return expected;
}

function shouldBidZero(hand: Card[], trumpSuit: Suit, isUnder: boolean): boolean {
  if (!isUnder) return false;

  const bySuit = groupBySuit(hand);
  
  let trumpCards = bySuit.get(trumpSuit) || [];
  if (trumpCards.length === 0) {
    trumpCards = hand.filter(c => c.suit === trumpSuit || String(c.suit) === String(trumpSuit));
  }

  // Trump checks - any trump 9+ is dangerous
  if (trumpCards.length > 0) {
    for (const card of trumpCards) {
      if (card.rank >= 9) return false;
    }
    if (trumpCards.length >= 3) return false;
  }

  // Non-trump checks - STRICTER for zero bid
  const allSuits = [Suit.Clubs, Suit.Diamonds, Suit.Hearts, Suit.Spades];
  let totalDangerCards = 0;
  let unsafeSuits = 0;

  for (const suit of allSuits) {
    if (suit === trumpSuit || String(suit) === String(trumpSuit)) continue;

    const cards = bySuit.get(suit) || [];
    if (cards.length === 0) continue;

    const hasAce = cards.some(c => c.rank === 14);
    const hasKing = cards.some(c => c.rank === 13);
    const hasQueen = cards.some(c => c.rank === 12);
    const hasJack = cards.some(c => c.rank === 11);
    const hasTen = cards.some(c => c.rank === 10);
    const lowCards = cards.filter(c => c.rank <= 7);
    const highCards = cards.filter(c => c.rank >= 10);

    // ANY Ace = instant fail (will always win)
    if (hasAce) {
      debugLog('ZERO-CHECK', `❌ FAIL: Ace in ${suit}`);
      return false;
    }

    // King in short suit (< 4 cards) = very dangerous
    if (hasKing && cards.length < 4) {
      debugLog('ZERO-CHECK', `❌ FAIL: King in short ${suit} (${cards.length} cards)`);
      return false;
    }

    // King even in 4 cards without enough low cards to duck
    if (hasKing && lowCards.length < 2) {
      debugLog('ZERO-CHECK', `❌ FAIL: King in ${suit} without cover (${lowCards.length} low cards)`);
      return false;
    }

    // Queen or Jack in very short suit (< 3 cards) = dangerous
    if ((hasQueen || hasJack) && cards.length < 3) {
      debugLog('ZERO-CHECK', `❌ FAIL: Q/J in very short ${suit} (${cards.length} cards)`);
      return false;
    }

    // Jack in 3 cards without low cards to duck
    if (hasJack && cards.length === 3 && lowCards.length < 2) {
      debugLog('ZERO-CHECK', `❌ FAIL: Jack in ${suit} without enough cover`);
      return false;
    }

    // Multiple high cards (10+) in any suit = risky
    if (highCards.length >= 2 && cards.length < 5) {
      totalDangerCards += highCards.length;
      debugLog('ZERO-CHECK', `⚠️ ${highCards.length} high cards in ${suit}`);
    }

    // Count 10s as minor danger
    if (hasTen && cards.length < 4) {
      totalDangerCards += 0.5;
    }

    // More highs than lows = exposed
    const deficit = highCards.length - lowCards.length;
    if (deficit > 0) {
      totalDangerCards += deficit;
      unsafeSuits++;
    }
  }

  // Stricter limits for zero bid
  if (totalDangerCards > 1.5) {
    debugLog('ZERO-CHECK', `❌ FAIL: ${totalDangerCards} danger score > 1.5`);
    return false;
  }

  if (unsafeSuits >= 2) {
    debugLog('ZERO-CHECK', `❌ FAIL: ${unsafeSuits} unsafe suits >= 2`);
    return false;
  }

  // Need enough low cards to duck
  const totalLowCards = hand.filter(c => c.rank <= 7).length;
  if (totalLowCards < 6) {
    debugLog('ZERO-CHECK', `❌ FAIL: Only ${totalLowCards} low cards < 6`);
    return false;
  }

  debugLog('ZERO-CHECK', `✅ PASS: Safe for zero bid`);
  return true;
}

// ============================================================================
// OPPONENT MODELING & SIMULATION
// ============================================================================
function generatePlausibleHands(myHand: Card[], allPlayers: Player[], myId: number): Map<number, Card[]> {
  const remaining = tracker.getRemainingCards().filter(c => !myHand.some(m => m.id === c.id));
  const hands = new Map<number, Card[]>();
  const opponents = allPlayers.filter(p => p.id !== myId);
  
  const pool = shuffleArray(remaining);
  
  opponents.forEach(opp => {
    const oppHand: Card[] = [];
    const needed = opp.hand.length;
    
    for (let i = pool.length - 1; i >= 0 && oppHand.length < needed; i--) {
      const card = pool[i];
      if (!tracker.isPlayerVoid(opp.id, card.suit)) {
        oppHand.push(card);
        pool.splice(i, 1);
      }
    }
    
    while (oppHand.length < needed && pool.length > 0) {
      oppHand.push(pool.pop()!);
    }
    hands.set(opp.id, oppHand);
  });

  return hands;
}

function simulateOpponentPlay(
  oppHand: Card[],
  ledSuit: Suit,
  trumpSuit: Suit,
  currentTrick: PlayedCard[],
  oppPlayer: Player
): Card {
  const legal = getLegalMoves(oppHand, ledSuit);
  if (legal.length === 1) return legal[0];

  const needsTricks = oppPlayer.tricksWon < oppPlayer.currentBid;

  if (needsTricks) {
    const winners = legal.filter(c => {
      const testTrick = [...currentTrick, { playerId: oppPlayer.id, card: c }];
      return determineTrickWinner(testTrick, ledSuit || c.suit, trumpSuit) === oppPlayer.id;
    });
    
    if (winners.length > 0) {
      return winners.sort((a, b) => a.rank - b.rank)[0];
    }
    return legal.sort((a, b) => a.rank - b.rank)[0];
  } else {
    const losers = legal.filter(c => {
      const testTrick = [...currentTrick, { playerId: oppPlayer.id, card: c }];
      return determineTrickWinner(testTrick, ledSuit || c.suit, trumpSuit) !== oppPlayer.id;
    });
    
    if (losers.length > 0) {
      return losers.sort((a, b) => a.rank - b.rank)[0];
    }
    return legal.sort((a, b) => b.rank - a.rank)[0];
  }
}

function simulateTrickToEnd(
  myCard: Card,
  myId: number,
  ledSuit: Suit | null,
  trumpSuit: Suit,
  playedInTrick: PlayedCard[],
  playerHands: Map<number, Card[]>,
  allPlayers: Player[]
): number {
  const trick = [...playedInTrick, { playerId: myId, card: myCard }];
  const actualLedSuit = ledSuit || myCard.suit;
  
  const playOrder = [0, 1, 2, 3];
  const myPos = playOrder.indexOf(myId);
  
  for (let i = 1; i < 4; i++) {
    const nextId = (myPos + i) % 4;
    if (trick.some(t => t.playerId === nextId)) continue;
    
    const oppHand = playerHands.get(nextId) || [];
    if (oppHand.length === 0) continue;
    
    const oppPlayer = allPlayers.find(p => p.id === nextId)!;
    const card = simulateOpponentPlay(oppHand, actualLedSuit, trumpSuit, trick, oppPlayer);
    trick.push({ playerId: nextId, card });
  }

  const winner = determineTrickWinner(trick, actualLedSuit, trumpSuit);
  return winner === myId ? 1 : 0;
}

function solveEndgame(moves: Card[], ledSuit: Suit | null, trumpSuit: Suit, played: PlayedCard[], player: Player): Card {
  const wantToWin = player.tricksWon < player.currentBid;

  const evaluations = moves.map(card => {
    const testTrick = [...played, { playerId: player.id, card }];
    
    if (testTrick.length === 4) {
      const winner = determineTrickWinner(testTrick, ledSuit || card.suit, trumpSuit);
      const wins = winner === player.id;
      return { card, wins, score: wins === wantToWin ? 100 : 0 };
    }
    
    const remaining = tracker.getRemainingInSuit(ledSuit || card.suit);
    const trumpsRemaining = trumpSuit !== Suit.NoTrump ? tracker.getRemainingInSuit(trumpSuit) : [];
    
    const higherExists = remaining.some(c => c.rank > card.rank);
    const canBeTrumped = card.suit !== trumpSuit && trumpsRemaining.length > 0;
    const likelyWins = !higherExists && !canBeTrumped;
    
    const score = likelyWins === wantToWin ? 100 : (wantToWin ? card.rank : 14 - card.rank);
    return { card, wins: likelyWins, score };
  });

  evaluations.sort((a, b) => b.score - a.score);
  return evaluations[0].card;
}

// ============================================================================
// PUBLIC API
// ============================================================================

/**
 * FIXED: More conservative trump bidding
 * With 7 trumps AKQJ974, max bid is 8 (honors + length - 1 for safety)
 */
export const aiDecideTrumpBid = (
  hand: Card[],
  bestBid: TrumpBid | null,
  strategy: AIStrategy = { aggressionFactor: 1, roundsPlayed: 0, successRate: 0, difficulty: 'medium' }
): TrumpBid | null => {
  tracker.reset(`r-${Date.now()}`, hand);
  
  debugLog('TRUMP-BID', `Evaluating hand: ${handToString(hand)}`);

  const suits = [Suit.Clubs, Suit.Diamonds, Suit.Hearts, Suit.Spades];
  let bestSuit = Suit.Clubs;
  let maxScore = -1;
  let bestTrumpCount = 0;
  let bestHonors = 0;

  suits.forEach(suit => {
    const { score, count, honors } = evaluateSuitAsTrump(hand, suit);
    debugLog('TRUMP-BID', `${suit}: score=${score.toFixed(2)}, count=${count}, honors=${honors}`);
    if (score > maxScore) {
      maxScore = score;
      bestSuit = suit;
      bestTrumpCount = count;
      bestHonors = honors;
    }
  });

  const ntEval = evaluateNoTrumpHand(hand);
  if (ntEval.viable && ntEval.score > maxScore * 0.9) {
    maxScore = ntEval.score;
    bestSuit = Suit.NoTrump;
    bestTrumpCount = 0;
    bestHonors = 0;
  }

  // FIXED: Calculate tricks based on trump tricks + ACTUAL side suit winners
  // Trump tricks: honors will win, plus length tricks after pulling opponents' trumps
  // BUT: length bonus only works if you have enough honors to PULL trumps!
  // With AKQJ you can pull all opponents' trumps, with just A you cannot.
  
  // Honor tricks are reliable
  const honorTricks = bestHonors;
  
  // Length bonus depends on having honors to actually pull trumps
  // Scale: 4 honors = 100%, 3 = 75%, 2 = 50%, 1 = 25%, 0 = 0%
  const lengthBonusScale = Math.min(bestHonors / 4, 1);
  const rawLengthBonus = Math.max(0, bestTrumpCount - 4);
  const lengthTricks = rawLengthBonus * lengthBonusScale;
  
  const trumpTricks = Math.min(honorTricks + lengthTricks, bestTrumpCount);
  
  debugLog('TRUMP-BID', `Honor tricks: ${honorTricks}, Length bonus: ${rawLengthBonus} * ${lengthBonusScale.toFixed(2)} = ${lengthTricks.toFixed(2)}`);
  
  // Count ACTUAL side suit winners (not a generic bonus)
  // Aces = winners, protected Kings = partial winners
  let sideWinners = 0;
  const sideSuits = [Suit.Clubs, Suit.Diamonds, Suit.Hearts, Suit.Spades].filter(s => s !== bestSuit);
  
  sideSuits.forEach(suit => {
    const cards = hand.filter(c => c.suit === suit).sort((a, b) => b.rank - a.rank);
    if (cards.length === 0) {
      // Void in side suit - no winners (we're trump holder, ruffing less valuable)
      return;
    }
    
    const hasAce = cards[0]?.rank === 14;
    const hasKing = cards.some(c => c.rank === 13);
    const hasQueen = cards.some(c => c.rank === 12);
    
    if (hasAce) {
      sideWinners += 1; // Ace is a sure winner
      if (hasKing) {
        sideWinners += 0.85; // A-K = almost 2 tricks
        if (hasQueen && cards.length >= 3) {
          sideWinners += 0.6; // A-K-Q with length
        }
      }
    } else if (hasKing) {
      // King without Ace - needs protection
      if (cards.length >= 3) {
        sideWinners += 0.5; // Protected King
      } else if (cards.length === 2 && hasQueen) {
        sideWinners += 0.4; // K-Q doubleton
      }
      // Singleton or doubleton King without Queen = risky, ~0
    } else if (hasQueen && cards.length >= 4) {
      sideWinners += 0.3; // Well-protected Queen
    }
    // J, 10, or lower as highest = 0 winners
  });
  
  let recommended = Math.round(trumpTricks + sideWinners);
  recommended = Math.max(5, Math.min(10, recommended));
  
  debugLog('TRUMP-BID', `Best: ${bestSuit}, honors=${bestHonors}, length=${bestTrumpCount}, trumpTricks=${trumpTricks}, sideWinners=${sideWinners.toFixed(1)}, recommended=${recommended}`);

  if (!bestBid) {
    if (maxScore >= 3.5 && bestTrumpCount >= 4) {
      return { suit: bestSuit, tricks: recommended, bidderId: -1 };
    }
    if (maxScore >= 5 && bestTrumpCount >= 3) {
      return { suit: bestSuit, tricks: recommended, bidderId: -1 };
    }
    debugLog('TRUMP-BID', 'Passing - weak hand');
    return null;
  }

  const canOverbidSameTricks = SuitOrder.indexOf(bestSuit) > SuitOrder.indexOf(bestBid.suit);
  
  if (recommended > bestBid.tricks && maxScore >= 4.5 && bestTrumpCount >= 4) {
    return { suit: bestSuit, tricks: recommended, bidderId: -1 };
  }
  
  if (recommended === bestBid.tricks && canOverbidSameTricks && maxScore >= 4.5) {
    return { suit: bestSuit, tricks: recommended, bidderId: -1 };
  }

  debugLog('TRUMP-BID', 'Passing - cannot overbid profitably');
  return null;
};

export const aiDecideTrickBid = (
  player: Player,
  trumpSuit: Suit,
  otherBidsSum: number,
  isLast: boolean,
  isUnderPotential: boolean,
  strategy: AIStrategy = { aggressionFactor: 1, roundsPlayed: 0, successRate: 0, difficulty: 'medium' }
): number => {
  const hand = player.hand;
  
  debugLog('TRICK-BID', `=== ${player.name} ===`);
  debugLog('TRICK-BID', `Hand: ${handToString(hand)}`);
  debugLog('TRICK-BID', `Trump: ${trumpSuit}, isLast: ${isLast}, isUnder: ${isUnderPotential}`);

  if (isUnderPotential && shouldBidZero(hand, trumpSuit, isUnderPotential)) {
    if (!isLast || otherBidsSum !== 13) {
      debugLog('TRICK-BID', `${player.name} bids 0 (safe hand)`);
      return 0;
    }
  }

  const expected = evaluateTrickBidHand(hand, trumpSuit, isUnderPotential);
  let bid = Math.round(expected * strategy.aggressionFactor);

  bid = Math.max(0, Math.min(13, bid));

  if (isLast && (otherBidsSum + bid === 13)) {
    const upBid = bid + 1;
    const downBid = bid - 1;
    
    if (downBid >= 0 && Math.abs(downBid - expected) <= Math.abs(upBid - expected)) {
      bid = downBid;
    } else if (upBid <= 13) {
      bid = upBid;
    } else {
      bid = Math.max(0, downBid);
    }
  }

  debugLog('TRICK-BID', `${player.name} expected: ${expected.toFixed(2)}, final bid: ${bid}`);
  return bid;
};

export const aiPlayCard = (
  hand: Card[],
  ledSuit: Suit | null,
  trumpSuit: Suit,
  playedCards: PlayedCard[],
  player: Player,
  isUnder: boolean,
  allPlayers: Player[],
  strategy: AIStrategy = { aggressionFactor: 1, roundsPlayed: 0, successRate: 0, difficulty: 'medium' }
): Card => {
  playedCards.forEach(pc => tracker.trackCard(pc.card, pc.playerId, ledSuit));

  const legalMoves = getLegalMoves(hand, ledSuit);
  
  if (legalMoves.length === 1) {
    debugLog('PLAY', `${player.name} plays ${cardToString(legalMoves[0])} (only option)`);
    return legalMoves[0];
  }

  const tricksNeeded = player.currentBid - player.tricksWon;
  const wantToWin = tricksNeeded > 0;
  const isLeading = playedCards.length === 0;

  debugLog('PLAY', `${player.name}: bid ${player.currentBid}, won ${player.tricksWon}, need ${tricksNeeded}, wantToWin: ${wantToWin}`);

  if (hand.length <= ENDGAME_THRESHOLD) {
    const card = solveEndgame(legalMoves, ledSuit, trumpSuit, playedCards, player);
    debugLog('PLAY', `${player.name} (endgame) plays ${cardToString(card)}`);
    return card;
  }

  if (isLeading) {
    const card = selectLeadCard(hand, trumpSuit, player, wantToWin);
    debugLog('PLAY', `${player.name} leads ${cardToString(card)}`);
    return card;
  }
// AVOIDANCE MODE: When bid is met, dump dangerous high cards safely
  if (!wantToWin && ledSuit) {
    const dumpCard = findSafeDumpCard(legalMoves, ledSuit, trumpSuit, playedCards, hand, player);
    if (dumpCard) {
      debugLog('PLAY', `${player.name} plays ${cardToString(dumpCard)} (avoidance dump)`);
      return dumpCard;
    }
  }
  const card = monteCarloSelect(legalMoves, ledSuit!, trumpSuit, playedCards, hand, player, allPlayers, wantToWin, strategy);
  debugLog('PLAY', `${player.name} plays ${cardToString(card)} (MC)`);
  return card;
};
/**
 * AVOIDANCE MODE: When a player has met their bid, dump dangerous high cards
 * whenever it's safe to do so. This prevents holding high cards (like Q♠)
 * that could accidentally win tricks later.
 */
function findSafeDumpCard(
  legalMoves: Card[],
  ledSuit: Suit,
  trumpSuit: Suit,
  playedCards: PlayedCard[],
  hand: Card[],
  player: Player
): Card | null {
  const followingSuit = legalMoves.every(c => c.suit === ledSuit);

  // CASE 1: Last to play (3 cards already played) — we know exactly who wins
  if (playedCards.length === 3) {
    const safeCards = legalMoves.filter(c => {
      const testTrick = [...playedCards, { playerId: player.id, card: c }];
      const winner = determineTrickWinner(testTrick, ledSuit, trumpSuit);
      return winner !== player.id;
    });
    if (safeCards.length > 0) {
      const pick = safeCards.sort((a, b) => b.rank - a.rank)[0];
      debugLog('DUMP', `${player.name} (last to play) dumps ${cardToString(pick)}`);
      return pick;
    }
    return null;
  }

  // CASE 2: Ace of led suit or high trump (K+) already played — safe to dump under
  const trickCards = playedCards.map(pc => pc.card);
  const aceOfLedPlayed = trickCards.some(c => c.suit === ledSuit && c.rank === 14);
  const highTrumpPlayed = trumpSuit !== Suit.NoTrump &&
    trickCards.some(c => (c.suit === trumpSuit || String(c.suit) === String(trumpSuit)) && c.rank >= 13);

  if (aceOfLedPlayed || highTrumpPlayed) {
    if (followingSuit) {
      const winnerRank = aceOfLedPlayed ? 14 : Math.max(
        ...trickCards.filter(c => c.suit === trumpSuit || String(c.suit) === String(trumpSuit)).map(c => c.rank)
      );
      const safeCards = legalMoves.filter(c => c.rank < winnerRank);
      if (safeCards.length > 0) {
        const pick = safeCards.sort((a, b) => b.rank - a.rank)[0];
        debugLog('DUMP', `${player.name} dumps ${cardToString(pick)} under high card`);
        return pick;
      }
    } else {
      const nonTrumps = legalMoves.filter(c => c.suit !== trumpSuit && String(c.suit) !== String(trumpSuit));
      if (nonTrumps.length > 0) {
        const pick = nonTrumps.sort((a, b) => b.rank - a.rank)[0];
        debugLog('DUMP', `${player.name} dumps off-suit ${cardToString(pick)} under high card`);
        return pick;
      }
    }
  }

  // CASE 3: Off-suit (not following) — free discard, dump highest non-trump
  if (!followingSuit) {
    const nonTrumps = legalMoves.filter(c => c.suit !== trumpSuit && String(c.suit) !== String(trumpSuit));
    if (nonTrumps.length > 0) {
      const pick = nonTrumps.sort((a, b) => b.rank - a.rank)[0];
      debugLog('DUMP', `${player.name} dumps off-suit ${cardToString(pick)} (free discard)`);
      return pick;
    }
    const pick = legalMoves.sort((a, b) => a.rank - b.rank)[0];
    debugLog('DUMP', `${player.name} dumps low trump ${cardToString(pick)} (only trumps left)`);
    return pick;
  }

  return null;
}
/**
 * FIXED: Added TRUMP PULLING strategy
 * When holding many trumps (5+), lead high trumps to exhaust opponents
 * This makes remaining low trumps winners
 */
function selectLeadCard(hand: Card[], trumpSuit: Suit, player: Player, wantToWin: boolean): Card {
  const bySuit = groupBySuit(hand);
  const myTrumps = hand.filter(c => c.suit === trumpSuit || String(c.suit) === String(trumpSuit));
  
  // === TRUMP PULLING STRATEGY ===
  if (wantToWin && myTrumps.length >= 5) {
    const { opponents: opponentTrumps } = tracker.countRemainingTrumps(trumpSuit, hand);
    
    debugLog('LEAD', `Trump pull check: I have ${myTrumps.length} trumps, opponents have ~${opponentTrumps}`);
    
    // If we have more trumps than opponents combined, pull trumps!
    if (myTrumps.length > opponentTrumps && opponentTrumps > 0) {
      const sortedTrumps = [...myTrumps].sort((a, b) => b.rank - a.rank);
      debugLog('LEAD', `Pulling trumps with ${cardToString(sortedTrumps[0])}`);
      return sortedTrumps[0];
    }
    
    // If we have 3+ high honors, pull to establish low trumps
    const highTrumps = myTrumps.filter(c => c.rank >= 11);
    if (highTrumps.length >= 3 && opponentTrumps > 0) {
      const sortedTrumps = [...myTrumps].sort((a, b) => b.rank - a.rank);
      debugLog('LEAD', `Pulling trumps (have ${highTrumps.length} honors) with ${cardToString(sortedTrumps[0])}`);
      return sortedTrumps[0];
    }
  }

  if (wantToWin) {
    // Lead aces from side suits
    for (const [suit, cards] of bySuit) {
      if (suit !== trumpSuit && String(suit) !== String(trumpSuit) && cards[0]?.rank === 14) {
        return cards[0];
      }
    }
    
    // Lead from strongest suit
    let bestLead: Card | null = null;
    let bestScore = -1;
    
    bySuit.forEach((cards, suit) => {
      if (cards.length === 0) return;
      const hasAce = cards[0].rank === 14;
      const hasKing = cards.some(c => c.rank === 13);
      const score = (hasAce ? 3 : 0) + (hasKing ? 2 : 0) + cards.length * 0.3;
      
      if (score > bestScore) {
        bestScore = score;
        bestLead = cards[0];
      }
    });
    
    if (bestLead) return bestLead;
  } else {
    // Lead low from non-trump
    let lowestCard: Card | null = null;
    let lowestRank = 15;
    
    bySuit.forEach((cards, suit) => {
      if (suit === trumpSuit || String(suit) === String(trumpSuit)) return;
      const lowest = cards[cards.length - 1];
      if (lowest && lowest.rank < lowestRank) {
        lowestRank = lowest.rank;
        lowestCard = lowest;
      }
    });
    
    if (lowestCard) return lowestCard;
  }

  return hand.sort((a, b) => a.rank - b.rank)[0];
}

function monteCarloSelect(
  legalMoves: Card[],
  ledSuit: Suit,
  trumpSuit: Suit,
  playedCards: PlayedCard[],
  fullHand: Card[],
  player: Player,
  allPlayers: Player[],
  wantToWin: boolean,
  strategy: AIStrategy
): Card {
  const scores = new Map<string, number>();
  legalMoves.forEach(m => scores.set(m.id, 0));

  const startTime = Date.now();

  const settings = DIFFICULTY_SETTINGS[strategy.difficulty || 'medium'];
  for (let i = 0; i < settings.mcIterations; i++) {
    if (Date.now() - startTime > SIM_TIME_CAP_MS) break;

    const simHands = generatePlausibleHands(fullHand, allPlayers, player.id);

    legalMoves.forEach(move => {
      const win = simulateTrickToEnd(move, player.id, ledSuit, trumpSuit, playedCards, simHands, allPlayers);
      const val = wantToWin ? (win === 1 ? 10 : -5) : (win === 1 ? -20 : 10);
      scores.set(move.id, (scores.get(move.id) || 0) + val);
    });
  }

  let bestMove = legalMoves[0];
  let bestScore = scores.get(bestMove.id) || 0;

  legalMoves.forEach(move => {
    const score = scores.get(move.id) || 0;
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  });

  return bestMove;
}

export { tracker as GameTracker };