/**
 * A pretend video service for the contract: what Adminium asks of the real one (a signing key, an upload, where a film
 * stands), the upload address a browser sends the film to, and the signed word that a film is ready. Tests only.
 */
import { createHmac, generateKeyPairSync } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

const KEY = "avk_test_contract_key";
const SECRET = "whsec_test_contract_secret";

export interface FilmService {
  /** The environment an Adminium that uses it is booted with. */
  env: Record<string, string>;
  /** The films sent to it: the bytes, and whether a session or a key came with them. */
  sent: { assetId: string; bytes: string; credentials: boolean }[];
  /** Whether the account's hours are used up. */
  full: boolean;
  /** The film is ready to play: said to Adminium as the service says it. */
  ready(base: string, assetId: string, seconds: number): Promise<number>;
  close(): Promise<void>;
}

const bodyOf = async (req: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
};

export async function filmService(): Promise<FilmService> {
  let n = 0;
  let url = "";
  const assets = new Map<string, { id: string; status: string; playback_id: string; duration_s: number | null; passthrough: string | null; error: null }>();
  const server = createServer((req, res) => {
    void (async () => {
      const path = new URL(req.url ?? "/", "http://service").pathname;
      const body = await bodyOf(req);
      const answer = (status: number, value: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value));
      const upload = /^\/upload\/([^/]+)$/.exec(path)?.[1];
      if (req.method === "PUT" && upload !== undefined) {
        service.sent.push({ assetId: upload, bytes: body, credentials: req.headers.cookie !== undefined || req.headers.authorization !== undefined || req.headers["x-csrf-token"] !== undefined });
        return answer(200, {});
      }
      if (req.headers.authorization !== `Bearer ${KEY}`) return answer(401, { error: { code: "bad_key" } });
      if (req.method === "POST" && path === "/v1/signing-keys") {
        return answer(201, { id: `key_${String(++n)}`, private_key: generateKeyPairSync("ed25519").privateKey.export({ type: "pkcs8", format: "pem" }).toString() });
      }
      if (req.method === "POST" && path === "/v1/uploads") {
        if (service.full) return answer(402, { error: { code: "video_storage_full", message: "refused" } });
        const id = `ast_${String(++n)}`;
        const asset = { id, status: "waiting", playback_id: `pb${String(n).padStart(10, "0")}`, duration_s: null, passthrough: (JSON.parse(body) as { passthrough?: string }).passthrough ?? null, error: null };
        assets.set(id, asset);
        return answer(201, { upload: { id: `upl_${id}`, url: `${url}/upload/${id}`, method: "PUT", max_bytes: 2_000_000_000, expires_at: new Date(Date.now() + 3_600_000).toISOString() }, asset });
      }
      const asset = assets.get(/^\/v1\/assets\/([^/]+)$/.exec(path)?.[1] ?? "");
      if (asset !== undefined && req.method === "GET") return answer(200, { asset });
      return answer(req.method === "DELETE" || path === "/v1/revocations" ? 200 : 404, {});
    })();
  });
  const service: FilmService = {
    env: {},
    sent: [],
    full: false,
    ready: async (base, assetId, seconds) => {
      const asset = Object.assign(assets.get(assetId)!, { status: "ready", duration_s: seconds });
      const body = JSON.stringify({ id: `evt_${String(++n)}`, type: "asset.ready", created_at: new Date().toISOString(), data: asset });
      const at = String(Math.floor(Date.now() / 1000));
      const signature = createHmac("sha256", SECRET).update(`${at}.${body}`).digest("hex");
      return (await fetch(`${base}/api/v1/integrations/video/webhook`, { method: "POST", headers: { "content-type": "application/json", "adminium-video-signature": `t=${at},v1=${signature}` }, body })).status;
    },
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
  service.env = { E2E_VIDEO_URL: url, E2E_VIDEO_API_KEY: KEY, E2E_VIDEO_WEBHOOK_SECRET: SECRET };
  return service;
}
