// Stéréo : envoie le son en stéréo haute qualité (micro et son du partage d'écran/vidéo).
// - Négociation Opus en stéréo (stereo=1, sprop-stereo=1) avec un débit élevé.
// - Capture du micro en 2 canaux, sans traitements qui écrasent la stéréo.
// Patchs posés dès l'injection ; actifs uniquement quand le plugin est activé.
import type { Plugin } from "../core/plugins";
import { getData, isEnabled, setData } from "../core/storage";
import { h, toast } from "../core/ui";

const micOn = () => isEnabled("MicStereo", false);
// La négociation stéréo sert aux deux plugins.
const on = () => isEnabled("Stereo", false) || micOn();
//  : Opus 48 kHz, 2 canaux, débit choisi (510 kb/s = maximum d'Opus), sans FEC ni DTX.
const BITRATE_KEY = "MicStereo:bitrate";
const BITRATES = [128000, 256000, 510000];
const bitrateNow = () => { const b = Number(getData(BITRATE_KEY, 510000)); return BITRATES.includes(b) ? b : 510000; };
const MODE_KEY = "MicStereo:mode"; // "raw" = brut, "wide" = stéréo élargie
const modeNow = (): "raw" | "wide" => (getData(MODE_KEY, "raw") === "wide" ? "wide" : "raw");

export function stereoSdp(sdp: string): string {
    const opus = new Set<string>();
    for (const m of sdp.matchAll(/a=rtpmap:(\d+) opus\/48000/gi)) opus.add(m[1]);
    if (!opus.size) return sdp;
    return sdp.replace(/a=fmtp:(\d+) ([^\r\n]*)/g, (line, pt: string, params: string) => {
        if (!opus.has(pt)) return line;
        const kept = params.split(";").map(s => s.trim())
            .filter(s => s && !/^(stereo|sprop-stereo|maxaveragebitrate|maxplaybackrate|cbr|usedtx|useinbandfec)=/i.test(s));
        kept.push("stereo=1", "sprop-stereo=1", `maxaveragebitrate=${bitrateNow()}`, "maxplaybackrate=48000", "usedtx=0", "useinbandfec=0");
        return `a=fmtp:${pt} ${kept.join(";")}`;
    });
}

const PC = (window as any).RTCPeerConnection;
if (PC?.prototype) {
    const origLocal = PC.prototype.setLocalDescription;
    const origRemote = PC.prototype.setRemoteDescription;
    const munge = (d: any) => (on() && d?.sdp ? { type: d.type, sdp: stereoSdp(d.sdp) } : d);
    PC.prototype.setLocalDescription = function (this: any, d?: any, ...rest: any[]) {
        return origLocal.call(this, d ? munge(d) : d, ...rest);
    };
    PC.prototype.setRemoteDescription = function (this: any, d: any, ...rest: any[]) {
        const r = origRemote.call(this, munge(d), ...rest);
        if (on()) Promise.resolve(r).then(() => raiseSenders(this)).catch(() => {});
        return r;
    };
}

// Discord peut plafonner le débit d'envoi : on relève le plafond des pistes audio au débit choisi.
const Sender = (window as any).RTCRtpSender;
const origSetParams = Sender?.prototype?.setParameters;
if (origSetParams) {
    Sender.prototype.setParameters = function (this: RTCRtpSender, p: any, ...rest: any[]) {
        if (on() && this.track?.kind === "audio" && p?.encodings?.length)
            for (const e of p.encodings) e.maxBitrate = bitrateNow();
        return origSetParams.call(this, p, ...rest);
    };
}
function raiseSenders(pc: RTCPeerConnection) {
    for (const s of pc.getSenders?.() ?? []) {
        if (s.track?.kind !== "audio") continue;
        try {
            const p = s.getParameters();
            if (p.encodings?.length) s.setParameters(p).catch(() => {});
        } catch {}
    }
}

// Micro en 2 canaux, sans annulation d'écho / réduction de bruit / gain auto (qui forcent le mono).
const mdProto = (window as any).MediaDevices?.prototype;
if (mdProto?.getUserMedia) {
    const prevFn = mdProto.getUserMedia;
    mdProto.getUserMedia = function (this: MediaDevices, c: any) {
        const prev = (x: any) => prevFn.call(this, x);
        if (on() && c?.audio) {
            const base = typeof c.audio === "object" ? c.audio : {};
            c = {
                ...c,
                audio: { ...base, channelCount: { ideal: 2 }, sampleRate: { ideal: 48000 }, sampleSize: { ideal: 16 },
                echoCancellation: false, noiseSuppression: false, autoGainControl: false,
                // Anciens noms Chrome des mêmes traitements
                googEchoCancellation: false, googNoiseSuppression: false, googAutoGainControl: false, googHighpassFilter: false, googTypingNoiseDetection: false }
            };
        }
        // Mode brut : le micro part tel quel en 2 canaux, sans traitement ni effet.
        const wantsMic = micOn() && modeNow() === "wide" && !!c?.audio;
        const p = prev(c);
        return wantsMic ? p.then(widenMic) : p;
    };
}

