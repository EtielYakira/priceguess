import type { ChallengeData, Env } from "./index";
import {
  MAX_ATTEMPTS,
  COUNTDOWN_SECONDS,
  DISCONNECT_GRACE_MS,
  ROOM_CLEANUP_MS,
  MATCHMAKING_TIMEOUT_MS,
  ROOM_TIMEOUT_MS,
  FRIEND_ROOM_TIMEOUT_MS,
  INACTIVITY_TIMEOUT_MS,
  PICTURE_MATCH_ROUNDS,
  PICTURE_MATCH_OPTIONS,
  HIGHER_LOWER_ROUNDS,
  DRAG_SORT_ITEMS,
  CART_BUILDER_ITEMS,
  CART_BUILDER_TIME_LIMIT,
  roundsToWin,
  maxRounds,
  type GameVariant,
  type RoomType,
  type RoomPhase,
  type Proximity,
  type Direction,
  type WinReason,
  type ClientMessage,
  type GuessResultData,
  type ServerMessage,
  type ServerGameOver,
  type ChallengeDisplay,
  type PictureMatchOption,
} from "./protocol";
import { BotPlayer } from "./bot";

interface PlayerState {
  displayName: string;
  isBot: boolean;
  isAuthenticated: boolean;
  connected: boolean;
  attempts: GuessResultData[];
  ws: WebSocket | null;
}

interface PictureMatchRoundData {
  options: ChallengeData[]; // 4 items
  correctIndex: number; // which option matches the displayed price
}

interface RoomData {
  roomId: string;
  roomType: RoomType;
  gameVariant: GameVariant;
  phase: RoomPhase;
  challenges: ChallengeData[]; // all challenges for this match
  currentRoundIndex: number; // 0-based
  scores: Map<string, number>; // playerId -> round wins
  players: Map<string, PlayerState>;
  winner: string | null;
  winReason: WinReason | null;
  createdAt: number;
  startedAt: number | null;
  // Picture match specific
  pictureMatchRounds: PictureMatchRoundData[];
  pictureMatchAnswers: Map<string, number>; // playerId -> chosenIndex for current round
  // Higher/Lower specific
  higherLowerAnswers: Map<string, "higher" | "lower">;
  // Drag sort specific
  dragSortThreshold: number;
  dragSortAnswers: Map<string, Record<number, "below" | "above">>;
  // Cart builder specific
  cartBuilderTarget: number;
  cartBuilderAnswers: Map<string, number[]>;
  cartBuilderTimer: ReturnType<typeof setTimeout> | null;
}

// ── Tier System (duplicated from src/lib/tiers.ts for worker context) ──

type TierKey =
  | "wood"
  | "bronze"
  | "silver"
  | "gold"
  | "diamond"
  | "master"
  | "challenger";

const TIER_FLOORS: { key: TierKey; floor: number }[] = [
  { key: "wood", floor: 0 },
  { key: "bronze", floor: 1000 },
  { key: "silver", floor: 1250 },
  { key: "gold", floor: 1500 },
  { key: "diamond", floor: 1750 },
  { key: "master", floor: 2000 },
  { key: "challenger", floor: 2250 },
];

function getTierForRating(points: number): TierKey {
  for (let i = TIER_FLOORS.length - 1; i >= 0; i--) {
    if (points >= TIER_FLOORS[i].floor) return TIER_FLOORS[i].key;
  }
  return "wood";
}

function getTierFloor(tierKey: string): number {
  const t = TIER_FLOORS.find((t) => t.key === tierKey);
  return t ? t.floor : 0;
}

function calculateRatingChange(
  myRating: number,
  myTier: string,
  opponentRating: number,
  opponentIsBot: boolean,
  didWin: boolean,
  gameDurationMs: number,
  numGuesses: number,
): { delta: number; newRating: number; newTier: TierKey; promoted: boolean } {
  let delta: number;

  if (opponentIsBot) {
    delta = didWin
      ? Math.floor(Math.random() * 11) + 15
      : -10;
  } else {
    const basePoints = Math.floor(Math.random() * 31) + 20;
    const winMult = didWin ? 1.0 : -0.6;
    const durationSec = Math.min(gameDurationMs / 1000, 120);
    const speedBonus = (1 - durationSec / 120) * 0.3;
    const guessBonus = (1 - Math.min(numGuesses, MAX_ATTEMPTS) / MAX_ATTEMPTS) * 0.3;
    const ratingDiff = opponentRating - myRating;
    const ratingBonus = Math.max(-1, Math.min(1, ratingDiff / 500)) * 0.4;
    const totalMult = winMult + (didWin ? speedBonus + guessBonus + ratingBonus : ratingBonus);
    delta = Math.round(basePoints * totalMult);
  }

  const floor = getTierFloor(myTier);
  const newRating = Math.max(floor, myRating + delta);
  const newTier = getTierForRating(newRating);
  const oldTierIdx = TIER_FLOORS.findIndex((t) => t.key === myTier);
  const newTierIdx = TIER_FLOORS.findIndex((t) => t.key === newTier);

  return {
    delta: newRating - myRating,
    newRating,
    newTier,
    promoted: newTierIdx > oldTierIdx,
  };
}

// ── GameRoom Durable Object ──

