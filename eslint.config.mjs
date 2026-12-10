import { defineConfig } from "eslint/config";
import next from "eslint-config-next";

export default defineConfig([
  {
    ignores: [
      ".next/**",
      "client/.next/**",
      "node_modules/**",
      "server/microservices/**",
      "server/infra/**",
    ],
  },
  {
    extends: [...next],
    settings: {
      next: {
        rootDir: "client/",
      },
    },
  },
]);