// ---- Micro stéréo ----
// Micro déjà stéréo : il passe tel quel. Micro mono : pseudo-stéréo de Lauridsen
//   G = x + a·x(t-d)   D = x − a·x(t-d)
// La voix s'élargit sans partir d'un côté, et G + D = 2x : rien ne se perd pour qui écoute en mono.
const WIDTH_KEY = "MicStereo:width";
const DELAY_S = 0.013;
const widthNow = () => Math.max(0, Math.min(100, Number(getData(WIDTH_KEY, 55)))) / 100;
const live = new Set<{ amt: GainNode; inv: GainNode; ctx: AudioContext }>();
let lastMode = "";

async function widenMic(stream: MediaStream): Promise<MediaStream> {
    const track = stream.getAudioTracks()[0];
    if (!track) return stream;
    // Beaucoup de micros USB se déclarent « 2 canaux » mais envoient deux copies du même son :
    // on décide d'après le contenu réel (voir detectTrueStereo plus bas), pas d'après channelCount.
    try {
        const ctx = new AudioContext({ sampleRate: 48000, latencyHint: "interactive" });
        if (ctx.state === "suspended") await ctx.resume().catch(() => {});
        const src = ctx.createMediaStreamSource(new MediaStream([track]));
        const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = "explicit"; mono.channelInterpretation = "speakers";
        const delay = ctx.createDelay(0.05); delay.delayTime.value = DELAY_S;
        const amt = ctx.createGain(); amt.gain.value = widthNow();
        const inv = ctx.createGain(); inv.gain.value = -1;
        const sumL = ctx.createGain(), sumR = ctx.createGain();
        // Petite marge pour éviter la saturation quand les deux signaux s'additionnent.
        const trim = 1 / (1 + widthNow() * 0.5);
        sumL.gain.value = trim; sumR.gain.value = trim;
        const merge = ctx.createChannelMerger(2);
        const dest = ctx.createMediaStreamDestination(); dest.channelCount = 2; dest.channelCountMode = "explicit";
        src.connect(mono);
        mono.connect(sumL); mono.connect(sumR);
        mono.connect(delay); delay.connect(amt);
        amt.connect(sumL); amt.connect(inv); inv.connect(sumR);
        sumL.connect(merge, 0, 0); sumR.connect(merge, 0, 1);
        // Deux voies : élargie (par défaut) et stéréo native ; on bascule si le micro est vraiment stéréo.
        const wideGain = ctx.createGain(); wideGain.gain.value = 1;
        const nativeGain = ctx.createGain(); nativeGain.gain.value = 0;
        nativeGain.channelCount = 2; nativeGain.channelCountMode = "explicit"; nativeGain.channelInterpretation = "speakers";
        merge.connect(wideGain); wideGain.connect(dest);
        src.connect(nativeGain); nativeGain.connect(dest);
        lastMode = "Micro mono détecté : stéréo élargie active.";
        detectTrueStereo(ctx, src).then(isStereo => {
            if (!isStereo || ctx.state === "closed") return;
            wideGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
            nativeGain.gain.setTargetAtTime(1, ctx.currentTime, 0.05);
            lastMode = "Micro stéréo détecté : vraie stéréo envoyée telle quelle.";
        });
        const out = dest.stream.getAudioTracks()[0];
        const node = { amt, inv, ctx };
        live.add(node);
        // Couper le nouveau flux coupe aussi le vrai micro.
        const stopOut = out.stop.bind(out);
        out.stop = () => { stopOut(); track.stop(); live.delete(node); ctx.close().catch(() => {}); };
        track.addEventListener("ended", () => out.stop(), { once: true });
        // Discord lit parfois le nom du périphérique sur la piste.
        try { Object.defineProperty(out, "label", { get: () => track.label }); } catch {}
        return new MediaStream([out, ...stream.getVideoTracks()]);
    } catch (e) {
        console.error("[BludCord] Micro stéréo", e);
        lastMode = "Échec de l'élargissement : micro envoyé normalement.";
        return stream;
    }
}

// Écoute le micro quelques secondes : vrai stéréo si les canaux gauche et droit diffèrent nettement
// (côté / centre > 8 %) sur des passages où il y a du son.
async function detectTrueStereo(ctx: AudioContext, src: MediaStreamAudioSourceNode): Promise<boolean> {
    const split = ctx.createChannelSplitter(2);
    const aL = ctx.createAnalyser(), aR = ctx.createAnalyser();
    aL.fftSize = aR.fftSize = 2048;
    src.connect(split); split.connect(aL, 0); split.connect(aR, 1);
    const L = new Float32Array(2048), R = new Float32Array(2048);
    let side = 0, mid = 0, loud = 0;
    for (let i = 0; i < 40 && ctx.state !== "closed"; i++) {
        await new Promise(r => setTimeout(r, 100));
        aL.getFloatTimeDomainData(L); aR.getFloatTimeDomainData(R);
        let s = 0, m = 0;
        for (let k = 0; k < 2048; k++) { s += (L[k] - R[k]) ** 2; m += (L[k] + R[k]) ** 2; }
        if (m / 2048 < 1e-6) continue; // silence : rien à juger
        side += s; mid += m; loud++;
        if (loud >= 10) break;
    }
    try { src.disconnect(split); } catch {}
    return loud >= 5 && Math.sqrt(side / mid) > 0.08;
}

