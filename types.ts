
export enum Suit {
  Clubs = 'Clubs',
  Diamonds = 'Diamonds',
  Hearts = 'Hearts',
  Spades = 'Spades',
  NoTrump = 'NoTrump'
}

export const SuitOrder = [Suit.Clubs, Suit.Diamonds, Suit.Hearts, Suit.Spades, Suit.NoTrump];

export interface Card {
  suit: Suit;
  rank: number; // 2-14 (11=J, 12=Q, 13=K, 14=A)
  id: string;
}

export enum GamePhase {
  Welcome,
  Dealing,
  TrumpBidding,
  TrickBidding,
  Playing,
  RoundSummary,
  GameSummary
}

export interface PlayerStats {
  trumpBidsWon: number;
  contractSuccesses: number;
  totalTricksWon: number;
  highestRoundScore: number;
}

export interface Player {
  id: number;
  name: string;
  isHuman: boolean;
  hand: Card[];
  currentBid: number;
  trumpBid: { tricks: number; suit: Suit } | null;
  tricksWon: number;
  score: number;
  lastRoundScore: number;
  consecutiveSuccesses: number;
  hasPassedTrump: boolean;
  stats: PlayerStats;
}

export interface PlayedCard {
  playerId: number;
  card: Card;
}

export interface TrumpBid {
  tricks: number;
  suit: Suit;
  bidderId: number;
}

export interface PlayerRoundResult {
  bid: number;
  won: number;
  score: number;
  isSuccess: boolean;
  bonusAwarded: boolean;
}

export interface RoundRecord {
  roundNumber: number;
  results: Record<number, PlayerRoundResult>;
  initialHands?: Record<number, Card[]>;
}

export interface AIStrategy {
  aggressionFactor: number;
  roundsPlayed: number;
  successRate: number;
  difficulty: 'easy' | 'medium' | 'hard';
}

export interface RoundRecord {
  roundNumber: number;
  results: Record<number, PlayerRoundResult>;
  initialHands?: Record<number, Card[]>;
  trickHistory?: Array<{
    cards: PlayedCard[];
    winnerId: number;
    ledSuit: Suit;
  }>;
}

export type AIMemory = Record<string, AIStrategy>;
