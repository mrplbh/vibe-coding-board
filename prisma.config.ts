import path from "node:path";
import { defineConfig } from "prisma/config";

// Prisma 명령은 .env.local을 자동으로 읽지 않으므로 여기서 불러온다.
try {
  process.loadEnvFile(".env.local");
} catch {
  // 파일이 없어도 prisma generate는 실행할 수 있다.
}

export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
});
