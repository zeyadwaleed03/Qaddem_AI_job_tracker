import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: "postgresql://qaddem_migrator@localhost/qaddem?host=/var/run/postgresql",
  },
});
