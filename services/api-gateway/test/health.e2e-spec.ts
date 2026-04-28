import { AppController } from "../src/health.controller";

describe("HealthController (e2e)", () => {
  it("health endpoint contract", async () => {
    const controller = new AppController({
      snapshot: () => ({ requests_total: 0, errors_total: 0, uptime_seconds: 1 }),
    } as never);
    const response = controller.health();
    expect(response.status).toBe("ok");
  });
});
