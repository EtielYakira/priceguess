type MessageHandler = (data: any) => void;

const HEARTBEAT_INTERVAL_MS = 15_000;

export class GameWebSocket {
  private ws: WebSocket | null = null;
  private listeners = new Map<string, Set<MessageHandler>>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  connect(url: string): void {
    this.ws = new WebSocket(url);

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        // Silently handle pong (heartbeat response)
        if (data.type === "pong") return;
        const handlers = this.listeners.get(data.type);
        if (handlers) {
          for (const handler of handlers) handler(data);
        }
        // Also fire "*" wildcard listeners
        const wildcards = this.listeners.get("*");
        if (wildcards) {
          for (const handler of wildcards) handler(data);
        }
      } catch {
        // Ignore malformed messages
      }
    };

    this.ws.onclose = () => {
      this.stopHeartbeat();
      const handlers = this.listeners.get("_close");
      if (handlers) {
        for (const handler of handlers) handler({});
      }
    };

    this.ws.onerror = () => {
      this.stopHeartbeat();
      const handlers = this.listeners.get("_error");
      if (handlers) {
        for (const handler of handlers) handler({});
      }
    };

    this.ws.onopen = () => {
      this.startHeartbeat();
      const handlers = this.listeners.get("_open");
      if (handlers) {
        for (const handler of handlers) handler({});
      }
    };
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.send({ type: "ping" });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  send(msg: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  on(type: string, handler: MessageHandler): () => void {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, new Set());
    }
    this.listeners.get(type)!.add(handler);
    return () => {
      this.listeners.get(type)?.delete(handler);
    };
  }

  close(): void {
    this.stopHeartbeat();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.listeners.clear();
  }
}
