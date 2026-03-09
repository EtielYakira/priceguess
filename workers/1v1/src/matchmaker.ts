import type { Env, ChallengeData } from "./index";
import { getRandomChallenges } from "./index";
import type { GameVariant, RoomType } from "./protocol";
import { PICTURE_MATCH_OPTIONS, PICTURE_MATCH_ROUNDS } from "./protocol";

interface QueueEntry {
  roomId: string;
  createdAt: number;
}

const QUEUE_EXPIRY_MS = 60_000; // Remove stale entries after 60s

export class Matchmaker implements DurableObject {
  // Keyed by "{roomType}_{variant}" e.g. "random_classic", "ranked_best_of_3"
  private queues: Map<string, QueueEntry[]> = new Map();

  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/match" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        roomType?: string;
        gameVariant?: string;
      };
      const roomType: RoomType =
        body.roomType === "ranked" ? "ranked" : "random";
      const variant = this.parseVariant(body.gameVariant);
      return this.handleMatch(roomType, variant);
    }

    return new Response("Not found", { status: 404 });
  }

  private parseVariant(raw?: string): GameVariant {
    const valid: GameVariant[] = ["classic", "best_of_3", "best_of_5", "picture_match"];
    if (raw && valid.includes(raw as GameVariant)) return raw as GameVariant;
    return "classic";
  }

  private getQueueKey(roomType: RoomType, variant: GameVariant): string {
    return `${roomType}_${variant}`;
  }

  private getQueue(key: string): QueueEntry[] {
    if (!this.queues.has(key)) {
      this.queues.set(key, []);
    }
    return this.queues.get(key)!;
  }

  private async handleMatch(roomType: RoomType, variant: GameVariant): Promise<Response> {
    const queueKey = this.getQueueKey(roomType, variant);
    const queue = this.getQueue(queueKey);

    // Prune expired entries
    const now = Date.now();
    const pruned = queue.filter((e) => now - e.createdAt < QUEUE_EXPIRY_MS);
    this.queues.set(queueKey, pruned);

    const activeQueue = this.queues.get(queueKey)!;

    if (activeQueue.length > 0) {
      const entry = activeQueue.shift()!;
      return Response.json({ roomId: entry.roomId });
    }

    // No waiting room - create a new one
    const challenges = await this.getChallengesForVariant(variant);
    if (!challenges || challenges.length === 0) {
      return new Response("No challenges available", { status: 503 });
    }

    const roomId = crypto.randomUUID();
    const doId = this.env.GAME_ROOM.idFromName(roomId);
    const stub = this.env.GAME_ROOM.get(doId);

    const initResp = await stub.fetch(
      new Request("https://internal/init", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ roomType, gameVariant: variant, challenges }),
      }),
    );

    if (!initResp.ok) {
      return new Response("Failed to create room", { status: 500 });
    }

    // Add to queue so the next person gets matched
    const newEntry: QueueEntry = { roomId, createdAt: Date.now() };
    this.getQueue(queueKey).push(newEntry);

    return Response.json({ roomId });
  }

  private async getChallengesForVariant(variant: GameVariant): Promise<ChallengeData[]> {
    switch (variant) {
      case "classic":
        return getRandomChallenges(this.env.DB, 1);
      case "best_of_3":
        return getRandomChallenges(this.env.DB, 3);
      case "best_of_5":
        return getRandomChallenges(this.env.DB, 5);
      case "picture_match":
        return getRandomChallenges(this.env.DB, PICTURE_MATCH_ROUNDS * PICTURE_MATCH_OPTIONS);
    }
  }
}
