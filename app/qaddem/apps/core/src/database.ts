import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

@Injectable()
export class Database extends PrismaClient implements OnModuleDestroy {
  constructor() {
    const adapter = new PrismaPg({
      host: "/var/run/postgresql",
      database: "qaddem",
      user: "qaddem_core",
      connectionTimeoutMillis: 1500,
    });
    super({ adapter });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
