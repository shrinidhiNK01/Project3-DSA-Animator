import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from "@nestjs/websockets";
import { JwtService } from "@nestjs/jwt";
import Redis from "ioredis";
import { Server, Socket } from "socket.io";

@WebSocketGateway({
  namespace: "/ws/runtime",
  cors: { origin: "*" },
})
export class RuntimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;
  private readonly redisSub = new Redis(process.env.REDIS_URL || "redis://localhost:6379");

  constructor(private readonly jwt: JwtService) {}

  async handleConnection(client: Socket) {
    const token =
      (client.handshake.auth?.token as string | undefined) ||
      (client.handshake.headers.authorization as string | undefined)?.replace("Bearer ", "");
    if (!token) {
      client.disconnect();
      return;
    }
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; email: string }>(token);
      client.data.user = payload;
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect() {
    // no-op
  }

  @SubscribeMessage("subscribeRun")
  async subscribeRun(client: Socket, data: { runId: string }) {
    if (!data?.runId) return;
    const runEventsChannel = `run:${data.runId}:events`;
    const runStatusChannel = `run:${data.runId}:status`;
    await this.redisSub.subscribe(runEventsChannel, runStatusChannel);
    this.redisSub.on("message", (channel, message) => {
      if (channel === runEventsChannel) {
        client.emit("runEvent", JSON.parse(message));
      }
      if (channel === runStatusChannel) {
        client.emit("runStatus", JSON.parse(message));
      }
    });
  }
}
