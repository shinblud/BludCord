import { Native } from "./native";
import { Modules } from "./webpack";

export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

type Method = "get" | "post" | "put" | "patch" | "del";

// fetch d'origine, capturé avant que Discord ne charge.
const nativeFetch = window.fetch.bind(window);
const VERBS: Record<Method, string> = { get: "GET", post: "POST", put: "PUT", patch: "PATCH", del: "DELETE" };

// Module HTTP de Discord si disponible ; sinon requête faite depuis la page elle-même
// (même navigateur, même origine) avec exactement les en-têtes du client Discord.
async function rawOnce(method: Method, url: string, opts: Record<string, any>) {
    const R = Modules.RestAPI;
    if (R) return R[method]({ url, ...opts });

    if (!/^\/[A-Za-z0-9@/_\-.]*$/.test(url)) throw new Error("URL d'API invalide");
    const headers = await Native.apiHeaders();
    if (!headers?.Authorization) throw new Error("Discord n'a pas encore fait de requête : attends quelques secondes et réessaie");

    const u = new URL("/api/v9" + url, location.origin);
    for (const [k, v] of Object.entries(opts.query ?? {})) u.searchParams.set(k, String(v));
    const init: RequestInit = { method: VERBS[method], headers: { ...headers, "X-BludCord": "1" }, credentials: "include" };
    if (opts.body != null) {
        (init.headers as Record<string, string>)["Content-Type"] = "application/json";
        init.body = JSON.stringify(opts.body);
    }
    const res = await nativeFetch(u.toString(), init);
    const text = await res.text();
    let body: any = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    if (!res.ok && res.status !== 202) throw { status: res.status, body };
    return { status: res.status, ok: res.ok, body };
}

// Requête vers l'API Discord avec respect des limites de débit (429).
export async function apiRaw(method: Method, url: string, opts: Record<string, any> = {}): Promise<any> {
    for (let attempt = 0; attempt < 8; attempt++) {
        try {
            return await rawOnce(method, url, opts);
        } catch (e: any) {
            if (e?.status === 429) {
                const wait = (Number(e?.body?.retry_after) || 2) * 1000 + 300;
                await sleep(wait);
                continue;
            }
            throw e;
        }
    }
    throw new Error("Limite de débit Discord atteinte, réessaie plus tard");
}

export async function api(method: Method, url: string, opts: Record<string, any> = {}) {
    return (await apiRaw(method, url, opts))?.body;
}

export async function myId(): Promise<string> {
    const id = Modules.UserStore?.getCurrentUser?.()?.id;
    if (id) return id;
    return (await api("get", "/users/@me")).id;
}

export function currentLocation(): { guild: string; channel: string } | null {
    const m = location.pathname.match(/^\/channels\/(@me|\d+)\/(\d+)/);
    return m ? { guild: m[1], channel: m[2] } : null;
}

export function errMsg(e: any): string {
    return e?.body?.message || e?.message || String(e);
}