function setWidth(pct: number) {
    setData(WIDTH_KEY, pct);
    for (const n of live) n.amt.gain.setTargetAtTime(pct / 100, n.ctx.currentTime, 0.05);
}

export const Stereo: Plugin = {
    id: "Stereo",
    name: "Stéréo",
    description: "Envoie ton son en stéréo haute qualité (micro, son du partage d'écran et des vidéos). Désactive la réduction de bruit et l'annulation d'écho : utilise un casque.",
    warning: "S'applique au prochain salon vocal rejoint ou au prochain partage. Pense aussi à désactiver « Krisp » et le traitement du son dans les paramètres Voix de Discord.",
    defaultEnabled: false,
    start() { toast("Stéréo active : rejoins (ou rejoins à nouveau) un salon vocal pour l'appliquer."); }
};

export const MicStereo: Plugin = {
    id: "MicStereo",
    name: "Micro stéréo",
    description: "Ta voix part en vraie stéréo : micro brut en 2 canaux, 48 kHz, jusqu'à 510 kb/s, sans réduction de bruit, annulation d'écho ni gain auto. Option « Élargie » pour donner de l'espace à un micro mono. Réglages sous le plugin.",
    warning: "S'applique au prochain salon vocal rejoint. Sans traitement, ton micro capte tout (clavier, pièce) : utilise un casque. Désactive aussi « Krisp » et la réduction de bruit dans les paramètres Voix de Discord.",
    defaultEnabled: false,
    start() { toast("Micro stéréo actif : rejoins (ou rejoins à nouveau) un salon vocal pour l'appliquer."); },
    tool(root) {
        const select = (label: string, aria: string, options: [string, string][], current: string, onChange: (v: string) => void, hint: string) => {
            const sel = h("select", { "aria-label": aria, class: "bc-input" }) as HTMLSelectElement;
            for (const [v, t] of options) { const o = h("option", { value: v }, t) as HTMLOptionElement; if (v === current) o.selected = true; sel.append(o); }
            sel.addEventListener("change", () => onChange(sel.value));
            return h("div", { class: "bc-tool-row" },
                h("div", { style: "flex:1" }, h("div", { class: "bc-card-title" }, label), h("div", { class: "bc-card-desc" }, hint)),
                sel);
        };
        const status = h("div", { class: "bc-card-desc" }, "");
        const val = h("span", { class: "bc-muted" }, `${Math.round(widthNow() * 100)} %`);
        const slider = h("input", { type: "range", min: "0", max: "100", step: "5", value: String(Math.round(widthNow() * 100)), "aria-label": "Largeur de la stéréo du micro", style: "width:100%" }) as HTMLInputElement;
        slider.addEventListener("input", () => { setWidth(Number(slider.value)); val.textContent = `${slider.value} %`; });
        const widthBlock = h("div", {},
            h("div", { class: "bc-tool-row" },
                h("div", { style: "flex:1" },
                    h("div", { class: "bc-card-title" }, "Largeur (mode Élargie)"),
                    h("div", { class: "bc-card-desc" }, "0 % = voix normale, 100 % = très large. S'applique en direct.")),
                val),
            slider);
        const refresh = () => {
            const wide = modeNow() === "wide";
            widthBlock.style.display = wide ? "" : "none";
            status.textContent = wide ? (lastMode || "Rejoins un salon vocal pour voir le mode utilisé.")
                : "Mode brut : ton micro est envoyé tel quel. Un micro mono sonne identique à gauche et à droite.";
        };
        root.append(
            select("Mode", "Mode du micro stéréo",
                [["raw", "Brut (stéréo native)"], ["wide", "Élargie (micro mono)"]],
                modeNow(), v => { setData(MODE_KEY, v); refresh(); toast("Mode changé : rejoins à nouveau le salon vocal pour l'appliquer."); },
                "Brut : vraie stéréo du micro, aucun effet. Élargie : ajoute de l'espace à un micro mono."),
            select("Débit", "Débit audio envoyé",
                BITRATES.map(b => [String(b), `${b / 1000} kb/s`] as [string, string]),
                String(bitrateNow()), v => { setData(BITRATE_KEY, Number(v)); toast("Débit changé : rejoins à nouveau le salon vocal pour l'appliquer."); },
                "510 kb/s = qualité maximale."),
            status,
            widthBlock
        );
        refresh();
    }
};
