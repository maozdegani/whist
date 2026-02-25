
import { Card, Suit, PlayedCard } from '../types';

export const createDeck = (): Card[] => {
  const suits = [Suit.Clubs, Suit.Diamonds, Suit.Hearts, Suit.Spades];
  const deck: Card[] = [];
  suits.forEach(suit => {
    for (let rank = 2; rank <= 14; rank++) {
      deck.push({ suit, rank, id: `${suit}-${rank}` });
    }
  });
  return deck;
};

export const shuffleDeck = (deck: Card[]): Card[] => {
  const newDeck = [...deck];
  for (let i = newDeck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newDeck[i], newDeck[j]] = [newDeck[j], newDeck[i]];
  }
  return newDeck;
};

export const determineTrickWinner = (playedCards: PlayedCard[], ledSuit: Suit, trumpSuit: Suit): number => {
  let winner = playedCards[0];
  
  for (let i = 1; i < playedCards.length; i++) {
    const current = playedCards[i];
    
    // If current is trump and winner is not
    if (current.card.suit === trumpSuit && winner.card.suit !== trumpSuit) {
      winner = current;
    }
    // If both are trump
    else if (current.card.suit === trumpSuit && winner.card.suit === trumpSuit) {
      if (current.card.rank > winner.card.rank) {
        winner = current;
      }
    }
    // If neither is trump, but current follows led suit and winner doesn't (though winner usually follows led suit initially)
    else if (current.card.suit === ledSuit && winner.card.suit !== ledSuit) {
        // This case shouldn't strictly happen if winner started the trick or followed led suit, 
        // but for robustness we check rank if both followed led suit
    }
    else if (current.card.suit === ledSuit && winner.card.suit === ledSuit) {
      if (current.card.rank > winner.card.rank) {
        winner = current;
      }
    }
  }
  
  return winner.playerId;
};

export const calculateRoundScore = (bid: number, tricksWon: number, isUnder: boolean): number => {
  if (bid === 0 && isUnder) {
    if (tricksWon === 0) return 30;
    if (tricksWon === 1) return -30;
    if (tricksWon === 2) return -20;
    if (tricksWon === 3) return -10;
    return 0;
  }

  if (bid === tricksWon) {
    return (bid * bid) + 10;
  } else {
    return -10 * Math.abs(bid - tricksWon);
  }
};
