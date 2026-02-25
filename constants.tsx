import React from 'react';
import { Suit } from './types';

export const DEFAULT_PLAYER_NAME = 'South';
export const DEFAULT_AI_NAMES = ['Ran', 'Yael', 'Noam'];
export const INITIAL_ROUNDS = 13;

export const RANK_NAMES: Record<number, string> = {
  14: 'A',
  13: 'K',
  12: 'Q',
  11: 'J',
  10: '10',
  9: '9',
  8: '8',
  7: '7',
  6: '6',
  5: '5',
  4: '4',
  3: '3',
  2: '2',
};

// ============================================================================
// LIGHT SVG ICONS - For dark backgrounds (UI elements, trump indicator)
// ============================================================================

const SVGHeartLight = () => (
  <svg viewBox="0 0 32 32" className="inline-block" style={{ width: '1em', height: '1em', verticalAlign: 'middle' }}>
    <defs>
      <linearGradient id="heartGradLight" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#f87171" />
        <stop offset="100%" stopColor="#dc2626" />
      </linearGradient>
    </defs>
    <path 
      d="M16 28 C6 20 0 14 0 8 C0 3.6 3.6 0 8 0 C11 0 14 2 16 5 C18 2 21 0 24 0 C28.4 0 32 3.6 32 8 C32 14 26 20 16 28Z"
      fill="url(#heartGradLight)"
    />
  </svg>
);

const SVGDiamondLight = () => (
  <svg viewBox="0 0 32 32" className="inline-block" style={{ width: '1em', height: '1em', verticalAlign: 'middle' }}>
    <defs>
      <linearGradient id="diamondGradLight" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#fca5a5" />
        <stop offset="100%" stopColor="#ef4444" />
      </linearGradient>
    </defs>
    <path 
      d="M16 0 L30 16 L16 32 L2 16 Z"
      fill="url(#diamondGradLight)"
    />
  </svg>
);

const SVGClubLight = () => (
  <svg viewBox="0 0 32 32" className="inline-block" style={{ width: '1em', height: '1em', verticalAlign: 'middle' }}>
    <defs>
      <linearGradient id="clubGradLight" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#f8fafc" />
        <stop offset="100%" stopColor="#cbd5e1" />
      </linearGradient>
    </defs>
    <circle cx="16" cy="9" r="7" fill="url(#clubGradLight)"/>
    <circle cx="8" cy="18" r="6" fill="url(#clubGradLight)"/>
    <circle cx="24" cy="18" r="6" fill="url(#clubGradLight)"/>
    <path d="M13 20 L13 30 L19 30 L19 20 Z" fill="url(#clubGradLight)"/>
  </svg>
);

const SVGSpadeLight = () => (
  <svg viewBox="0 0 32 32" className="inline-block" style={{ width: '1em', height: '1em', verticalAlign: 'middle' }}>
    <defs>
      <linearGradient id="spadeGradLight" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#f1f5f9" />
        <stop offset="100%" stopColor="#94a3b8" />
      </linearGradient>
    </defs>
    <path 
      d="M16 0 C6 10 0 16 0 22 C0 26.4 3.6 30 8 30 C11 30 13 28 14 26 L14 32 L18 32 L18 26 C19 28 21 30 24 30 C28.4 30 32 26.4 32 22 C32 16 26 10 16 0Z"
      fill="url(#spadeGradLight)"
    />
  </svg>
);

// ============================================================================
// DARK SVG ICONS - For light backgrounds (playing cards)
// ============================================================================

const SVGHeartDark = () => (
  <svg viewBox="0 0 32 32" className="inline-block" style={{ width: '1em', height: '1em', verticalAlign: 'middle' }}>
    <path 
      d="M16 28 C6 20 0 14 0 8 C0 3.6 3.6 0 8 0 C11 0 14 2 16 5 C18 2 21 0 24 0 C28.4 0 32 3.6 32 8 C32 14 26 20 16 28Z"
      fill="#dc2626"
    />
  </svg>
);

const SVGDiamondDark = () => (
  <svg viewBox="0 0 32 32" className="inline-block" style={{ width: '1em', height: '1em', verticalAlign: 'middle' }}>
    <path 
      d="M16 0 L30 16 L16 32 L2 16 Z"
      fill="#ef4444"
    />
  </svg>
);

const SVGClubDark = () => (
  <svg viewBox="0 0 32 32" className="inline-block" style={{ width: '1em', height: '1em', verticalAlign: 'middle' }}>
    <circle cx="16" cy="9" r="7" fill="#1e293b"/>
    <circle cx="8" cy="18" r="6" fill="#1e293b"/>
    <circle cx="24" cy="18" r="6" fill="#1e293b"/>
    <path d="M13 20 L13 30 L19 30 L19 20 Z" fill="#1e293b"/>
  </svg>
);

const SVGSpadeDark = () => (
  <svg viewBox="0 0 32 32" className="inline-block" style={{ width: '1em', height: '1em', verticalAlign: 'middle' }}>
    <path 
      d="M16 0 C6 10 0 16 0 22 C0 26.4 3.6 30 8 30 C11 30 13 28 14 26 L14 32 L18 32 L18 26 C19 28 21 30 24 30 C28.4 30 32 26.4 32 22 C32 16 26 10 16 0Z"
      fill="#0f172a"
    />
  </svg>
);

const SVGNoTrump = () => (
  <span 
    className="font-black px-1.5 py-0.5 rounded-md text-[0.65em]"
    style={{ 
      background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
      color: 'white',
      boxShadow: '0 2px 4px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.2)'
    }}
  >
    NT
  </span>
);

// ============================================================================
// EXPORTS
// ============================================================================

// SUIT_ICONS - Light versions for dark UI backgrounds (trump indicator, player tags)
export const SUIT_ICONS: Record<Suit, React.ReactNode> = {
  [Suit.Hearts]: <SVGHeartLight />,
  [Suit.Diamonds]: <SVGDiamondLight />,
  [Suit.Clubs]: <SVGClubLight />,
  [Suit.Spades]: <SVGSpadeLight />,
  [Suit.NoTrump]: <SVGNoTrump />,
};

// SUIT_ICONS_CARD - Dark versions for white card backgrounds
export const SUIT_ICONS_CARD: Record<Suit, React.ReactNode> = {
  [Suit.Hearts]: <SVGHeartDark />,
  [Suit.Diamonds]: <SVGDiamondDark />,
  [Suit.Clubs]: <SVGClubDark />,
  [Suit.Spades]: <SVGSpadeDark />,
  [Suit.NoTrump]: <SVGNoTrump />,
};

// Plain symbols for text-only contexts
export const SUIT_SYMBOLS: Record<Suit, string> = {
  [Suit.Hearts]: '♥',
  [Suit.Diamonds]: '♦',
  [Suit.Clubs]: '♣',
  [Suit.Spades]: '♠',
  [Suit.NoTrump]: 'NT',
};

// Colors for each suit (for custom styling)
export const SUIT_COLORS: Record<Suit, string> = {
  [Suit.Hearts]: '#ef4444',
  [Suit.Diamonds]: '#ef4444',
  [Suit.Clubs]: '#e2e8f0',     // Light slate for dark backgrounds
  [Suit.Spades]: '#cbd5e1',    // Light gray for dark backgrounds
  [Suit.NoTrump]: '#10b981',
};