export class GameRoom implements DurableObject {
  private room: RoomData | null = null;
  private bot: BotPlayer | null = null;
  private countdownTimer: ReturnType<typeof setTimeout> | null = null;
  private disconnectTimers: Map<string, ReturnType<typeof setTimeout>> =
    new Map();
  private cleanupTimer: ReturnType<typeof setTimeout> | null = null;
  private botSpawnTimer: ReturnType<typeof setTimeout> | null = null;
  private roomTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
  private inactivityTimer: ReturnType<typeof setTimeout> | null = null;
  private rematchRequests: Set<string> = new Set();

  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/init" && request.method === "POST") {
      return this.handleInit(request);
    }

    const upgradeHeader = request.headers.get("upgrade");
    if (upgradeHeader?.toLowerCase() === "websocket") {
      return this.handleWebSocket();
    }

    return new Response("Expected WebSocket or init", { status: 400 });
  }

  // ── Initialization ──

  private async handleInit(request: Request): Promise<Response> {
    if (this.room) {
      return new Response("Already initialized", { status: 409 });
    }

    const body = (await request.json()) as {
      roomType: RoomType;
      gameVariant: GameVariant;
      challenges: ChallengeData[];
    };

    const roomId = this.ctx.id.toString();
    const variant = body.gameVariant || "classic";

    // Build picture match rounds if needed
    const pictureMatchRounds: PictureMatchRoundData[] = [];
    if (variant === "picture_match") {
      const allItems = body.challenges;
      for (let r = 0; r < PICTURE_MATCH_ROUNDS; r++) {
        const start = r * PICTURE_MATCH_OPTIONS;
        const options = allItems.slice(start, start + PICTURE_MATCH_OPTIONS);
        if (options.length < PICTURE_MATCH_OPTIONS) break;
        // Pick a random correct index
        const correctIndex = Math.floor(Math.random() * PICTURE_MATCH_OPTIONS);
        pictureMatchRounds.push({ options, correctIndex });
      }
    }

    this.room = {
      roomId,
      roomType: body.roomType,
      gameVariant: variant,
      phase: "waiting",
      challenges: body.challenges,
      currentRoundIndex: 0,
      scores: new Map(),
      players: new Map(),
      winner: null,
      winReason: null,
      createdAt: Date.now(),
      startedAt: null,
      pictureMatchRounds,
      pictureMatchAnswers: new Map(),
      higherLowerAnswers: new Map(),
      dragSortThreshold: 0,
      dragSortAnswers: new Map(),
      cartBuilderTarget: 0,
      cartBuilderAnswers: new Map(),
      cartBuilderTimer: null,
    };

    // Bot-spawn timeout for matchmade rooms
    if (body.roomType === "random" || body.roomType === "ranked") {
      this.botSpawnTimer = setTimeout(() => {
        this.spawnBot();
      }, MATCHMAKING_TIMEOUT_MS);
    }

    // Room timeout
    const timeoutMs = body.roomType === "friend" ? FRIEND_ROOM_TIMEOUT_MS : ROOM_TIMEOUT_MS;
    this.roomTimeoutTimer = setTimeout(() => {
      this.handleRoomTimeout();
    }, timeoutMs);

    return new Response("OK", { status: 200 });
  }

  // ── WebSocket Handling ──

  private handleWebSocket(): Response {
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, rawMsg: string | ArrayBuffer) {
    if (!this.room) {
      this.sendTo(ws, { type: "error", message: "Room not initialized" });
      return;
    }

    let msg: ClientMessage;
    try {
      msg = JSON.parse(
        typeof rawMsg === "string" ? rawMsg : new TextDecoder().decode(rawMsg),
      ) as ClientMessage;
    } catch {
      this.sendTo(ws, { type: "error", message: "Invalid JSON" });
      return;
    }

    switch (msg.type) {
      case "join":
        this.handleJoin(ws, msg.playerId, msg.displayName, msg.isAuthenticated ?? false);
        break;
      case "guess":
        this.handleGuess(ws, msg.guessValue);
        break;
      case "picture_match_answer":
        this.handlePictureMatchAnswer(ws, msg.chosenIndex);
        break;
      case "higher_lower_answer":
        this.handleHigherLowerAnswer(ws, msg.answer);
        break;
      case "drag_sort_answer":
        this.handleDragSortAnswer(ws, msg.placements);
        break;
      case "cart_builder_answer":
        this.handleCartBuilderAnswer(ws, msg.selectedIds);
        break;
      case "rematch_request":
        this.handleRematchRequest(ws);
        break;
      case "ping":
        this.sendTo(ws, { type: "pong" });
        break;
      default:
        this.sendTo(ws, { type: "error", message: "Unknown message type" });
    }
  }

  async webSocketClose(ws: WebSocket) {
    this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket) {
    this.handleDisconnect(ws);
  }

  // ── Join Logic ──

  private handleJoin(
    ws: WebSocket,
    playerId: string,
    displayName: string,
    isAuthenticated: boolean,
  ) {
    const room = this.room!;

    // Check if reconnecting
    const existing = room.players.get(playerId);
    if (existing) {
      existing.ws = ws;
      existing.connected = true;
      existing.displayName = displayName;

      const timer = this.disconnectTimers.get(playerId);
      if (timer) {
        clearTimeout(timer);
        this.disconnectTimers.delete(playerId);
      }

      this.sendRoomState(playerId);
      return;
    }

    // New player
    if (room.players.size >= 2) {
      this.sendTo(ws, { type: "error", message: "Room is full" });
      return;
    }

    if (room.phase !== "waiting") {
      this.sendTo(ws, { type: "error", message: "Game already in progress" });
      return;
    }

    room.players.set(playerId, {
      displayName,
      isBot: false,
      isAuthenticated,
      connected: true,
      attempts: [],
      ws,
    });

    // Init scores
    room.scores.set(playerId, 0);

    this.sendRoomState(playerId);

    if (room.players.size === 2) {
      this.onSecondPlayerJoined();
    }
  }

  private onSecondPlayerJoined() {
    const room = this.room!;
    const players = [...room.players.entries()];
    const [id1, p1] = players[0];
    const [id2, p2] = players[1];

    if (this.botSpawnTimer) {
      clearTimeout(this.botSpawnTimer);
      this.botSpawnTimer = null;
    }

    if (this.roomTimeoutTimer) {
      clearTimeout(this.roomTimeoutTimer);
      this.roomTimeoutTimer = null;
    }

    // Notify each player about the opponent
    this.sendTo(p1.ws, {
      type: "opponent_joined",
      playerId: id2,
      displayName: p2.displayName,
      isBot: p2.isBot,
    });

    if (p2.ws) {
      this.sendTo(p2.ws, {
        type: "opponent_joined",
        playerId: id1,
        displayName: p1.displayName,
        isBot: p1.isBot,
      });
    }

    this.startCountdown();
  }

  // ── Countdown ──

  private startCountdown() {
    const room = this.room!;
    room.phase = "countdown";
    let secondsLeft = COUNTDOWN_SECONDS;

    const tick = () => {
      this.broadcast({ type: "countdown", secondsLeft });
      if (secondsLeft <= 0) {
        this.startGame();
        return;
      }
      secondsLeft--;
      this.countdownTimer = setTimeout(tick, 1000);
    };

    tick();
  }

  private startGame() {
    const room = this.room!;
    room.phase = "playing";
    room.startedAt = Date.now();

    // Start inactivity timer (resets on each player action)
    this.resetInactivityTimer();

    if (room.gameVariant === "picture_match") {
      // Send first picture match round
      this.broadcast({
        type: "game_start",
        gameVariant: room.gameVariant,
        currentRound: 1,
        totalRounds: PICTURE_MATCH_ROUNDS,
        scores: this.scoresToObj(),
      });
      this.sendPictureMatchRound();
    } else if (room.gameVariant === "higher_lower") {
      this.broadcast({
        type: "game_start",
        gameVariant: room.gameVariant,
        currentRound: 1,
        totalRounds: HIGHER_LOWER_ROUNDS,
        scores: this.scoresToObj(),
      });
      this.sendHigherLowerRound();
    } else if (room.gameVariant === "drag_sort") {
      // Calculate threshold based on median of items
      const prices = room.challenges.map((c) => c.targetPrice).sort((a, b) => a - b);
      room.dragSortThreshold = prices[Math.floor(prices.length / 2)];
      this.broadcast({
        type: "game_start",
        gameVariant: room.gameVariant,
        currentRound: 1,
        totalRounds: 1,
        scores: this.scoresToObj(),
      });
      this.sendDragSortRound();
    } else if (room.gameVariant === "cart_builder") {
      room.cartBuilderTarget = Math.floor(Math.random() * 201) + 100; // 100-300
      this.broadcast({
        type: "game_start",
        gameVariant: room.gameVariant,
        currentRound: 1,
        totalRounds: 1,
        scores: this.scoresToObj(),
      });
      this.sendCartBuilderRound();
    } else {
      // Classic / best of N — send game_start with round info
      this.broadcast({
        type: "game_start",
        gameVariant: room.gameVariant,
        currentRound: room.currentRoundIndex + 1,
        totalRounds: maxRounds(room.gameVariant),
        scores: this.scoresToObj(),
      });

      // Start bot if present
      this.startBotForCurrentRound();
    }
  }

  private resetInactivityTimer() {
    if (this.inactivityTimer) {
      clearTimeout(this.inactivityTimer);
    }
    this.inactivityTimer = setTimeout(() => {
      this.handleInactivityTimeout();
    }, INACTIVITY_TIMEOUT_MS);
  }

  private clearInactivityTimer() {
    if (this.inactivityTimer) {
      clearTimeout(this.inactivityTimer);
      this.inactivityTimer = null;
    }
  }

  private handleInactivityTimeout() {
    const room = this.room;
    if (!room || room.phase !== "playing") return;

    // Check if there's a bot — bots handle their own timing, so only timeout real players
    const hasBot = [...room.players.values()].some((p) => p.isBot);
    if (hasBot) {
      // Bot is playing, just reset timer
      this.resetInactivityTimer();
      return;
    }

    // No activity from either player for 12s — end the game
    this.broadcast({
      type: "error",
      message: "בעיית חיבור - המשחק הסתיים. סליחה!",
    });
    this.finishGame(null, "timeout");
  }

  private startBotForCurrentRound() {
    const room = this.room!;
    const botEntry = [...room.players.entries()].find(([, p]) => p.isBot);
    if (botEntry) {
      const challenge = this.getCurrentChallenge();
      if (challenge) {
        const isRanked = room.roomType === "ranked";
        this.bot = new BotPlayer(challenge.targetPrice, isRanked);
        this.bot.start((guessValue) => {
          this.processGuess(botEntry[0], guessValue);
        });
      }
    }
  }

  // ── Current Challenge Helper ──

  private getCurrentChallenge(): ChallengeData | null {
    const room = this.room!;
    const specialModes: GameVariant[] = ["picture_match", "higher_lower", "drag_sort", "cart_builder"];
    if (specialModes.includes(room.gameVariant)) return null;
    return room.challenges[room.currentRoundIndex] ?? null;
  }

  // ── Guess Handling (Classic / Best of N) ──

  private handleGuess(ws: WebSocket, guessValue: number) {
    const room = this.room!;
    if (room.phase !== "playing") {
      this.sendTo(ws, { type: "error", message: "Game not active" });
      return;
    }

    const specialModes: GameVariant[] = ["picture_match", "higher_lower", "drag_sort", "cart_builder"];
    if (specialModes.includes(room.gameVariant)) {
      this.sendTo(ws, { type: "error", message: "Wrong message type for this mode" });
      return;
    }

    const entry = [...room.players.entries()].find(([, p]) => p.ws === ws);
    if (!entry) {
      this.sendTo(ws, { type: "error", message: "Not a player" });
      return;
    }

    this.processGuess(entry[0], guessValue);
  }

  private processGuess(playerId: string, guessValue: number) {
    const room = this.room!;
    const player = room.players.get(playerId);
    if (!player) return;

    // Reset inactivity timer on player action
    if (!player.isBot) this.resetInactivityTimer();

    if (player.attempts.length >= MAX_ATTEMPTS) {
      if (player.ws) {
        this.sendTo(player.ws, {
          type: "error",
          message: "No attempts remaining",
        });
      }
      return;
    }

    const challenge = this.getCurrentChallenge();
    if (!challenge) return;

    const normalized = roundToCents(guessValue);
    const target = roundToCents(challenge.targetPrice);
    const delta = normalized - target;
    const deltaPct = (delta / target) * 100;
    const isCorrect = Math.abs(delta) < 0.005;
    const proximity: Proximity = Math.abs(deltaPct) <= 15 ? "near" : "far";
    const direction: Direction = delta < 0 ? "up" : "down";

    const result: GuessResultData = {
      guessValue: normalized,
      deltaPct,
      direction,
      proximity,
      isCorrect,
      attemptIndex: player.attempts.length + 1,
    };

    player.attempts.push(result);

    if (player.ws) {
      this.sendTo(player.ws, { type: "guess_result", ...result });
    }

    const opponent = [...room.players.entries()].find(
      ([id]) => id !== playerId,
    );
    if (opponent) {
      const [, opState] = opponent;
      if (opState.ws) {
        this.sendTo(opState.ws, {
          type: "opponent_guess",
          attemptIndex: result.attemptIndex,
          proximity: result.proximity,
        });
      }
    }

    if (isCorrect) {
      this.handleRoundWin(playerId, "correct");
    } else {
      this.checkExhaustion();
    }
  }

  private checkExhaustion() {
    const room = this.room!;
    const players = [...room.players.entries()];

    const allExhausted = players.every(
      ([, p]) => p.attempts.length >= MAX_ATTEMPTS,
    );

    if (!allExhausted) return;

    // Both exhausted - winner is whoever was closest
    let bestId: string | null = null;
    let bestDelta = Infinity;

    for (const [id, p] of players) {
      for (const a of p.attempts) {
        const absDelta = Math.abs(a.deltaPct);
        if (absDelta < bestDelta) {
          bestDelta = absDelta;
          bestId = id;
        }
      }
    }

    this.handleRoundWin(bestId!, "closest");
  }

  /**
   * Called when a round ends (either by correct guess or exhaustion).
   * For classic: ends the game.
   * For best_of_N: increments score and checks if match is over.
   */
  private handleRoundWin(roundWinnerId: string, reason: WinReason) {
    const room = this.room!;

    if (room.gameVariant === "classic") {
      // Classic mode: single round, end the game
      this.finishGame(roundWinnerId, reason);
      return;
    }

    // Multi-round mode (best_of_3 / best_of_5)
    // Stop bot for this round
    if (this.bot) {
      this.bot.stop();
      this.bot = null;
    }

    // Increment winner's score
    const currentScore = room.scores.get(roundWinnerId) ?? 0;
    room.scores.set(roundWinnerId, currentScore + 1);

    const needed = roundsToWin(room.gameVariant);
    const winnerScore = room.scores.get(roundWinnerId) ?? 0;

    // Check if match is over
    if (winnerScore >= needed) {
      // Broadcast round result then finish
      this.broadcastRoundResult(roundWinnerId, true);
      this.finishGame(roundWinnerId, reason);
      return;
    }

    // Check if max rounds reached
    const roundsPlayed = room.currentRoundIndex + 1;
    const max = maxRounds(room.gameVariant);
    if (roundsPlayed >= max) {
      // All rounds played, find overall winner by score
      const players = [...room.scores.entries()];
      players.sort((a, b) => b[1] - a[1]);
      const overallWinner = players[0][1] > players[1][1] ? players[0][0] : null;
      this.broadcastRoundResult(roundWinnerId, true);
      this.finishGame(overallWinner, overallWinner ? "closest" : "timeout");
      return;
    }

    // Not over — broadcast round result and start next round
    this.broadcastRoundResult(roundWinnerId, false);

    // Advance to next round
    room.currentRoundIndex++;

    // Reset player attempts for next round
    for (const [, p] of room.players) {
      p.attempts = [];
    }

    // Start next round after a brief delay
    setTimeout(() => {
      if (room.phase !== "playing") return;
      // Reset inactivity for new round
      this.resetInactivityTimer();
      // Broadcast new game_start for next round (clients will reset UI)
      this.broadcast({
        type: "game_start",
        gameVariant: room.gameVariant,
        currentRound: room.currentRoundIndex + 1,
        totalRounds: maxRounds(room.gameVariant),
        scores: this.scoresToObj(),
      });
      // Send room state so clients get the new challenge
      for (const [id] of room.players) {
        this.sendRoomState(id);
      }
      // Start bot for new round
      this.startBotForCurrentRound();
    }, 2000);
  }

  private broadcastRoundResult(roundWinnerId: string | null, isMatchOver: boolean) {
    const room = this.room!;
    const nextChallenge = !isMatchOver
      ? this.getChallengeDisplay(room.currentRoundIndex + 1)
      : undefined;

    this.broadcast({
      type: "round_result",
      roundNumber: room.currentRoundIndex + 1,
      roundWinner: roundWinnerId,
      scores: this.scoresToObj(),
      isMatchOver,
      nextChallenge,
    });
  }

  // ── Picture Match Handling ──

  private sendPictureMatchRound() {
    const room = this.room!;
    const roundData = room.pictureMatchRounds[room.currentRoundIndex];
    if (!roundData) return;

    room.pictureMatchAnswers.clear();

    const options: PictureMatchOption[] = roundData.options.map((c) => ({
      itemName: c.itemName,
      imageUrl: c.imageUrl,
    }));

    // The price is from the correct option
    const price = roundData.options[roundData.correctIndex].targetPrice;

    this.broadcast({
      type: "picture_match_round",
      roundNumber: room.currentRoundIndex + 1,
      totalRounds: PICTURE_MATCH_ROUNDS,
      price,
      options,
      scores: this.scoresToObj(),
    });

    // Bot answers for picture match
    const botEntry = [...room.players.entries()].find(([, p]) => p.isBot);
    if (botEntry) {
      const isRanked = room.roomType === "ranked";
      const delay = 2000 + Math.random() * 3000;
      setTimeout(() => {
        if (room.phase !== "playing") return;
        // Bot picks: correct with some probability, else random
        const correctChance = isRanked ? 0.8 : 0.6;
        let answer: number;
        if (Math.random() < correctChance) {
          answer = roundData.correctIndex;
        } else {
          // Pick a random wrong answer
          const wrongOptions = [0, 1, 2, 3].filter((i) => i !== roundData.correctIndex);
          answer = wrongOptions[Math.floor(Math.random() * wrongOptions.length)];
        }
        this.processPictureMatchAnswer(botEntry[0], answer);
      }, delay);
    }
  }

  private handlePictureMatchAnswer(ws: WebSocket, chosenIndex: number) {
    const room = this.room!;
    if (room.phase !== "playing" || room.gameVariant !== "picture_match") {
      this.sendTo(ws, { type: "error", message: "Invalid action" });
      return;
    }

    const entry = [...room.players.entries()].find(([, p]) => p.ws === ws);
    if (!entry) {
      this.sendTo(ws, { type: "error", message: "Not a player" });
      return;
    }

    // Validate index
    if (chosenIndex < 0 || chosenIndex >= PICTURE_MATCH_OPTIONS) {
      this.sendTo(ws, { type: "error", message: "Invalid choice" });
      return;
    }

    // Check if already answered this round
    if (room.pictureMatchAnswers.has(entry[0])) {
      this.sendTo(ws, { type: "error", message: "Already answered" });
      return;
    }

    this.processPictureMatchAnswer(entry[0], chosenIndex);
  }

  private processPictureMatchAnswer(playerId: string, chosenIndex: number) {
    const room = this.room!;

    // Reset inactivity on player action
    const player = room.players.get(playerId);
    if (player && !player.isBot) this.resetInactivityTimer();

    room.pictureMatchAnswers.set(playerId, chosenIndex);

    // Check if both players have answered
    if (room.pictureMatchAnswers.size < room.players.size) return;

    // Both answered — resolve round
    const roundData = room.pictureMatchRounds[room.currentRoundIndex];
    const correctIndex = roundData.correctIndex;

    const playerAnswers: Record<string, number> = {};
    const playerCorrect: Record<string, boolean> = {};

    for (const [id, answer] of room.pictureMatchAnswers) {
      playerAnswers[id] = answer;
      const isCorrect = answer === correctIndex;
      playerCorrect[id] = isCorrect;
      if (isCorrect) {
        room.scores.set(id, (room.scores.get(id) ?? 0) + 1);
      }
    }

    // Broadcast result
    this.broadcast({
      type: "picture_match_result",
      correctIndex,
      playerAnswers,
      playerCorrect,
      scores: this.scoresToObj(),
    });

    // Check if all rounds done
    const roundsPlayed = room.currentRoundIndex + 1;
    if (roundsPlayed >= PICTURE_MATCH_ROUNDS) {
      // Determine winner by score
      const players = [...room.scores.entries()];
      players.sort((a, b) => b[1] - a[1]);
      const winner = players[0][1] > players[1][1] ? players[0][0] : null;

      setTimeout(() => {
        this.finishGame(winner, winner ? "correct" : "timeout");
      }, 2000);
      return;
    }

    // Next round after delay
    room.currentRoundIndex++;
    setTimeout(() => {
      if (room.phase !== "playing") return;
      this.sendPictureMatchRound();
    }, 2500);
  }

  // ── Higher/Lower Handling ──

  private sendHigherLowerRound() {
    const room = this.room!;
    const idx = room.currentRoundIndex;
    const knownItem = room.challenges[idx];
    const unknownItem = room.challenges[idx + 1];
    if (!knownItem || !unknownItem) return;

    room.higherLowerAnswers.clear();

    this.broadcast({
      type: "higher_lower_round",
      roundNumber: idx + 1,
      totalRounds: HIGHER_LOWER_ROUNDS,
      knownItem: { itemName: knownItem.itemName, imageUrl: knownItem.imageUrl, price: knownItem.targetPrice },
      unknownItem: { itemName: unknownItem.itemName, imageUrl: unknownItem.imageUrl },
      scores: this.scoresToObj(),
    });

    // Bot answers
    const botEntry = [...room.players.entries()].find(([, p]) => p.isBot);
    if (botEntry) {
      const delay = 1500 + Math.random() * 2500;
      setTimeout(() => {
        if (room.phase !== "playing") return;
        const isRanked = room.roomType === "ranked";
        const correctChance = isRanked ? 0.75 : 0.6;
        const isHigher = unknownItem.targetPrice >= knownItem.targetPrice;
        const correct = Math.random() < correctChance;
        const answer = correct ? (isHigher ? "higher" : "lower") : (isHigher ? "lower" : "higher");
        this.processHigherLowerAnswer(botEntry[0], answer as "higher" | "lower");
      }, delay);
    }
  }

  private handleHigherLowerAnswer(ws: WebSocket, answer: "higher" | "lower") {
    const room = this.room!;
    if (room.phase !== "playing" || room.gameVariant !== "higher_lower") return;

    const entry = [...room.players.entries()].find(([, p]) => p.ws === ws);
    if (!entry) return;
    if (room.higherLowerAnswers.has(entry[0])) return;

    this.processHigherLowerAnswer(entry[0], answer);
  }

  private processHigherLowerAnswer(playerId: string, answer: "higher" | "lower") {
    const room = this.room!;
    const player = room.players.get(playerId);
    if (player && !player.isBot) this.resetInactivityTimer();

    room.higherLowerAnswers.set(playerId, answer);
    if (room.higherLowerAnswers.size < room.players.size) return;

    // Both answered
    const idx = room.currentRoundIndex;
    const knownItem = room.challenges[idx];
    const unknownItem = room.challenges[idx + 1];
    const isHigher = unknownItem.targetPrice >= knownItem.targetPrice;
    const correctAnswer: "higher" | "lower" = isHigher ? "higher" : "lower";

    const playerAnswers: Record<string, "higher" | "lower"> = {};
    const playerCorrect: Record<string, boolean> = {};

    for (const [id, ans] of room.higherLowerAnswers) {
      playerAnswers[id] = ans;
      const correct = ans === correctAnswer;
      playerCorrect[id] = correct;
      if (correct) {
        room.scores.set(id, (room.scores.get(id) ?? 0) + 1);
      }
    }

    this.broadcast({
      type: "higher_lower_result",
      correctAnswer,
      unknownPrice: unknownItem.targetPrice,
      playerAnswers,
      playerCorrect,
      scores: this.scoresToObj(),
    });

    const roundsPlayed = room.currentRoundIndex + 1;
    if (roundsPlayed >= HIGHER_LOWER_ROUNDS) {
      const players = [...room.scores.entries()];
      players.sort((a, b) => b[1] - a[1]);
      const winner = players[0][1] > players[1][1] ? players[0][0] : null;
      setTimeout(() => {
        this.finishGame(winner, winner ? "correct" : "timeout");
      }, 2000);
      return;
    }

    room.currentRoundIndex++;
    setTimeout(() => {
      if (room.phase !== "playing") return;
      this.sendHigherLowerRound();
    }, 2500);
  }

  // ── Drag Sort Handling ──

  private sendDragSortRound() {
    const room = this.room!;
    room.dragSortAnswers.clear();

    const items = room.challenges.map((c) => ({
      challengeId: c.challengeId,
      itemName: c.itemName,
      imageUrl: c.imageUrl,
    }));

    this.broadcast({
      type: "drag_sort_round",
      roundNumber: 1,
      totalRounds: 1,
      threshold: room.dragSortThreshold,
      items,
      scores: this.scoresToObj(),
    });

    // Bot answers
    const botEntry = [...room.players.entries()].find(([, p]) => p.isBot);
    if (botEntry) {
      const delay = 3000 + Math.random() * 4000;
      setTimeout(() => {
        if (room.phase !== "playing") return;
        const isRanked = room.roomType === "ranked";
        const correctChance = isRanked ? 0.8 : 0.65;
        const placements: Record<number, "below" | "above"> = {};
        for (const c of room.challenges) {
          const isBelow = c.targetPrice < room.dragSortThreshold;
          const correct = Math.random() < correctChance;
          placements[c.challengeId] = correct
            ? (isBelow ? "below" : "above")
            : (isBelow ? "above" : "below");
        }
        this.processDragSortAnswer(botEntry[0], placements);
      }, delay);
    }
  }

  private handleDragSortAnswer(ws: WebSocket, placements: Record<number, "below" | "above">) {
    const room = this.room!;
    if (room.phase !== "playing" || room.gameVariant !== "drag_sort") return;

    const entry = [...room.players.entries()].find(([, p]) => p.ws === ws);
    if (!entry) return;
    if (room.dragSortAnswers.has(entry[0])) return;

    this.processDragSortAnswer(entry[0], placements);
  }

  private processDragSortAnswer(playerId: string, placements: Record<number, "below" | "above">) {
    const room = this.room!;
    const player = room.players.get(playerId);
    if (player && !player.isBot) this.resetInactivityTimer();

    room.dragSortAnswers.set(playerId, placements);
    if (room.dragSortAnswers.size < room.players.size) return;

    // Both answered
    const correctPlacements: Record<number, "below" | "above"> = {};
    const prices: Record<number, number> = {};
    for (const c of room.challenges) {
      correctPlacements[c.challengeId] = c.targetPrice < room.dragSortThreshold ? "below" : "above";
      prices[c.challengeId] = c.targetPrice;
    }

    const playerScoresRound: Record<string, number> = {};
    for (const [id, pls] of room.dragSortAnswers) {
      let correct = 0;
      for (const c of room.challenges) {
        if (pls[c.challengeId] === correctPlacements[c.challengeId]) correct++;
      }
      playerScoresRound[id] = correct;
      room.scores.set(id, (room.scores.get(id) ?? 0) + correct);
    }

    this.broadcast({
      type: "drag_sort_result",
      correctPlacements,
      playerScores: playerScoresRound,
      prices,
      scores: this.scoresToObj(),
    });

    // Determine winner
    const entries = [...room.scores.entries()];
    entries.sort((a, b) => b[1] - a[1]);
    const winner = entries[0][1] > entries[1][1] ? entries[0][0] : null;

    setTimeout(() => {
      this.finishGame(winner, winner ? "correct" : "timeout");
    }, 3000);
  }

  // ── Cart Builder Handling ──

  private sendCartBuilderRound() {
    const room = this.room!;
    room.cartBuilderAnswers.clear();

    const items = room.challenges.map((c) => ({
      challengeId: c.challengeId,
      itemName: c.itemName,
      imageUrl: c.imageUrl,
    }));

    this.broadcast({
      type: "cart_builder_round",
      target: room.cartBuilderTarget,
      items,
      timeLimit: CART_BUILDER_TIME_LIMIT,
      scores: this.scoresToObj(),
    });

    // Auto-submit timer
    room.cartBuilderTimer = setTimeout(() => {
      // Auto-submit for anyone who hasn't submitted
      for (const [id] of room.players) {
        if (!room.cartBuilderAnswers.has(id)) {
          room.cartBuilderAnswers.set(id, []);
        }
      }
      this.resolveCartBuilder();
    }, (CART_BUILDER_TIME_LIMIT + 2) * 1000);

    // Bot answers
    const botEntry = [...room.players.entries()].find(([, p]) => p.isBot);
    if (botEntry) {
      const delay = 5000 + Math.random() * 10000;
      setTimeout(() => {
        if (room.phase !== "playing") return;
        if (room.cartBuilderAnswers.has(botEntry[0])) return;
        // Bot picks random items trying to get close to target
        const shuffled = [...room.challenges].sort(() => Math.random() - 0.5);
        const selected: number[] = [];
        let total = 0;
        for (const c of shuffled) {
          if (total + c.targetPrice <= room.cartBuilderTarget * 1.1) {
            selected.push(c.challengeId);
            total += c.targetPrice;
          }
        }
        this.processCartBuilderAnswer(botEntry[0], selected);
      }, delay);
    }
  }

  private handleCartBuilderAnswer(ws: WebSocket, selectedIds: number[]) {
    const room = this.room!;
    if (room.phase !== "playing" || room.gameVariant !== "cart_builder") return;

    const entry = [...room.players.entries()].find(([, p]) => p.ws === ws);
    if (!entry) return;
    if (room.cartBuilderAnswers.has(entry[0])) return;

    this.processCartBuilderAnswer(entry[0], selectedIds);
  }

  private processCartBuilderAnswer(playerId: string, selectedIds: number[]) {
    const room = this.room!;
    const player = room.players.get(playerId);
    if (player && !player.isBot) this.resetInactivityTimer();

    room.cartBuilderAnswers.set(playerId, selectedIds);
    if (room.cartBuilderAnswers.size < room.players.size) return;

    this.resolveCartBuilder();
  }

  private resolveCartBuilder() {
    const room = this.room!;
    if (room.cartBuilderTimer) {
      clearTimeout(room.cartBuilderTimer);
      room.cartBuilderTimer = null;
    }

    const prices: Record<number, number> = {};
    for (const c of room.challenges) {
      prices[c.challengeId] = c.targetPrice;
    }

    const playerTotals: Record<string, number> = {};
    const playerItems: Record<string, number[]> = {};

    let bestId: string | null = null;
    let bestDiff = Infinity;

    for (const [id, selectedIds] of room.cartBuilderAnswers) {
      const total = selectedIds.reduce((sum, cid) => sum + (prices[cid] ?? 0), 0);
      playerTotals[id] = Math.round(total * 100) / 100;
      playerItems[id] = selectedIds;

      // Closest without going over wins; if both over, closest wins
      const diff = total - room.cartBuilderTarget;
      const score = diff <= 0 ? Math.abs(diff) : diff + 1000; // Penalize going over
      if (score < bestDiff) {
        bestDiff = score;
        bestId = id;
      }
    }

    this.broadcast({
      type: "cart_builder_result",
      target: room.cartBuilderTarget,
      playerTotals,
      playerItems,
      prices,
      winner: bestId,
      scores: this.scoresToObj(),
    });

    setTimeout(() => {
      this.finishGame(bestId, bestId ? "closest" : "timeout");
    }, 3000);
  }

  // ── Finish Game ──

  private async finishGame(winnerId: string | null, reason: WinReason) {
    const room = this.room!;
    if (room.phase === "finished") return;

    room.phase = "finished";
    room.winner = winnerId;
    room.winReason = reason;

    this.clearInactivityTimer();

    if (this.bot) {
      this.bot.stop();
      this.bot = null;
    }

    const players = [...room.players.entries()];
    const durationMs = room.startedAt ? Date.now() - room.startedAt : 0;

    // ── Persist match result to D1 ──
    try {
      const p1 = players[0];
      const p2 = players[1];
      if (p1 && p2) {
        const closestPct = (attempts: GuessResultData[]) =>
          attempts.length > 0
            ? Math.min(...attempts.map((a) => Math.abs(a.deltaPct)))
            : null;

        await this.env.DB.prepare(
          `INSERT INTO match_history (
            room_id, room_type, challenge_id,
            player1_id, player1_name, player1_attempts, player1_closest_pct,
            player2_id, player2_name, player2_is_bot, player2_attempts, player2_closest_pct,
            winner_id, win_reason, duration_ms
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
          .bind(
            room.roomId,
            room.roomType,
            room.challenges[0]?.challengeId ?? 0,
            p1[0],
            p1[1].displayName,
            p1[1].attempts.length,
            closestPct(p1[1].attempts),
            p2[0],
            p2[1].displayName,
            p2[1].isBot ? 1 : 0,
            p2[1].attempts.length,
            closestPct(p2[1].attempts),
            winnerId,
            reason,
            durationMs,
          )
          .run();
      }
    } catch (err) {
      console.error("Failed to persist match:", err);
    }

    // ── Calculate rating changes for ranked mode ──
    const ratingChanges = new Map<
      string,
      { delta: number; newRating: number; newTier: string; promoted: boolean }
    >();

    if (room.roomType === "ranked") {
      try {
        for (const [id, p] of players) {
          if (p.isBot || !p.isAuthenticated) continue;

          const opponent = players.find(([oid]) => oid !== id);
          if (!opponent) continue;

          const [, opState] = opponent;
          const didWin = winnerId === id;

          if (winnerId === null) continue;

          const row = await this.env.DB.prepare(
            `SELECT rating_points, tier FROM users WHERE id = ?`,
          )
            .bind(id)
            .first();

          if (!row) continue;

          const myRating = Number(row.rating_points ?? 1000);
          const myTier = String(row.tier ?? "bronze");

          let opponentRating = 1000;
          if (!opState.isBot && opState.isAuthenticated) {
            const opRow = await this.env.DB.prepare(
              `SELECT rating_points FROM users WHERE id = ?`,
            )
              .bind(opponent[0])
              .first();
            if (opRow) opponentRating = Number(opRow.rating_points ?? 1000);
          }

          // For multi-round, use total attempts across all rounds
          const totalAttempts = p.attempts.length;

          const result = calculateRatingChange(
            myRating,
            myTier,
            opponentRating,
            opState.isBot,
            didWin,
            durationMs,
            totalAttempts,
          );

          ratingChanges.set(id, result);

          const winIncrement = didWin ? 1 : 0;
          const lossIncrement = didWin ? 0 : 1;
          await this.env.DB.prepare(
            `UPDATE users SET rating_points = ?, tier = ?, wins = wins + ?, losses = losses + ? WHERE id = ?`,
          )
            .bind(
              result.newRating,
              result.newTier,
              winIncrement,
              lossIncrement,
              id,
            )
            .run();
        }
      } catch (err) {
        console.error("Failed to update ratings:", err);
      }
    }

    // ── Send game_over to each player ──
    for (const [id, p] of players) {
      const opponent = players.find(([oid]) => oid !== id);
      const ratingInfo = ratingChanges.get(id);

      const currentChallenge = this.getCurrentChallenge();
      const targetPrice = currentChallenge?.targetPrice ?? room.challenges[0]?.targetPrice ?? 0;

      const gameOverMsg: ServerGameOver = {
        type: "game_over",
        gameVariant: room.gameVariant,
        winner: winnerId,
        winReason: reason,
        targetPrice,
        yourAttempts: p.attempts,
        opponentAttempts: opponent ? opponent[1].attempts : [],
        finalScores: this.scoresToObj(),
      };

      if (ratingInfo) {
        gameOverMsg.ratingChange = ratingInfo.delta;
        gameOverMsg.newRating = ratingInfo.newRating;
        gameOverMsg.newTier = ratingInfo.newTier;
        gameOverMsg.promoted = ratingInfo.promoted;
      }

      if (p.ws) {
        this.sendTo(p.ws, gameOverMsg);
      }
    }

    // Schedule room cleanup
    this.cleanupTimer = setTimeout(() => {
      for (const [, p] of room.players) {
        if (p.ws) {
          try {
            p.ws.close(1000, "Room expired");
          } catch {}
        }
      }
    }, ROOM_CLEANUP_MS);
  }

  // ── Room Timeout ──

  private handleRoomTimeout() {
    const room = this.room;
    if (!room || room.phase === "finished") return;

    if (room.phase === "waiting" || room.phase === "countdown" || room.phase === "playing") {
      if (this.botSpawnTimer) {
        clearTimeout(this.botSpawnTimer);
        this.botSpawnTimer = null;
      }
      if (this.countdownTimer) {
        clearTimeout(this.countdownTimer);
        this.countdownTimer = null;
      }
      if (this.bot) {
        this.bot.stop();
        this.bot = null;
      }

      this.finishGame(null, "timeout");
    }
  }

  // ── Rematch Handling ──

  private handleRematchRequest(ws: WebSocket) {
    const room = this.room;
    if (!room || room.phase !== "finished") {
      this.sendTo(ws, { type: "error", message: "Cannot rematch now" });
      return;
    }

    const entry = [...room.players.entries()].find(([, p]) => p.ws === ws);
    if (!entry) return;

    const [playerId] = entry;
    this.rematchRequests.add(playerId);

    // Notify opponent
    const opponent = [...room.players.entries()].find(([id]) => id !== playerId);
    if (opponent && opponent[1].ws) {
      this.sendTo(opponent[1].ws, {
        type: "rematch_requested",
        fromPlayerId: playerId,
      });
    }

    // Check if both requested
    if (this.rematchRequests.size >= 2) {
      this.createRematch();
    }
  }

  private async createRematch() {
    const room = this.room!;

    try {
      // Create new room with same variant and room type
      const newRoomId = crypto.randomUUID();
      const doId = this.env.GAME_ROOM.idFromName(newRoomId);
      const stub = this.env.GAME_ROOM.get(doId);

      // Fetch new challenges for the rematch
      const challengeCount = room.gameVariant === "picture_match"
        ? PICTURE_MATCH_ROUNDS * PICTURE_MATCH_OPTIONS
        : maxRounds(room.gameVariant);

      const { getRandomChallenges } = await import("./index");
      const challenges = await getRandomChallenges(this.env.DB, challengeCount);

      if (!challenges || challenges.length === 0) {
        this.broadcast({ type: "error", message: "No challenges for rematch" });
        return;
      }

      const initResp = await stub.fetch(
        new Request("https://internal/init", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            roomType: room.roomType,
            gameVariant: room.gameVariant,
            challenges,
          }),
        }),
      );

      if (!initResp.ok) {
        this.broadcast({ type: "error", message: "Failed to create rematch room" });
        return;
      }

      // Notify both players
      this.broadcast({
        type: "rematch_accepted",
        newRoomId,
      });
    } catch (err) {
      console.error("Rematch error:", err);
      this.broadcast({ type: "error", message: "Rematch failed" });
    }
  }

  // ── Disconnect Handling ──

  private handleDisconnect(ws: WebSocket) {
    const room = this.room;
    if (!room) return;

    const entry = [...room.players.entries()].find(([, p]) => p.ws === ws);
    if (!entry) return;

    const [playerId, player] = entry;
    player.connected = false;
    player.ws = null;

    if (room.phase === "waiting" || room.phase === "countdown") {
      room.players.delete(playerId);
      room.scores.delete(playerId);
      if (this.countdownTimer) {
        clearTimeout(this.countdownTimer);
        this.countdownTimer = null;
      }
    } else if (room.phase === "playing") {
      const timer = setTimeout(() => {
        if (!player.connected && room.phase === "playing") {
          const opponent = [...room.players.entries()].find(
            ([id]) => id !== playerId,
          );
          if (opponent) {
            const [, opState] = opponent;
            if (opState.ws) {
              this.sendTo(opState.ws, { type: "opponent_disconnected" });
            }
            this.finishGame(opponent[0], "opponent_disconnected");
          }
        }
        this.disconnectTimers.delete(playerId);
      }, DISCONNECT_GRACE_MS);

      this.disconnectTimers.set(playerId, timer);
    }
  }

  // ── Bot Spawning ──

  private spawnBot() {
    const room = this.room;
    if (!room || room.phase !== "waiting" || room.players.size >= 2) return;

    const botId = `bot-${crypto.randomUUID().slice(0, 8)}`;
    room.players.set(botId, {
      displayName: "בוט",
      isBot: true,
      isAuthenticated: false,
      connected: true,
      attempts: [],
      ws: null,
    });
    room.scores.set(botId, 0);

    this.onSecondPlayerJoined();
  }

  // ── State Sync ──

  private sendRoomState(playerId: string) {
    const room = this.room!;
    const player = room.players.get(playerId);
    if (!player?.ws) return;

    const opponent = [...room.players.entries()].find(
      ([id]) => id !== playerId,
    );

    const challenge = this.getCurrentChallenge();
    const challengeDisplay: ChallengeDisplay = challenge
      ? {
          itemName: challenge.itemName,
          description: challenge.description,
          imageUrl: challenge.imageUrl,
          unit: challenge.unit,
        }
      : {
          itemName: room.challenges[0]?.itemName ?? "",
          description: null,
          imageUrl: null,
          unit: null,
        };

    this.sendTo(player.ws, {
      type: "room_state",
      roomId: room.roomId,
      roomType: room.roomType,
      gameVariant: room.gameVariant,
      phase: room.phase,
      challenge: challengeDisplay,
      you: {
        playerId,
        attempts: player.attempts,
      },
      opponent: opponent
        ? {
            playerId: opponent[0],
            displayName: opponent[1].displayName,
            isBot: opponent[1].isBot,
            attemptCount: opponent[1].attempts.length,
            proximities: opponent[1].attempts.map((a) => a.proximity),
          }
        : null,
      winner: room.winner,
      winReason: room.winReason,
      targetPrice: room.phase === "finished" ? (challenge?.targetPrice ?? room.challenges[0]?.targetPrice ?? null) : null,
      currentRound: room.currentRoundIndex + 1,
      totalRounds: maxRounds(room.gameVariant),
      scores: this.scoresToObj(),
    });
  }

  // ── Helpers ──

  private getChallengeDisplay(index: number): ChallengeDisplay | undefined {
    const room = this.room!;
    const c = room.challenges[index];
    if (!c) return undefined;
    return {
      itemName: c.itemName,
      description: c.description,
      imageUrl: c.imageUrl,
      unit: c.unit,
    };
  }

  private scoresToObj(): Record<string, number> {
    const obj: Record<string, number> = {};
    if (this.room) {
      for (const [id, score] of this.room.scores) {
        obj[id] = score;
      }
    }
    return obj;
  }

  private sendTo(ws: WebSocket | null, msg: ServerMessage) {
    if (!ws) return;
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // WebSocket already closed
    }
  }

  private broadcast(msg: ServerMessage) {
    if (!this.room) return;
    for (const [, p] of this.room.players) {
      this.sendTo(p.ws, msg);
    }
  }
}

function roundToCents(value: number): number {
  return Math.round(value * 100) / 100;
}
