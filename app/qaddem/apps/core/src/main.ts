import "reflect-metadata";
import { Controller, Get, Module, ServiceUnavailableException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { Database } from "./database";
import { AuthModule, Public } from "./auth/auth.module";
import { DatabaseModule } from "./database.module";
import { ApplicationsModule } from "./applications/applications.module";
import { DocumentsModule } from "./documents/documents.module";
import { AiCoachModule } from "./ai-coach/ai-coach.module";
import { DiscoveryModule } from "./discovery/discovery.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { JobsModule } from "./jobs/jobs.module";
import type { HealthResponse } from "@qaddem/contracts";

@Public()
@Controller()
class HealthController {
  constructor(private readonly db: Database) {}

  @Get("readyz")
  async ready(): Promise<HealthResponse> {
    try {
      await this.db.$queryRaw`SELECT 1 FROM "Application" LIMIT 0`;
      return this.health();
    } catch {
      throw new ServiceUnavailableException();
    }
  }

  @Get("healthz")
  health(): HealthResponse {
    return { service: "core", status: "ok" };
  }
}

@Module({ controllers: [HealthController], imports: [DatabaseModule, AuthModule, JobsModule, NotificationsModule, DiscoveryModule, AiCoachModule, DocumentsModule, ApplicationsModule] })
export class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  app.use((_request: unknown, response: { setHeader(name: string, value: string): void }, next: () => void) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  await app.listen(3001, "0.0.0.0");
}

if (require.main === module) void bootstrap();
