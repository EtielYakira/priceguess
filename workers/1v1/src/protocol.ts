// ── Shared types for WebSocket messages between client and GameRoom DO ──

export type RoomType = "friend" | "random" | "ranked";
export type RoomPhase = "waiting" | "countdown" | "playing" | "finished";
export type Proximity = "near" | "far";
export type Direction = "up" | "down";
export type WinReason =
  | "correct"
  | "closest"
  | "opponent_exhausted"
  | "opponent_disconnected"
  | "timeout";

export type GameVariant = "classic" | "best_of_3" | "best_of_5" | "picture_match" | "higher_lower" | "drag_sort" | "cart_builder";

// ── Client → Server ──

export type ClientJoin = {
  type: "join";
  playerId: string;
  displayName: string;
  isAuthenticated?: boolean;
};

export type ClientGuess = {
  type: "guess";
  guessValue: number;
};

export type ClientPictureMatchAnswer = {
  type: "picture_match_answer";
  chosenIndex: number; // 0-3
};

export type ClientRematchRequest = {
  type: "rematch_request";
};

export type ClientPing = {
  type: "ping";
};

export type ClientHigherLowerAnswer = {
  type: "higher_lower_answer";
  answer: "higher" | "lower";
};

export type ClientDragSortAnswer = {
  type: "drag_sort_answer";
  placements: Record<number, "below" | "above">; // challengeId -> placement
};

export type ClientCartBuilderAnswer = {
  type: "cart_builder_answer";
  selectedIds: number[]; // challengeIds in cart
};

export type ClientMessage =
  | ClientJoin
  | ClientGuess
  | ClientPictureMatchAnswer
  | ClientHigherLowerAnswer
  | ClientDragSortAnswer
  | ClientCartBuilderAnswer
  | ClientRematchRequest
  | ClientPing;

// ── Server → Client ──

export type GuessResultData = {
  guessValue: number;
  deltaPct: number;
  direction: Direction;
  proximity: Proximity;
  isCorrect: boolean;
  attemptIndex: number;
};

export type OpponentInfo = {
  playerId: string;
  displayName: string;
  isBot: boolean;
  attemptCount: number;
  proximities: Proximity[];
};

export type ChallengeDisplay = {
  itemName: string;
  description: string | null;
  imageUrl: string | null;
  unit: string | null;
};

export type PictureMatchOption = {
  itemName: string;
  imageUrl: string | null;
};

export type ServerRoomState = {
  type: "room_state";
  roomId: string;
  roomType: RoomType;
  gameVariant: GameVariant;
  phase: RoomPhase;
  challenge: ChallengeDisplay;
  you: {
    playerId: string;
    attempts: GuessResultData[];
  };
  opponent: OpponentInfo | null;
  winner: string | null;
  winReason: WinReason | null;
  targetPrice: number | null; // only set when phase=finished
  // Multi-round fields
  currentRound?: number;
  totalRounds?: number;
  scores?: Record<string, number>;
};

export type ServerOpponentJoined = {
  type: "opponent_joined";
  playerId: string;
  displayName: string;
  isBot: boolean;
};

export type ServerCountdown = {
  type: "countdown";
  secondsLeft: number;
};

export type ServerGameStart = {
  type: "game_start";
  gameVariant: GameVariant;
  currentRound?: number;
  totalRounds?: number;
  scores?: Record<string, number>;
};

export type ServerGuessResult = {
  type: "guess_result";
} & GuessResultData;

export type ServerOpponentGuess = {
  type: "opponent_guess";
  attemptIndex: number;
  proximity: Proximity;
};

export type ServerPong = {
  type: "pong";
};

export type ServerPictureMatchRound = {
  type: "picture_match_round";
  roundNumber: number;
  totalRounds: number;
  price: number;
  options: PictureMatchOption[];
  scores: Record<string, number>;
};

export type ServerPictureMatchResult = {
  type: "picture_match_result";
  correctIndex: number;
  playerAnswers: Record<string, number>; // playerId -> chosenIndex
  playerCorrect: Record<string, boolean>; // playerId -> isCorrect
  scores: Record<string, number>;
};

export type ServerRoundResult = {
  type: "round_result";
  roundNumber: number;
  roundWinner: string | null; // null = draw in that round
  scores: Record<string, number>;
  isMatchOver: boolean;
  // Next round's challenge (if not over)
  nextChallenge?: ChallengeDisplay;
};

