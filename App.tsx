import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  GamePhase, Player, Card, Suit, PlayedCard, SuitOrder, TrumpBid, RoundRecord, PlayerRoundResult, AIMemory, AIStrategy 
} from './types';
import { 
  DEFAULT_AI_NAMES, DEFAULT_PLAYER_NAME, SUIT_ICONS, SUIT_ICONS_CARD, RANK_NAMES, INITIAL_ROUNDS 
} from './constants';
import { 
  createDeck, shuffleDeck, determineTrickWinner, calculateRoundScore 
} from './services/gameLogic';
import { 
  aiDecideTrumpBid, aiDecideTrickBid, aiPlayCard, gameLogger 
} from './services/aiLogic';

const MEMORY_KEY = 'israeli_whist_ai_memory_pro';

const App: React.FC = () => {
  const [phase, setPhase] = useState<GamePhase>(GamePhase.Welcome);
  const [playerName, setPlayerName] = useState(DEFAULT_PLAYER_NAME);
  const [players, setPlayers] = useState<Player[]>([]);
  const [initialHands, setInitialHands] = useState<Record<number, Card[]>>({});
  const [dealerIndex, setDealerIndex] = useState(0);
  const [currentTurn, setCurrentTurn] = useState(0);
  const [trumpSuit, setTrumpSuit] = useState<Suit>(Suit.Clubs);
  const [trumpBidder, setTrumpBidder] = useState<number>(-1);
  const [bestTrumpBid, setBestTrumpBid] = useState<TrumpBid | null>(null);
  const [consecutivePasses, setConsecutivePasses] = useState(0);
  const [currentTrick, setCurrentTrick] = useState<PlayedCard[]>([]);
  const [roundsToPlay, setRoundsToPlay] = useState(INITIAL_ROUNDS);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [currentRound, setCurrentRound] = useState(1);
  const [message, setMessage] = useState("Welcome to Israeli Whist!");
  const [ledSuit, setLedSuit] = useState<Suit | null>(null);
  const [trickBidsCount, setTrickBidsCount] = useState(0);
  const [history, setHistory] = useState<RoundRecord[]>([]);
  const [showScorecard, setShowScorecard] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [aiMemory, setAiMemory] = useState<AIMemory>({});
  const [trickWinnerId, setTrickWinnerId] = useState<number | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [trickHistory, setTrickHistory] = useState<Array<{ cards: PlayedCard[]; winnerId: number; ledSuit: Suit }>>([]);

  const [biddedInPhase2, setBiddedInPhase2] = useState<Set<number>>(new Set());
  const aiActionTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem(MEMORY_KEY);
    if (saved) {
      try { setAiMemory(JSON.parse(saved)); } catch (e) { console.error("Failed to parse AI memory", e); }
    }
  }, []);

  const saveAiMemory = (updatedMemory: AIMemory) => {
    setAiMemory(updatedMemory);
    localStorage.setItem(MEMORY_KEY, JSON.stringify(updatedMemory));
  };

  const getAiStrategy = (name: string): AIStrategy => {
    const base = aiMemory[name] || { aggressionFactor: 1.0, roundsPlayed: 0, successRate: 0, difficulty: 'medium' };
    return { ...base, difficulty };
  };

  // Format card for log
  const formatCardForLog = (card: Card): string => {
    const rankNames: Record<number, string> = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J' };
    const suitSymbols: Record<string, string> = { 'Clubs': '♣', 'Diamonds': '♦', 'Hearts': '♥', 'Spades': '♠' };
    const rank = rankNames[card.rank] || card.rank.toString();
    return `${rank}${suitSymbols[card.suit]}`;
  };

  // Generate round log text
  const generateRoundLog = (roundNumber: number): string => {
    const record = history.find(r => r.roundNumber === roundNumber);
    if (!record) return '';

    const lines: string[] = [];
    lines.push(`═══════════════════════════════════════════`);
    lines.push(`ROUND ${roundNumber} LOG`);
    lines.push(`═══════════════════════════════════════════`);
    
    // Get trump info from the round
    const totalBids: number = (Object.values(record.results) as any[]).reduce((acc: number, r: any) => acc + (r.bid || 0), 0);
    const isUnder = totalBids < 13;
    lines.push(`Mode: ${isUnder ? 'UNDER' : 'OVER'} (Total bids: ${totalBids})`);
    lines.push(``);
    
    // Initial hands
    lines.push(`── INITIAL HANDS ──`);
    players.forEach(p => {
      const hand = record.initialHands?.[p.id] || [];
      const sortedHand = [...hand].sort((a, b) => {
        if (a.suit !== b.suit) return SuitOrder.indexOf(a.suit) - SuitOrder.indexOf(b.suit);
        return b.rank - a.rank;
      });
      const handStr = sortedHand.map(c => formatCardForLog(c)).join(', ');
      lines.push(`${p.name}: ${handStr}`);
    });
    lines.push(``);
    
    // Bids
    lines.push(`── BIDS ──`);
    players.forEach(p => {
      const res = record.results[p.id];
      lines.push(`${p.name}: ${res.bid}`);
    });
    lines.push(``);
    
    // Trick-by-trick play
    if (record.trickHistory && record.trickHistory.length > 0) {
      lines.push(`── TRICKS ──`);
      record.trickHistory.forEach((trick, idx) => {
        const cardsPlayed = trick.cards.map(pc => {
          const playerName = players.find(p => p.id === pc.playerId)?.name || `P${pc.playerId}`;
          return `${playerName}:${formatCardForLog(pc.card)}`;
        }).join(' → ');
        const winnerName = players.find(p => p.id === trick.winnerId)?.name || `P${trick.winnerId}`;
        lines.push(`Trick ${idx + 1}: ${cardsPlayed} | Winner: ${winnerName}`);
      });
      lines.push(``);
    }
    
    // Results
    lines.push(`── RESULTS ──`);
    players.forEach(p => {
      const res = record.results[p.id];
      const status = res.isSuccess ? '✓' : '✗';
      const diff = res.won - res.bid;
      const prevScore = res.score - (res.isSuccess ? (res.bid * res.bid + 10) : (-10 * Math.abs(diff)));
      const roundScore = res.score - prevScore;
      lines.push(`${p.name}: Bid ${res.bid}, Won ${res.won} (${diff >= 0 ? '+' : ''}${diff}) → ${roundScore >= 0 ? '+' : ''}${roundScore} pts ${status}`);
    });
    lines.push(`═══════════════════════════════════════════`);
    
    return lines.join('\n');
  };

  // Copy round log to clipboard
  const handleCopyRoundLog = async (roundNumber: number) => {
    const log = generateRoundLog(roundNumber);
    if (!log) {
      setCopyFeedback('No log available');
      setTimeout(() => setCopyFeedback(null), 2000);
      return;
    }
    
    try {
      await navigator.clipboard.writeText(log);
      setCopyFeedback(`Round ${roundNumber} log copied!`);
      setTimeout(() => setCopyFeedback(null), 2000);
    } catch (err) {
      console.error('Failed to copy log:', err);
      setCopyFeedback('Failed to copy');
      setTimeout(() => setCopyFeedback(null), 2000);
    }
  };

  const initGame = () => {
    const names = [playerName || DEFAULT_PLAYER_NAME, ...DEFAULT_AI_NAMES];
    const initialPlayers: Player[] = names.map((name, i) => ({
      id: i, name, isHuman: i === 0, hand: [], currentBid: 0, trumpBid: null, tricksWon: 0, score: 0, lastRoundScore: 0, consecutiveSuccesses: 0, hasPassedTrump: false,
      stats: { trumpBidsWon: 0, contractSuccesses: 0, totalTricksWon: 0, highestRoundScore: -1000 }
    }));
    setPlayers(initialPlayers);
    setDealerIndex(Math.floor(Math.random() * 4));
    setPhase(GamePhase.Dealing);
    setHistory([]);
    setBiddedInPhase2(new Set());
    setCurrentRound(1);
    setInitialHands({});
    gameLogger.startGame(names);
  };

  const startNewRound = useCallback(() => {
    const deck = shuffleDeck(createDeck());
    const hands: Record<number, Card[]> = {};
    const updatedPlayers = players.map((p, i) => {
      const hand = deck.slice(i * 13, (i + 1) * 13).sort((a, b) => {
        if (a.suit !== b.suit) return SuitOrder.indexOf(a.suit) - SuitOrder.indexOf(b.suit);
        return a.rank - b.rank;
      });
      hands[i] = [...hand];
      return { ...p, hand, tricksWon: 0, currentBid: 0, trumpBid: null, lastRoundScore: 0, hasPassedTrump: false };
    });
    setPlayers(updatedPlayers);
    setInitialHands(hands);
    setPhase(GamePhase.TrumpBidding);
    const startTurn = (dealerIndex + 1) % 4;
    setCurrentTurn(startTurn);
    setBestTrumpBid(null);
    setConsecutivePasses(0);
    setTrickBidsCount(0);
    setCurrentTrick([]);
    setLedSuit(null);
    setTrumpBidder(-1);
    setBiddedInPhase2(new Set());
    setTrickHistory([]);
    setMessage(`Round ${currentRound}: Trump Bidding`);
  }, [dealerIndex, players, currentRound]);

  useEffect(() => {
    if (phase === GamePhase.Dealing) {
      const timer = setTimeout(() => { startNewRound(); }, 1000);
      return () => clearTimeout(timer);
    }
  }, [phase, startNewRound]);

  const handleTrumpBid = (tricks: number, suit: Suit, bidderId: number) => {
    const bid = { tricks, suit, bidderId };
    setBestTrumpBid(bid);
    setConsecutivePasses(0);
    setMessage(`${players[bidderId].name} bids ${tricks} ${suit}`);
    setPlayers(prev => prev.map(p => p.id === bidderId ? { ...p, trumpBid: { tricks, suit }, hasPassedTrump: false } : p));
    setCurrentTurn((bidderId + 1) % 4);
  };

  const handleTrumpPass = (passerId: number) => {
    const newPasses = consecutivePasses + 1;
    setConsecutivePasses(newPasses);
    setMessage(`${players[passerId].name} passes`);
    setPlayers(prev => prev.map(p => p.id === passerId ? { ...p, hasPassedTrump: true } : p));

    if (bestTrumpBid && newPasses >= 3) {
      finalizeTrumpBidding(bestTrumpBid);
    } else if (!bestTrumpBid && newPasses >= 4) {
      setMessage("Everyone passed. Re-shuffling...");
      setTimeout(() => { setDealerIndex((prev) => (prev + 1) % 4); setPhase(GamePhase.Dealing); }, 1500);
    } else {
      setCurrentTurn((passerId + 1) % 4);
    }
  };

  const finalizeTrumpBidding = (bid: TrumpBid) => {
    setTrumpSuit(bid.suit);
    setTrumpBidder(bid.bidderId);
    setPhase(GamePhase.TrickBidding);
    setPlayers(prev => prev.map(p => p.id === bid.bidderId ? { 
      ...p, 
      currentBid: bid.tricks,
      stats: { ...p.stats, trumpBidsWon: p.stats.trumpBidsWon + 1 }
    } : p));
    
    const firstTrickBidder = (bid.bidderId + 1) % 4;
    setCurrentTurn(firstTrickBidder);
    setTrickBidsCount(0); 
    setBiddedInPhase2(new Set());
    setMessage(`Trump: ${bid.suit}. Bidding contracts.`);
  };

  const handleTrickBid = (bid: number, playerId: number) => {
    setPlayers(prev => {
        const updated = prev.map(p => p.id === playerId ? { ...p, currentBid: bid } : p);
        const newBidsCount = trickBidsCount + 1;
        setTrickBidsCount(newBidsCount);
        setBiddedInPhase2(current => new Set(current).add(playerId));

        if (newBidsCount === 3) {
            setMessage(`Bidding done. ${players[trumpBidder].name} leads.`);
            setCurrentTurn(trumpBidder);
            setTimeout(() => { 
                setPhase(GamePhase.Playing); 
            }, 1000);
        } else {
            let nextTurn = (playerId + 1) % 4;
            if (nextTurn === trumpBidder) nextTurn = (nextTurn + 1) % 4;
            setCurrentTurn(nextTurn);
        }
        return updated;
    });
  };

  const handleCardPlay = (card: Card, playerId: number) => {
    if (currentTurn !== playerId || currentTrick.length >= 4) return;
    const newTrick = [...currentTrick, { playerId, card }];
    setCurrentTrick(newTrick);
    setPlayers(prev => prev.map(p => p.id === playerId ? { ...p, hand: p.hand.filter(c => c.id !== card.id) } : p));

    if (newTrick.length === 1) setLedSuit(card.suit);

    if (newTrick.length === 4) {
      const winnerId = determineTrickWinner(newTrick, newTrick[0].card.suit, trumpSuit);
      const trickLedSuit = newTrick[0].card.suit;
      
      // Log the completed trick
      setTrickHistory(prev => [...prev, { 
        cards: [...newTrick], 
        winnerId, 
        ledSuit: trickLedSuit 
      }]);
      
      setTimeout(() => {
        setTrickWinnerId(winnerId);
        setTimeout(() => {
          setPlayers(prev => prev.map(p => p.id === winnerId ? { ...p, tricksWon: p.tricksWon + 1 } : p));
          setCurrentTrick([]);
          setLedSuit(null);
          setCurrentTurn(winnerId);
          setTrickWinnerId(null);
          setMessage(`${players[winnerId].name} won the trick.`);
        }, 650);
      }, 600);
    } else {
      setCurrentTurn((playerId + 1) % 4);
    }
  };

  useEffect(() => {
    if (phase === GamePhase.Playing && players.length > 0) {
      const cardsInHands = players.reduce((acc, p) => acc + p.hand.length, 0);
      if (cardsInHands === 0 && currentTrick.length === 0 && trickWinnerId === null) {
        const totalBids = players.reduce((acc, p) => acc + p.currentBid, 0);
        const isUnder = totalBids < 13;
        const roundResults: Record<number, PlayerRoundResult> = {};
        const updatedMemory = { ...aiMemory };

        const updatedPlayers = players.map(p => {
          let roundScore = calculateRoundScore(p.currentBid, p.tricksWon, isUnder);
          let isSuccess = p.currentBid === p.tricksWon;
          let consecutive = isSuccess ? p.consecutiveSuccesses + 1 : 0;
          let bonusAwarded = false;
          
          if (consecutive >= 5) { 
            roundScore += 25; 
            consecutive = 0; 
            bonusAwarded = true; 
          }
          
          roundResults[p.id] = { bid: p.currentBid, won: p.tricksWon, score: p.score + roundScore, isSuccess, bonusAwarded };

          if (!p.isHuman) {
            const strategy = getAiStrategy(p.name);
            const newRounds = strategy.roundsPlayed + 1;
            const newSuccessRate = ((strategy.successRate * strategy.roundsPlayed) + (isSuccess ? 1 : 0)) / newRounds;
            let newAggression = strategy.aggressionFactor;
            if (p.currentBid > p.tricksWon) newAggression = Math.max(0.65, newAggression - 0.05);
            else if (p.currentBid < p.tricksWon) newAggression = Math.min(1.35, newAggression + 0.03);
            updatedMemory[p.name] = { aggressionFactor: newAggression, roundsPlayed: newRounds, successRate: newSuccessRate };
          }
          
          return { 
            ...p, 
            score: p.score + roundScore, 
            lastRoundScore: roundScore, 
            consecutiveSuccesses: consecutive,
            stats: {
              ...p.stats,
              contractSuccesses: p.stats.contractSuccesses + (isSuccess ? 1 : 0),
              totalTricksWon: p.stats.totalTricksWon + p.tricksWon,
              highestRoundScore: Math.max(p.stats.highestRoundScore, roundScore)
            }
          };
        });

        saveAiMemory(updatedMemory);
        setHistory(prev => [...prev, { 
          roundNumber: currentRound, 
          results: roundResults, 
          initialHands: { ...initialHands },
          trickHistory: [...trickHistory]
        }]);
        setPlayers(updatedPlayers);
        setPhase(GamePhase.RoundSummary);
      }
    }
  }, [players, phase, currentTrick.length, trickWinnerId, currentRound, aiMemory, initialHands, trickHistory]);

  const nextRound = () => {
    if (currentRound >= roundsToPlay) setPhase(GamePhase.GameSummary);
    else { setCurrentRound(prev => prev + 1); setDealerIndex(prev => (prev + 1) % 4); setPhase(GamePhase.Dealing); }
  };

  useEffect(() => {
    if (phase === GamePhase.TrumpBidding && !players[currentTurn]?.isHuman) {
      aiActionTimeout.current = setTimeout(() => {
        const strat = getAiStrategy(players[currentTurn].name);
        const bid = aiDecideTrumpBid(players[currentTurn].hand, bestTrumpBid, strat);
        if (bid) handleTrumpBid(bid.tricks, bid.suit, currentTurn);
        else handleTrumpPass(currentTurn);
      }, 800);
    } else if (phase === GamePhase.TrickBidding && !players[currentTurn]?.isHuman && currentTurn !== trumpBidder && !biddedInPhase2.has(currentTurn)) {
      aiActionTimeout.current = setTimeout(() => {
        const otherBidsSum = players.reduce((acc, p) => p.id !== currentTurn ? acc + p.currentBid : acc, 0);
        const isLast = (trickBidsCount === 2); 
        const totalBidsSoFar = players.reduce((acc, p) => (biddedInPhase2.has(p.id) || p.id === trumpBidder) ? acc + p.currentBid : acc, 0);
        const isUnderPotential = totalBidsSoFar < 13;
        const strat = getAiStrategy(players[currentTurn].name);
        const bid = aiDecideTrickBid(players[currentTurn], trumpSuit, otherBidsSum, isLast, isUnderPotential, strat);
        handleTrickBid(bid, currentTurn);
      }, 800);
    } else if (phase === GamePhase.Playing && !players[currentTurn]?.isHuman && currentTrick.length < 4 && trickWinnerId === null) {
      aiActionTimeout.current = setTimeout(() => {
        const aiPlayer = players[currentTurn];
        if (!aiPlayer) return;
        const totalBids = players.reduce((acc, p) => acc + p.currentBid, 0);
        const isUnder = totalBids < 13;
        const strat = getAiStrategy(aiPlayer.name);
        const cardToPlay = aiPlayCard(aiPlayer.hand, ledSuit, trumpSuit, currentTrick, aiPlayer, isUnder, players, strat);
        handleCardPlay(cardToPlay, currentTurn);
      }, 800);
    }
    return () => { if (aiActionTimeout.current) clearTimeout(aiActionTimeout.current); };
  }, [phase, currentTurn, bestTrumpBid, players, trumpSuit, trumpBidder, ledSuit, currentTrick, trickBidsCount, trickWinnerId, biddedInPhase2]);

  const getForbiddenBid = () => {
    if (trickBidsCount === 2) {
      const sumOthers = players.reduce((acc, p) => p.id !== currentTurn ? acc + p.currentBid : acc, 0);
      const forbidden = 13 - sumOthers;
      return (forbidden >= 0 && forbidden <= 13) ? forbidden : -1;
    }
    return -1;
  };

  const totalBidsVal = players.reduce((acc, p) => (biddedInPhase2.has(p.id) || p.id === trumpBidder) ? acc + p.currentBid : acc, 0);
  const overUnderStatus = (13 - totalBidsVal) > 0 ? `Under ${13 - totalBidsVal}` : (13 - totalBidsVal) < 0 ? `Over ${Math.abs(13 - totalBidsVal)}` : `Balanced`;

  // Welcome Screen
  if (phase === GamePhase.Welcome) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen text-white space-y-6 sm:space-y-12 p-4">
        <div className="text-center space-y-2">
            <h1 className="text-4xl sm:text-7xl font-black tracking-tighter text-amber-500 drop-shadow-2xl font-[Cinzel]">ISRAELI WHIST</h1>
            <p className="text-emerald-400 font-bold uppercase tracking-[0.2em] sm:tracking-[0.3em] text-xs sm:text-sm">Professional Strategy Edition</p>
        </div>
        
        <div className="bg-[#0f172a]/80 backdrop-blur-xl p-6 sm:p-10 rounded-2xl sm:rounded-[3rem] shadow-2xl border border-white/10 max-w-md w-full text-center">
          <div className="flex flex-col space-y-4 sm:space-y-6">
            <div className="space-y-1">
                <label className="text-[10px] uppercase font-black text-amber-500 text-left block ml-4">Player Handle</label>
                <input type="text" value={playerName} onChange={(e) => setPlayerName(e.target.value)} placeholder="Player Name" className="w-full bg-black/40 border border-white/10 rounded-xl sm:rounded-2xl px-4 sm:px-6 py-3 sm:py-4 text-emerald-50 text-center font-bold outline-none focus:border-amber-500/50 transition-all"/>
            </div>

            <div className="flex items-center justify-between text-emerald-300 px-4 sm:px-6 bg-black/40 py-3 sm:py-4 rounded-xl sm:rounded-2xl border border-white/5">
              <span className="font-bold text-xs uppercase tracking-widest">Rounds</span>
              <div className="flex items-center space-x-3 sm:space-x-4">
                <button onClick={() => setRoundsToPlay(Math.max(1, roundsToPlay - 1))} className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center hover:bg-amber-500 transition-colors">-</button>
                <span className="font-black text-amber-400 text-xl w-8 text-center">{roundsToPlay}</span>
                <button onClick={() => setRoundsToPlay(Math.min(52, roundsToPlay + 1))} className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center hover:bg-amber-500 transition-colors">+</button>
              </div>
            </div>
            
            <div className="flex items-center justify-between text-emerald-300 px-4 sm:px-6 bg-black/40 py-3 sm:py-4 rounded-xl sm:rounded-2xl border border-white/5">
              <span className="font-bold text-xs uppercase tracking-widest">Difficulty</span>
              <div className="flex items-center space-x-1 sm:space-x-2">
                {(['easy', 'medium', 'hard'] as const).map(level => (
                  <button 
                    key={level}
                    onClick={() => setDifficulty(level)} 
                    className={`px-2 sm:px-3 py-1.5 rounded-lg font-black text-[10px] sm:text-xs uppercase transition-all ${
                      difficulty === level 
                        ? 'bg-amber-500 text-emerald-950' 
                        : 'bg-white/5 text-white/50 hover:bg-white/10'
                    }`}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>

            <button onClick={initGame} className="bg-amber-500 hover:bg-amber-400 text-emerald-950 font-black py-4 sm:py-5 rounded-xl sm:rounded-2xl transition-all shadow-xl text-lg sm:text-xl uppercase tracking-tighter transform active:scale-95">Take Your Seat</button>
            <button onClick={() => setShowInstructions(true)} className="text-amber-500/60 font-black hover:text-amber-400 transition-colors uppercase tracking-widest text-[10px] pt-2">Bidding & Rules Guide</button>
          </div>
        </div>
        {showInstructions && <InstructionsModal onClose={() => setShowInstructions(false)} />}
      </div>
    );
  }

  if (phase === GamePhase.GameSummary) {
    return <GameSummaryView players={players} onRestart={initGame} />;
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden perspective-1000">
      {/* Top Navigation Bar - Mobile Responsive */}
      <div className="bg-[#0f172a]/90 backdrop-blur-md p-2 sm:p-4 flex justify-between items-center text-white border-b border-white/5 shadow-2xl z-50">
        {/* Left side - condensed on mobile */}
        <div className="flex items-center space-x-2 sm:space-x-6">
          <div className="flex flex-col">
            <span className="text-[8px] sm:text-[10px] uppercase text-amber-500 font-black tracking-widest">Round</span>
            <span className="text-xs sm:text-sm font-bold">{currentRound}/{roundsToPlay}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-[8px] sm:text-[10px] uppercase text-emerald-400 font-black tracking-widest">Market</span>
            <span className="text-[10px] sm:text-sm font-black text-amber-400">{overUnderStatus}</span>
          </div>
        </div>
        
        {/* Center message - hidden on small mobile */}
        <div className="hidden md:block absolute left-1/2 -translate-x-1/2">
          <div className="bg-black/40 px-4 sm:px-8 py-1 sm:py-2 rounded-full text-emerald-50 font-medium border border-white/10 shadow-inner text-xs sm:text-sm backdrop-blur-sm max-w-[300px] truncate">{message}</div>
        </div>

        {/* Right side */}
        <div className="flex items-center space-x-2 sm:space-x-4">
          {/* Trump display - using SUIT_ICONS (light) for dark UI background */}
          <div className="flex items-center space-x-1 bg-amber-500/20 px-2 py-1 rounded-lg border border-amber-500/40">
            <span className="text-xs sm:text-lg font-black text-amber-400 hidden sm:inline">{trumpSuit}</span>
            <div className="text-xl sm:text-3xl">{SUIT_ICONS[trumpSuit]}</div>
          </div>
          
          <button onClick={() => setShowScorecard(true)} className="bg-white/5 hover:bg-white/10 px-2 sm:px-4 py-1 sm:py-2 rounded-lg sm:rounded-xl text-[8px] sm:text-[10px] font-black uppercase tracking-widest border border-white/10 transition-all">
            <span className="hidden sm:inline">Scores</span>
            <span className="sm:hidden">📊</span>
          </button>
          
          <button onClick={() => setPhase(GamePhase.Welcome)} className="bg-red-500/10 hover:bg-red-500/20 px-2 sm:px-4 py-1 sm:py-2 rounded-lg sm:rounded-xl text-[8px] sm:text-[10px] font-black uppercase tracking-widest text-red-500 border border-red-500/20 transition-all">
            <span className="hidden sm:inline">Resign</span>
            <span className="sm:hidden">✕</span>
          </button>
        </div>
      </div>

      {/* Mobile message bar */}
      <div className="md:hidden bg-black/60 px-3 py-1 text-center">
        <span className="text-emerald-50 text-[10px] sm:text-xs font-medium truncate block">{message}</span>
      </div>

      {/* Mobile: AI players summary bar - using SUIT_ICONS (light) for dark background */}
      <div className="sm:hidden bg-black/40 py-2 px-1 border-b border-white/10 flex justify-around">
        {players.filter(p => p.id !== 0).map(p => {
          const isActive = currentTurn === p.id;
          const hasBid = (phase === GamePhase.TrickBidding && (biddedInPhase2.has(p.id) || p.id === trumpBidder)) || phase === GamePhase.Playing || phase === GamePhase.RoundSummary;
          return (
            <div key={p.id} className={`flex flex-col items-center px-2 py-1 rounded-lg ${isActive ? 'bg-amber-500/20 ring-1 ring-amber-500' : ''}`}>
              <div className="flex items-center space-x-1">
                <span className={`text-[10px] font-black ${isActive ? 'text-amber-400' : 'text-white/80'}`}>{p.name}</span>
                {trumpBidder === p.id && <span className="text-xs">{SUIT_ICONS[trumpSuit]}</span>}
              </div>
              <div className="flex items-center space-x-1 text-[8px] text-white/60">
                <span>{hasBid ? p.currentBid : '-'}</span>
                <span>/</span>
                <span className={p.tricksWon === p.currentBid && hasBid ? 'text-emerald-400' : ''}>{p.tricksWon}</span>
                <span className="text-amber-400 font-bold">({p.score})</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex-1 relative flex flex-col items-center justify-between sm:justify-center p-2 sm:p-6 lg:p-12 select-none overflow-hidden">
        {/* Table Aesthetics - Hidden on mobile */}
        <div className="hidden sm:block absolute inset-0 m-4 rounded-[120px] border-[2px] border-white/5 shadow-[inset_0_0_100px_rgba(0,0,0,0.5)] overflow-hidden pointer-events-none">
           <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.03] scale-150 transform -rotate-12 select-none">
             <div className="font-black text-[20rem] uppercase tracking-tighter">WHIST PRO</div>
           </div>
        </div>

        {/* Phase Overlays - Mobile Responsive */}
        {(phase === GamePhase.TrumpBidding || phase === GamePhase.TrickBidding) && currentTurn === 0 && (
          <div className="absolute inset-x-2 sm:inset-x-auto top-2 sm:top-[12%] sm:left-1/2 sm:-translate-x-1/2 bg-[#0f172a]/95 backdrop-blur-2xl p-3 sm:p-6 rounded-xl sm:rounded-[2.5rem] border-2 border-amber-500 shadow-[0_20px_50px_rgba(0,0,0,0.8)] flex flex-col items-center space-y-2 sm:space-y-4 animate-in fade-in zoom-in duration-300 z-[110] sm:min-w-[340px] max-w-[95vw] sm:max-w-[90vw]">
             {phase === GamePhase.TrumpBidding ? (
               <>
                 <h3 className="text-amber-500 font-black uppercase tracking-[0.15em] sm:tracking-[0.2em] text-[9px] sm:text-[10px]">Declare Trump</h3>
                 <TrumpBidControls players={players} bestBid={bestTrumpBid} onBid={(t, s) => handleTrumpBid(t, s, 0)} onPass={() => handleTrumpPass(0)} />
               </>
             ) : (
               <>
                 <h3 className="text-amber-500 font-black uppercase tracking-[0.15em] sm:tracking-[0.2em] text-[9px] sm:text-[10px]">Contract Declaration</h3>
                  <div className="text-[10px] font-black text-emerald-400 uppercase tracking-widest mt-0.5 text-center">{overUnderStatus}</div>
                 <div className="grid grid-cols-7 gap-1 sm:gap-2">
                    {Array.from({ length: 14 }).map((_, i) => {
                      const forbidden = getForbiddenBid();
                      const isDisabled = (i === forbidden);
                      return (
                        <button key={i} disabled={isDisabled} onClick={() => handleTrickBid(i, 0)} className={`relative w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl font-black text-xs transition-all ${isDisabled ? 'bg-white/5 text-white/10 cursor-not-allowed' : 'bg-amber-500 hover:bg-amber-400 text-emerald-950 shadow-lg active:scale-90'}`}>
                          {i}
                          {i === forbidden && <span className="absolute -top-1 -right-1 bg-red-600 text-[5px] sm:text-[6px] text-white px-1 py-0.5 rounded-full uppercase font-black">X</span>}
                        </button>
                      );
                    })}
                  </div>
               </>
             )}
          </div>
        )}

        {/* Desktop: Players around table - using SUIT_ICONS (light) for dark background */}
        {players.map((p, i) => {
          const positions = [
            "bottom-2 left-1/2 -translate-x-1/2", 
            "left-4 top-1/2 -translate-y-1/2", 
            "top-2 left-1/2 -translate-x-1/2", 
            "right-4 top-1/2 -translate-y-1/2"
          ];
          const isActive = currentTurn === p.id && (phase !== GamePhase.RoundSummary);
          const hasBid = (phase === GamePhase.TrickBidding && (biddedInPhase2.has(p.id) || p.id === trumpBidder)) || phase === GamePhase.Playing || phase === GamePhase.RoundSummary;
          
          // On mobile, only show human player (at bottom)
          if (!p.isHuman) {
            return (
              <div key={p.id} className={`hidden sm:flex absolute ${positions[i]} flex-col items-center z-10 transition-all duration-500`}>
                {/* Player Tag */}
                <div className={`mb-4 px-6 py-2 rounded-2xl shadow-2xl border transition-all duration-300 player-glass ${isActive ? 'active-glow scale-105' : 'opacity-85 scale-95'}`}>
                  <div className="flex items-center space-x-2">
                    <span className={`font-black text-[14px] tracking-tight ${isActive ? 'text-amber-400' : 'text-white'}`}>{p.name}</span>
                    {trumpBidder === p.id && (
                      <div className="flex items-center space-x-1 bg-amber-500 text-emerald-950 text-[8px] px-2 py-0.5 rounded-full font-black uppercase">
                        <span>Trump</span>
                        <span className="text-base">{SUIT_ICONS[trumpSuit]}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center space-x-3 text-[10px] font-bold mt-2 border-t border-white/10 pt-2">
                    <div className="flex flex-col"><span className="text-white/70 uppercase text-[8px] font-black tracking-widest">Bid</span><span className="text-white text-base leading-tight">{hasBid ? p.currentBid : '—'}</span></div>
                    <div className="flex flex-col"><span className="text-white/70 uppercase text-[8px] font-black tracking-widest">Won</span><span className={`text-base leading-tight ${p.tricksWon === p.currentBid && hasBid ? 'text-emerald-400 font-black' : 'text-white'}`}>{p.tricksWon}</span></div>
                    <div className="flex flex-col border-l border-white/10 pl-3"><span className="text-white/70 uppercase text-[8px] font-black tracking-widest">Score</span><span className="text-white text-base leading-tight font-black">{p.score}</span></div>
                  </div>
                </div>

                {/* AI Hand */}
                <div className="-space-x-10 sm:-space-x-12 h-20 sm:h-24 flex items-end">
                  {Array.from({ length: p.hand.length }).map((_, idx) => (
                    <div key={idx} className="w-10 h-14 sm:w-16 sm:h-24 rounded-lg sm:rounded-xl card-back shadow-2xl transition-all" style={{ transform: `rotate(${(idx - (p.hand.length/2)) * 1.5}deg)` }} />
                  ))}
                </div>
              </div>
            );
          }

          // Human player - using SUIT_ICONS (light) for dark background on trump badge
          return (
            <div key={p.id} className={`absolute bottom-0 sm:bottom-2 left-1/2 -translate-x-1/2 flex flex-col items-center z-10 transition-all duration-500`}>
              {/* Player Tag */}
              <div className={`mb-2 sm:mb-4 px-3 sm:px-6 py-1 sm:py-2 rounded-xl sm:rounded-2xl shadow-2xl border transition-all duration-300 player-glass ${isActive ? 'active-glow scale-105' : 'opacity-85 scale-95'}`}>
                <div className="flex items-center space-x-1 sm:space-x-2">
                  <span className={`font-black text-[11px] sm:text-[14px] tracking-tight ${isActive ? 'text-amber-400' : 'text-white'}`}>{p.name}</span>
                  {trumpBidder === p.id && (
                    <div className="flex items-center space-x-0.5 sm:space-x-1 bg-amber-500 text-emerald-950 text-[6px] sm:text-[8px] px-1.5 sm:px-2 py-0.5 rounded-full font-black uppercase">
                      <span className="hidden sm:inline">Trump</span>
                      <span className="text-sm sm:text-base">{SUIT_ICONS[trumpSuit]}</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center space-x-2 sm:space-x-3 text-[8px] sm:text-[10px] font-bold mt-1 sm:mt-2 border-t border-white/10 pt-1 sm:pt-2">
                  <div className="flex flex-col"><span className="text-white/70 uppercase text-[6px] sm:text-[8px] font-black tracking-widest">Bid</span><span className="text-white text-sm sm:text-base leading-tight">{hasBid ? p.currentBid : '—'}</span></div>
                  <div className="flex flex-col"><span className="text-white/70 uppercase text-[6px] sm:text-[8px] font-black tracking-widest">Won</span><span className={`text-sm sm:text-base leading-tight ${p.tricksWon === p.currentBid && hasBid ? 'text-emerald-400 font-black' : 'text-white'}`}>{p.tricksWon}</span></div>
                  <div className="flex flex-col border-l border-white/10 pl-2 sm:pl-3"><span className="text-white/70 uppercase text-[6px] sm:text-[8px] font-black tracking-widest">Score</span><span className="text-white text-sm sm:text-base leading-tight font-black">{p.score}</span></div>
                </div>
              </div>

              {/* Human Hand */}
              <div className="flex items-end justify-center -space-x-6 sm:-space-x-12 lg:-space-x-16 h-20 sm:h-36 lg:h-48 mb-1 sm:mb-8 px-2">
                {p.hand.map((card, idx) => (
                  <div key={card.id} className="card-stack-item origin-bottom" style={{ transform: `rotate(${(idx - (p.hand.length/2)) * 2}deg)` }}>
                    <CardComponent 
                        card={card} 
                        large
                        interactive={phase === GamePhase.Playing && currentTurn === 0} 
                        onClick={() => { if (phase === GamePhase.Playing && currentTurn === 0) { const mustFollow = p.hand.some(c => c.suit === ledSuit); if (mustFollow && card.suit !== ledSuit) setMessage(`Follow suit: ${ledSuit}`); else handleCardPlay(card, 0); } }} 
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {/* Center Trick Area - Responsive */}
        <div className="relative w-[140px] h-[140px] sm:w-[240px] sm:h-[240px] lg:w-[300px] lg:h-[300px] flex items-center justify-center z-20 mt-4 sm:mt-0">
          <div className="absolute inset-0 rounded-full border border-white/5 bg-black/5 scale-90"></div>
          {currentTrick.map((played) => {
            const pos = [
              "translate-y-8 sm:translate-y-20 z-40 rotate-0", 
              "-translate-x-8 sm:-translate-x-20 z-30 -rotate-12", 
              "-translate-y-8 sm:-translate-y-20 z-20 rotate-180", 
              "translate-x-8 sm:translate-x-20 z-30 rotate-12"
            ];
            return (
              <div key={played.playerId} className={`absolute transition-all duration-700 transform ${pos[played.playerId]} ${trickWinnerId !== null ? `fly-to-${trickWinnerId}` : ""} animate-in fade-in slide-in-from-bottom-10`}>
                <CardComponent card={played.card} />
              </div>
            );
          })}
        </div>
      </div>

      {showScorecard && <ScorecardModal history={history} players={players} onClose={() => setShowScorecard(false)} onCopyLog={handleCopyRoundLog} copyFeedback={copyFeedback} />}
      
      {/* End Round Summary */}
      {phase === GamePhase.RoundSummary && (
        <div className="absolute inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-xl overflow-auto p-2 sm:py-8 sm:px-4">
          <div className="bg-[#0f172a] p-3 sm:p-8 rounded-xl sm:rounded-[4rem] border-2 border-white/10 shadow-2xl max-w-2xl w-full max-h-[95vh] overflow-y-auto text-white">
            <div className="text-center mb-3 sm:mb-8">
              <h2 className="text-xl sm:text-3xl font-black uppercase tracking-tighter">Round {currentRound} Finish</h2>
              <div className="text-[10px] sm:text-xs font-black text-emerald-400 uppercase tracking-widest mt-1">{overUnderStatus} Market</div>
            </div>
            
            {/* Copy feedback toast */}
            {copyFeedback && (
              <div className="text-center text-green-400 text-sm mb-2 animate-pulse">
                {copyFeedback}
              </div>
            )}
            
            <div className="space-y-2 sm:space-y-3 mb-3 sm:mb-6">
              {players.map(p => {
                const hand = initialHands[p.id] || [];
                const groupedHand = [Suit.Spades, Suit.Hearts, Suit.Diamonds, Suit.Clubs].map(suit => ({
                  suit,
                  cards: hand.filter(c => c.suit === suit).sort((a, b) => b.rank - a.rank)
                })).filter(g => g.cards.length > 0);
                
                const formatCard = (card: Card) => {
                  const rankNames: Record<number, string> = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J' };
                  const suitSymbols: Record<string, string> = { 'Clubs': '♣', 'Diamonds': '♦', 'Hearts': '♥', 'Spades': '♠' };
                  const isRed = card.suit === Suit.Hearts || card.suit === Suit.Diamonds;
                  const rank = rankNames[card.rank] || card.rank.toString();
                  return (
                    <span key={card.id} className={`${isRed ? 'text-red-500' : 'text-gray-800'} bg-white px-0.5 sm:px-1 py-0.5 rounded text-[7px] sm:text-[10px] font-bold mx-0.5`}>
                      {rank}{suitSymbols[card.suit]}
                    </span>
                  );
                };

                return (
                  <div key={p.id} className={`relative p-2 sm:p-4 rounded-xl sm:rounded-3xl border transition-all ${p.lastRoundScore >= 0 ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-red-500/5 border-red-500/20'}`}>
                    {p.consecutiveSuccesses === 0 && p.lastRoundScore >= 25 && history[history.length-1]?.results[p.id]?.bonusAwarded && (
                       <div className="absolute -top-2 -right-2 sm:-top-3 sm:-right-3 bg-amber-500 text-emerald-950 font-black px-2 sm:px-4 py-1 sm:py-1.5 rounded-full text-[7px] sm:text-[10px] uppercase tracking-widest shadow-xl animate-bounce">
                          +25 Bonus!
                       </div>
                    )}
                    <div className="flex items-center justify-between mb-1 sm:mb-2">
                      <div className="flex flex-col">
                        <span className="font-black text-sm sm:text-xl tracking-tight">{p.name}</span>
                        <span className="text-[7px] sm:text-[9px] font-black text-white/40 uppercase tracking-widest">Bid: {p.currentBid} | Won: {p.tricksWon}</span>
                      </div>
                      <div className="text-right">
                        <div className={`text-xl sm:text-3xl font-black ${p.lastRoundScore >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{p.lastRoundScore >= 0 ? '+' : ''}{p.lastRoundScore}</div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-0.5 pt-1 sm:pt-2 border-t border-white/10">
                      {groupedHand.map(group => (
                        <div key={group.suit} className="flex items-center flex-wrap">
                          {group.cards.map(card => formatCard(card))}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            
            {/* Buttons row */}
            <div className="flex gap-2 sm:gap-3">
              <button 
                onClick={() => handleCopyRoundLog(currentRound)} 
                className="flex-1 bg-slate-600 hover:bg-slate-500 text-white py-3 sm:py-4 rounded-xl sm:rounded-2xl font-black text-sm sm:text-base shadow-xl transition-all active:scale-95 uppercase tracking-tighter"
              >
                📋 Copy Log
              </button>
              <button 
                onClick={nextRound} 
                className="flex-[2] bg-amber-500 hover:bg-amber-400 text-emerald-950 py-3 sm:py-5 rounded-xl sm:rounded-3xl font-black text-base sm:text-xl shadow-xl transition-all active:scale-95 uppercase tracking-tighter"
              >
                Next Round
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// CardComponent - Uses SUIT_ICONS_CARD (dark) for white card backgrounds
const CardComponent: React.FC<{ card: Card; onClick?: () => void; interactive?: boolean; large?: boolean }> = ({ card, onClick, interactive, large }) => {
  const isRed = card.suit === Suit.Hearts || card.suit === Suit.Diamonds;
  const rank = RANK_NAMES[card.rank] || card.rank.toString();
  
  const sizeClasses = large 
    ? "w-12 h-[72px] sm:w-20 sm:h-32 lg:w-28 lg:h-44" 
    : "w-10 h-14 sm:w-14 sm:h-20 lg:w-20 lg:h-28";

  return (
    <div onClick={onClick} className={`relative ${sizeClasses} bg-white rounded-lg sm:rounded-xl shadow-[0_10px_30px_rgba(0,0,0,0.5)] flex items-center justify-center overflow-hidden transition-all duration-300 transform select-none z-10 ${interactive ? 'cursor-pointer hover:shadow-amber-500/40 hover:ring-2 hover:ring-amber-500 hover:z-[60] active:scale-95' : 'pointer-events-none'}`}>
      {/* Top-left corner - use SUIT_ICONS_CARD for dark icons on white background */}
      <div className={`absolute top-0.5 left-0.5 sm:top-1.5 sm:left-1.5 text-[10px] sm:text-[12px] lg:text-[16px] font-black flex flex-col items-center leading-none ${isRed ? 'text-red-600' : 'text-gray-900'}`}>
        <span className="font-[Inter]">{rank}</span>
        <div className="scale-60 sm:scale-75 lg:scale-100">{SUIT_ICONS_CARD[card.suit]}</div>
      </div>
      {/* Center suit icon - use SUIT_ICONS_CARD for dark icons on white background */}
      <div className={`text-xl sm:text-3xl lg:text-5xl pointer-events-none drop-shadow-sm select-none opacity-100`}>{SUIT_ICONS_CARD[card.suit]}</div>
      {/* Bottom-right corner - use SUIT_ICONS_CARD for dark icons on white background */}
      <div className={`absolute bottom-0.5 right-0.5 sm:bottom-1.5 sm:right-1.5 text-[10px] sm:text-[12px] lg:text-[16px] font-black rotate-180 flex flex-col items-center leading-none ${isRed ? 'text-red-600' : 'text-gray-900'}`}>
        <span className="font-[Inter]">{rank}</span>
        <div className="scale-60 sm:scale-75 lg:scale-100">{SUIT_ICONS_CARD[card.suit]}</div>
      </div>
    </div>
  );
};

// TrumpBidControls - Uses SUIT_ICONS (light) for dark modal background
const TrumpBidControls: React.FC<{ players: Player[]; bestBid: TrumpBid | null; onBid: (tricks: number, suit: Suit) => void; onPass: () => void; }> = ({ players, bestBid, onBid, onPass }) => {
  const [tricks, setTricks] = useState(bestBid ? Math.min(bestBid.tricks + 1, 13) : 5);
  const [suit, setSuit] = useState(bestBid ? bestBid.suit : Suit.Clubs);
  const leaderName = bestBid ? players.find(p => p.id === bestBid.bidderId)?.name : null;
  const isValidBid = () => {
    if (!bestBid) return tricks >= 5;
    if (tricks > bestBid.tricks) return true;
    if (tricks === bestBid.tricks) return SuitOrder.indexOf(suit) > SuitOrder.indexOf(bestBid.suit);
    return false;
  };
  return (
    <div className="flex flex-col items-center space-y-2 sm:space-y-4 w-full">
      {/* Current highest bid - use SUIT_ICONS (light) for dark background */}
      <div className="bg-black/40 p-2 sm:p-3 rounded-xl sm:rounded-2xl border border-white/5 w-full text-center flex flex-col items-center space-y-1 shadow-inner">
        <span className="text-[7px] sm:text-[8px] uppercase font-black text-amber-500 tracking-[0.15em] sm:tracking-[0.2em]">Highest Bid</span>
        {bestBid ? (
          <div className="flex items-center space-x-2">
            <span className="text-xs sm:text-sm font-black text-white">{leaderName}</span>
            <div className="flex items-center space-x-1 bg-amber-500/20 px-2 py-0.5 sm:py-1 rounded-lg border border-amber-500/30">
              <span className="text-amber-400 font-black text-sm sm:text-md">{bestBid.tricks}</span>
              <div className="scale-75">{SUIT_ICONS[bestBid.suit]}</div>
            </div>
          </div>
        ) : (
          <span className="text-[9px] sm:text-[10px] font-bold text-white/30 italic">Round Opening...</span>
        )}
      </div>
      
      {/* Trick number selector */}
      <div className="flex flex-wrap justify-center gap-1 w-full">
        {[5,6,7,8,9,10,11,12,13].map(t => (
          <button key={t} onClick={() => setTricks(t)} className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg font-black text-[10px] transition-all ${tricks === t ? 'bg-amber-500 text-emerald-950 scale-110 shadow-lg' : 'bg-white/5 text-white/50 hover:bg-white/10'}`}>{t}</button>
        ))}
      </div>
      
      {/* Suit selector - uses Unicode symbols with colors (not SVG icons) */}
      <div className="flex space-x-1 sm:space-x-2">
        {SuitOrder.map(s => {
          const isRed = s === Suit.Hearts || s === Suit.Diamonds;
          const suitSymbol: Record<string, string> = { 'Clubs': '♣', 'Diamonds': '♦', 'Hearts': '♥', 'Spades': '♠', 'NoTrump': 'NT' };
          const isSelected = suit === s;
          
          let bgClass = isSelected ? 'bg-amber-500' : 'bg-white';
          let borderClass = isSelected ? 'border-amber-300' : 'border-gray-400';
          let textClass = isSelected ? 'text-white' : (isRed ? 'text-red-600' : 'text-black');
          if (s === Suit.NoTrump && !isSelected) textClass = 'text-emerald-700';
          
          return (
            <button 
              key={s} 
              onClick={() => setSuit(s)} 
              className={`w-9 h-9 sm:w-12 sm:h-12 flex items-center justify-center rounded-lg sm:rounded-xl border-2 transition-all text-lg sm:text-2xl font-black ${bgClass} ${borderClass} ${textClass} ${isSelected ? 'shadow-lg scale-110' : 'hover:border-amber-400 hover:scale-105'}`}
            >
              {suitSymbol[s]}
            </button>
          );
        })}
      </div>
      
      {/* Action buttons */}
      <div className="flex space-x-2 w-full pt-1 sm:pt-2">
        <button onClick={onPass} className="flex-1 bg-white/5 border border-white/10 text-white font-black py-2 sm:py-2.5 rounded-lg sm:rounded-xl text-[8px] sm:text-[9px] uppercase tracking-widest hover:bg-red-500/10 hover:text-red-500 transition-all">Yield</button>
        <button disabled={!isValidBid()} onClick={() => onBid(tricks, suit)} className={`flex-1 font-black py-2 sm:py-2.5 rounded-lg sm:rounded-xl uppercase text-[8px] sm:text-[9px] tracking-widest shadow-xl transition-all ${isValidBid() ? 'bg-amber-500 text-emerald-950 hover:bg-amber-400 active:scale-95' : 'bg-white/5 text-white/10 cursor-not-allowed'}`}>Bid</button>
      </div>
    </div>
  );
};

const ScorecardModal: React.FC<{ 
  history: RoundRecord[]; 
  players: Player[]; 
  onClose: () => void;
  onCopyLog: (roundNumber: number) => void;
  copyFeedback: string | null;
}> = ({ history, players, onClose, onCopyLog, copyFeedback }) => {
  const [expandedRound, setExpandedRound] = useState<number | null>(null);

  const formatCard = (card: Card) => {
    const rankNames: Record<number, string> = { 14: 'A', 13: 'K', 12: 'Q', 11: 'J' };
    const suitColors: Record<string, string> = {
      'Clubs': 'text-gray-800',
      'Diamonds': 'text-red-500',
      'Hearts': 'text-red-500',
      'Spades': 'text-gray-800'
    };
    const suitSymbols: Record<string, string> = {
      'Clubs': '♣',
      'Diamonds': '♦',
      'Hearts': '♥',
      'Spades': '♠'
    };
    const rank = rankNames[card.rank] || card.rank.toString();
    return (
      <span className={`${suitColors[card.suit]} bg-white px-1 py-0.5 rounded text-[8px] sm:text-xs font-bold mx-0.5 inline-block`}>
        {rank}{suitSymbols[card.suit]}
      </span>
    );
  };

  const groupHandBySuit = (cards: Card[]) => {
    const suits = [Suit.Spades, Suit.Hearts, Suit.Diamonds, Suit.Clubs];
    const grouped: Record<string, Card[]> = {};
    suits.forEach(s => { grouped[s] = []; });
    cards.forEach(c => {
      if (grouped[c.suit]) grouped[c.suit].push(c);
    });
    Object.keys(grouped).forEach(s => {
      grouped[s].sort((a, b) => b.rank - a.rank);
    });
    return grouped;
  };

  return (
    <div className="absolute inset-0 z-[250] flex items-center justify-center bg-black/95 backdrop-blur-xl p-2 sm:p-8">
      <div className="bg-[#0f172a] border-2 border-white/10 rounded-xl sm:rounded-[3rem] shadow-2xl max-w-5xl w-full h-[95vh] sm:h-[85vh] flex flex-col overflow-hidden text-white">
        <div className="p-3 sm:p-8 border-b border-white/10 flex justify-between items-center bg-black/40">
          <h2 className="text-lg sm:text-3xl font-black uppercase tracking-[0.1em] sm:tracking-[0.2em] text-amber-500 font-[Cinzel]">Scores</h2>
          <button onClick={onClose} className="bg-white/5 hover:bg-amber-500 hover:text-emerald-950 text-white font-black px-3 sm:px-8 py-2 sm:py-3 rounded-lg sm:rounded-2xl border border-white/10 transition-all text-[8px] sm:text-[10px] uppercase tracking-widest">Back</button>
        </div>
        
        {/* Copy feedback toast */}
        {copyFeedback && (
          <div className="text-center text-green-400 text-sm py-2 animate-pulse bg-green-500/10">
            {copyFeedback}
          </div>
        )}
        
        <div className="flex-1 overflow-auto p-2 sm:p-8">
          {/* Mobile: Card layout */}
          <div className="sm:hidden space-y-3">
            {history.map((record, idx) => (
              <div key={idx} className="bg-white/5 rounded-xl p-3">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-amber-500 font-black">Round {record.roundNumber}</span>
                  <div className="flex items-center space-x-2">
                    <button 
                      onClick={(e) => { e.stopPropagation(); onCopyLog(record.roundNumber); }}
                      className="px-2 py-1 bg-slate-600 hover:bg-slate-500 rounded text-[8px] font-bold"
                      title="Copy round log"
                    >
                      📋
                    </button>
                    <button 
                      onClick={() => setExpandedRound(expandedRound === idx ? null : idx)}
                      className="text-[8px] text-white/40"
                    >
                      {expandedRound === idx ? '▲ HIDE' : '▼ HANDS'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {players.map(p => {
                    const res = record.results[p.id];
                    return (
                      <div key={p.id} className="flex flex-col">
                        <span className="text-[8px] text-white/60 truncate">{p.name}</span>
                        <span className={`text-sm font-black ${res.isSuccess ? 'text-emerald-400' : 'text-white'}`}>{res.score}</span>
                        <span className="text-[7px] text-white/40">{res.bid}/{res.won}</span>
                      </div>
                    );
                  })}
                </div>
                {expandedRound === idx && record.initialHands && (
                  <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
                    {players.map(p => {
                      const hand = record.initialHands?.[p.id] || [];
                      const grouped = groupHandBySuit(hand);
                      return (
                        <div key={p.id} className="flex flex-wrap items-center gap-1">
                          <span className="text-[8px] text-white/60 w-12">{p.name}:</span>
                          {[Suit.Spades, Suit.Hearts, Suit.Diamonds, Suit.Clubs].map(suit => (
                            grouped[suit] && grouped[suit].length > 0 && (
                              <span key={suit} className="flex">
                                {grouped[suit].map(card => (
                                  <span key={card.id}>{formatCard(card)}</span>
                                ))}
                              </span>
                            )
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Desktop: Table layout */}
          <table className="hidden sm:table w-full text-center border-separate border-spacing-y-4">
            <thead>
              <tr className="text-amber-400 text-[11px] font-black uppercase tracking-[0.3em]">
                <th className="pb-4">Rd</th>
                {players.map(p => <th key={p.id} className="pb-4">{p.name}</th>)}
                <th className="pb-4">Log</th>
              </tr>
            </thead>
            <tbody>
              {history.map((record, idx) => (
                <React.Fragment key={idx}>
                  <tr className="bg-white/5 hover:bg-white/10 transition-colors cursor-pointer" onClick={() => setExpandedRound(expandedRound === idx ? null : idx)}>
                    <td className="p-6 font-black text-amber-500 text-lg rounded-l-3xl border-l border-t border-b border-white/5">
                      <div className="flex flex-col items-center">
                        <span>{record.roundNumber}</span>
                        <span className="text-[8px] text-white/40 mt-1">{expandedRound === idx ? '▲ HIDE' : '▼ HANDS'}</span>
                      </div>
                    </td>
                    {players.map((p, pIdx) => {
                      const res = record.results[p.id];
                      return (
                        <td key={p.id} className={`p-6 border-t border-b border-white/5`}>
                          <div className="flex flex-col items-center">
                            <div className="flex items-center space-x-1">
                               <span className={`text-2xl font-black ${res.isSuccess ? 'text-emerald-400' : 'text-white'}`}>{res.score}</span>
                               {res.bonusAwarded && (
                                 <span title="Consecutive Win Bonus (+25)" className="text-amber-500 text-sm animate-pulse">★</span>
                               )}
                            </div>
                            <span className="text-[10px] font-black text-white/60 mt-1 uppercase tracking-tighter">
                              {res.bid} <span className="opacity-40">BID</span> | {res.won} <span className="opacity-40">WON</span>
                            </span>
                          </div>
                        </td>
                      );
                    })}
                    <td className="p-6 rounded-r-3xl border-r border-t border-b border-white/5">
                      <button
                        onClick={(e) => { e.stopPropagation(); onCopyLog(record.roundNumber); }}
                        className="px-3 py-2 bg-slate-600 hover:bg-slate-500 rounded-lg text-sm font-bold transition-colors"
                        title="Copy round log"
                      >
                        📋
                      </button>
                    </td>
                  </tr>
                  {expandedRound === idx && record.initialHands && (
                    <tr className="bg-emerald-950/30">
                      <td className="p-4 text-[10px] text-white/50 uppercase font-black rounded-l-2xl border-l border-b border-white/5">Initial<br/>Hands</td>
                      {players.map((p, pIdx) => {
                        const hand = record.initialHands?.[p.id] || [];
                        const grouped = groupHandBySuit(hand);
                        return (
                          <td key={p.id} className={`p-4 border-b border-white/5 text-left`}>
                            <div className="space-y-1">
                              {[Suit.Spades, Suit.Hearts, Suit.Diamonds, Suit.Clubs].map(suit => (
                                grouped[suit] && grouped[suit].length > 0 && (
                                  <div key={suit} className="flex flex-wrap items-center">
                                    {grouped[suit].map(card => (
                                      <span key={card.id}>{formatCard(card)}</span>
                                    ))}
                                  </div>
                                )
                              ))}
                            </div>
                          </td>
                        );
                      })}
                      <td className="p-4 rounded-r-2xl border-r border-b border-white/5"></td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
          {history.length === 0 && <div className="flex flex-col items-center justify-center h-full opacity-20 py-20 text-base sm:text-xl font-black uppercase tracking-[0.3em] sm:tracking-[0.5em]">No History Found</div>}
        </div>
      </div>
    </div>
  );
};

const GameSummaryView: React.FC<{ players: Player[]; onRestart: () => void }> = ({ players, onRestart }) => {
  const sorted = [...players].sort((a, b) => b.score - a.score);
  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-8 overflow-auto">
      <div className="bg-[#0f172a] border-2 border-amber-500/30 rounded-2xl sm:rounded-[4rem] shadow-2xl p-6 sm:p-16 max-w-4xl w-full text-white text-center">
        <h1 className="text-3xl sm:text-6xl font-black mb-6 sm:mb-16 text-amber-500 uppercase tracking-tighter">Season Final</h1>
        <div className="grid grid-cols-2 md:grid-cols-2 gap-3 sm:gap-8 mb-6 sm:mb-16">
          {sorted.map((p, idx) => (
            <div key={p.id} className={`p-4 sm:p-8 rounded-xl sm:rounded-[2.5rem] border-2 ${idx === 0 ? 'bg-amber-500/10 border-amber-500 ring-4 sm:ring-8 ring-amber-500/10 scale-105' : 'bg-black/40 border-white/5 opacity-80'}`}>
              <div className="text-[8px] sm:text-xs uppercase font-black text-amber-500/50 mb-1 sm:mb-2 tracking-widest">{idx === 0 ? '🏆 Champion' : `#${idx + 1}`}</div>
              <div className="text-lg sm:text-3xl font-black mb-2 sm:mb-4 tracking-tight truncate">{p.name}</div>
              <div className="text-2xl sm:text-5xl font-black text-white">{p.score}</div>
              <div className="text-[8px] sm:text-[10px] font-bold uppercase opacity-40 mt-2 sm:mt-6 tracking-widest">{p.stats.totalTricksWon} Tricks</div>
            </div>
          ))}
        </div>
        <button onClick={onRestart} className="w-full bg-amber-500 hover:bg-amber-400 text-emerald-950 py-4 sm:py-8 rounded-xl sm:rounded-[2.5rem] font-black text-xl sm:text-3xl shadow-xl transition-all active:scale-95 uppercase tracking-tighter">New Season</button>
      </div>
    </div>
  );
};

const InstructionsModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div className="absolute inset-0 z-[300] flex items-center justify-center bg-black/95 backdrop-blur-2xl p-4 sm:p-8">
      <div className="bg-[#0f172a] border-2 border-white/10 rounded-xl sm:rounded-[3rem] shadow-2xl max-w-2xl w-full h-[85vh] sm:h-[80vh] flex flex-col overflow-hidden text-white">
        <div className="p-4 sm:p-8 border-b border-white/5 flex justify-between items-center bg-black/20">
          <h2 className="text-lg sm:text-2xl font-black text-amber-500 uppercase tracking-widest">Rules</h2>
          <button onClick={onClose} className="text-white/40 hover:text-white font-black text-xs uppercase tracking-widest transition-colors">Close</button>
        </div>
        <div className="flex-1 overflow-auto p-4 sm:p-10 space-y-6 sm:space-y-10 text-xs sm:text-sm leading-relaxed font-medium text-white/70">
          <section className="space-y-2 sm:space-y-4">
            <h3 className="text-amber-500 font-black uppercase tracking-widest text-base sm:text-lg">I. Trump Bidding</h3>
            <p>The first stage determines the game's "Trump" suit. Bids must be between 5 and 13 tricks. If someone bids higher or a higher suit, they take the lead. Passing means you yield control.</p>
          </section>
          <section className="space-y-2 sm:space-y-4">
            <h3 className="text-emerald-400 font-black uppercase tracking-widest text-base sm:text-lg">II. Contract Bidding</h3>
            <p>Once Trump is set, everyone else declares their contract—the exact number of tricks they expect to win. The "Last Bidder" constraint prevents the table from being "Balanced" (total bids cannot equal 13).</p>
          </section>
          <section className="space-y-2 sm:space-y-4">
            <h3 className="text-amber-500 font-black uppercase tracking-widest text-base sm:text-lg">III. Scoring</h3>
            <ul className="space-y-2 list-disc ml-4 opacity-80">
              <li>Hit Contract: (Bid × Bid) + 10 points.</li>
              <li>Miss Contract: -10 points per trick difference.</li>
              <li>Under Rounds: 0 bid + 0 won = +50 bonus.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};

export default App;