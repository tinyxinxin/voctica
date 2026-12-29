import { resolve } from "node:path";

export const config = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? "0.0.0.0",
  dataDir: resolve(process.env.DHS_DATA_DIR ?? "./data"),
  dbPath: resolve(process.env.DHS_DB_PATH ?? "./data/dhs.sqlite"),
  masterKey: process.env.DHS_MASTER_KEY ?? "dev-master-key-change-me-0123456789",
  adminUsername: process.env.DHS_ADMIN_USERNAME ?? "admin",
  adminPassword: process.env.DHS_ADMIN_PASSWORD ?? "admin12345",
  allowPrivateProviders: (process.env.DHS_ALLOW_PRIVATE_PROVIDERS ?? "true") !== "false",
  publicBaseUrl: process.env.DHS_PUBLIC_URL ?? "",
  webDist: resolve(process.env.DHS_WEB_DIST ?? "../web/dist"),
  isProd: process.env.NODE_ENV === "production"
};

export function mediaDir(): string {
  return resolve(config.dataDir, "media");
}

export function uploadsDir(): string {
  return resolve(config.dataDir, "uploads");
}