export type ServerGameOver = {
  type: "game_over";
  gameVariant: GameVariant;
  winner: string | null;
  winReason: WinReason;
  targetPrice: number;
  yourAttempts: GuessResultData[];
  opponentAttempts: GuessResultData[];
  // Multi-round info
  finalScores?: Record<string, number>;
  // Rating fields (only present in ranked mode for authenticated users)
  ratingChange?: number;
  newRating?: number;
  newTier?: string;
  promoted?: boolean;
};

export type ServerOpponentDisconnected = {
  type: "opponent_disconnected";
};

export type ServerRematchRequested = {
  type: "rematch_requested";
  fromPlayerId: string;
};

export type ServerRematchAccepted = {
  type: "rematch_accepted";
  newRoomId: string;
};

export type ServerError = {
  type: "error";
  message: string;
};

export type ServerHigherLowerRound = {
  type: "higher_lower_round";
  roundNumber: number;
  totalRounds: number;
  knownItem: { itemName: string; imageUrl: string | null; price: number };
  unknownItem: { itemName: string; imageUrl: string | null };
  scores: Record<string, number>;
};

export type ServerHigherLowerResult = {
  type: "higher_lower_result";
  correctAnswer: "higher" | "lower";
  unknownPrice: number;
  playerAnswers: Record<string, "higher" | "lower">;
  playerCorrect: Record<string, boolean>;
  scores: Record<string, number>;
};

export type ServerDragSortRound = {
  type: "drag_sort_round";
  roundNumber: number;
  totalRounds: number;
  threshold: number;
  items: { challengeId: number; itemName: string; imageUrl: string | null }[];
  scores: Record<string, number>;
};

export type ServerDragSortResult = {
  type: "drag_sort_result";
  correctPlacements: Record<number, "below" | "above">;
  playerScores: Record<string, number>; // correct count this round
  prices: Record<number, number>; // challengeId -> price
  scores: Record<string, number>;
};

export type ServerCartBuilderRound = {
  type: "cart_builder_round";
  target: number;
  items: { challengeId: number; itemName: string; imageUrl: string | null }[];
  timeLimit: number; // seconds
  scores: Record<string, number>;
};

export type ServerCartBuilderResult = {
  type: "cart_builder_result";
  target: number;
  playerTotals: Record<string, number>;
  playerItems: Record<string, number[]>;
  prices: Record<number, number>;
  winner: string | null;
  scores: Record<string, number>;
};

export type ServerMessage =
  | ServerRoomState
  | ServerOpponentJoined
  | ServerCountdown
  | ServerGameStart
  | ServerGuessResult
  | ServerOpponentGuess
  | ServerGameOver
  | ServerOpponentDisconnected
  | ServerPong
  | ServerPictureMatchRound
  | ServerPictureMatchResult
  | ServerHigherLowerRound
  | ServerHigherLowerResult
  | ServerDragSortRound
  | ServerDragSortResult
  | ServerCartBuilderRound
  | ServerCartBuilderResult
  | ServerRoundResult
  | ServerRematchRequested
  | ServerRematchAccepted
  | ServerError;

// ── Constants ──

export const MAX_ATTEMPTS = 6;
export const COUNTDOWN_SECONDS = 3;
export const MATCHMAKING_TIMEOUT_MS = 10_000;
export const DISCONNECT_GRACE_MS = 10_000;
export const ROOM_CLEANUP_MS = 60_000;
export const ROOM_TIMEOUT_MS = 30_000;
export const FRIEND_ROOM_TIMEOUT_MS = 90_000;
export const INACTIVITY_TIMEOUT_MS = 12_000;
export const PICTURE_MATCH_ROUNDS = 10;
export const PICTURE_MATCH_OPTIONS = 4;
export const HIGHER_LOWER_ROUNDS = 10;
export const DRAG_SORT_ITEMS = 8;
export const CART_BUILDER_ITEMS = 12;
export const CART_BUILDER_TIME_LIMIT = 30; // seconds

// Helper: how many round wins needed for a variant
export function roundsToWin(variant: GameVariant): number {
  switch (variant) {
    case "best_of_3": return 2;
    case "best_of_5": return 3;
    default: return 1;
  }
}

// Helper: max possible rounds for a variant
export function maxRounds(variant: GameVariant): number {
  switch (variant) {
    case "best_of_3": return 3;
    case "best_of_5": return 5;
    case "picture_match": return PICTURE_MATCH_ROUNDS;
    case "higher_lower": return HIGHER_LOWER_ROUNDS;
    case "drag_sort": return 1; // single round
    case "cart_builder": return 1; // single round
    default: return 1;
  }
}
