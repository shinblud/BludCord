// Accès aux modules internes de Discord (API REST, Flux, stores).
let req: any = null;

function getReq(): any {
    if (req) return req;
    const chunk = (window as any).webpackChunkdiscord_app;
    if (!chunk?.push) return null;
    try {
        chunk.push([[Symbol("bludcord")], {}, (r: any) => { req = r; }]);
        chunk.pop();
    } catch {}
    return req;
}

export function find(filter: (m: any) => boolean): any {
    const r = getReq();
    if (!r?.c) return null;
    for (const id in r.c) {
        const exp = r.c[id]?.exports;
        if (!exp || exp === window) continue;
        try {
            if (filter(exp)) return exp;
            if (typeof exp === "object") {
                for (const k in exp) {
                    const v = exp[k];
                    if (v && v !== window && typeof v === "object" && filter(v)) return v;
                }
            }
        } catch {}
    }
    return null;
}

const cache: Record<string, any> = {};
function lazy(key: string, filter: (m: any) => boolean) {
    if (cache[key]) return cache[key];
    const m = find(filter);
    if (m) cache[key] = m;
    return m;
}

const fn = (m: any, ...keys: string[]) => keys.every(k => typeof m?.[k] === "function");

// Si BludCord+ est chargé, on utilise ses modules Discord (fiables et à jour).
const common = (name: string) => {
    try { return (window as any).Vencord?.Webpack?.Common?.[name] ?? null; } catch { return null; }
};

export const Modules = {
    get RestAPI() {
        return common("RestAPI") ?? lazy("rest", m => typeof m === "object" && fn(m, "get", "post", "put", "del") && !("Request" in m) &&
            (typeof m.getAPIBaseURL === "function" || typeof m.patch === "function"));
    },
    get Flux() { return common("FluxDispatcher") ?? lazy("flux", m => fn(m, "dispatch", "subscribe", "unsubscribe") && !fn(m, "getName")); },
    get UserStore() { return common("UserStore") ?? lazy("user", m => fn(m, "getCurrentUser", "getUser")); }
};

export async function waitFor<T>(get: () => T | null | undefined, timeoutMs = 60_000): Promise<T> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        const v = get();
        if (v) return v;
        await new Promise(r => setTimeout(r, 500));
    }
    throw new Error("Module Discord introuvable");
}
