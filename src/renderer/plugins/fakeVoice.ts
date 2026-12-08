// FakeDeafen / FakeCamera / FakeStream.
// Les patchs sont posés dès l'injection (avant que Discord ouvre la connexion) et
// ne font quelque chose que si le plugin correspondant est activé.
import type { Plugin } from "../core/plugins";
import { isEnabled } from "../core/storage";
import { toast } from "../core/ui";

const on = (id: string) => isEnabled(id, false);

// ---------- Faux casque/micro coupés (passerelle Discord, opcode 4 = état vocal) ----------
const origSend = WebSocket.prototype.send;
let gateway: WebSocket | null = null;
let lastVoiceState: any = null;

WebSocket.prototype.send = function (this: WebSocket, data: any) {
    try {
        if (typeof data === "string" && this.url?.includes("gateway")) {
            gateway = this;
            const o = JSON.parse(data);
            if (o?.op === 4 && o.d) {
                lastVoiceState = { ...o.d };
                if (on("FakeDeafen")) {
                    o.d.self_mute = true;
                    o.d.self_deaf = true;
                    data = JSON.stringify(o);
                }
            }
        }
    } catch {}
    return origSend.call(this, data);
};

function resendVoiceState() {
    if (gateway && gateway.readyState === WebSocket.OPEN && lastVoiceState?.channel_id) {
        gateway.send(JSON.stringify({ op: 4, d: lastVoiceState }));
        return true;
    }
    return false;
}

// ---------- Fausse caméra / faux partage d'écran (flux vidéo noir) ----------
function blackTrack(w: number, hgt: number): MediaStreamTrack {
    const c = document.createElement("canvas");
    c.width = w; c.height = hgt;
    const ctx = c.getContext("2d")!;
    const draw = () => { ctx.fillStyle = "#000"; ctx.fillRect(0, 0, w, hgt); };
    draw();
    const track = (c as any).captureStream(15).getVideoTracks()[0] as MediaStreamTrack;
    const iv = setInterval(draw, 200);
    const stop = track.stop.bind(track);
    track.stop = () => { clearInterval(iv); stop(); };
    track.addEventListener("ended", () => clearInterval(iv));
    return track;
}

// Patch au niveau du prototype : tout code qui appelle getUserMedia / getDisplayMedia
// (Discord, ou un plugin) passe forcément par ici.
const proto = (window as any).MediaDevices?.prototype;
if (proto) {
    const origGUM = proto.getUserMedia;
    const origGDM = proto.getDisplayMedia;
    const origEnum = proto.enumerateDevices;

    if (origGUM) proto.getUserMedia = async function (this: MediaDevices, c: any) {
        if (c?.video && on("FakeCamera")) {
            const tracks: MediaStreamTrack[] = [blackTrack(1280, 720)];
            if (c.audio) tracks.push(...(await origGUM.call(this, { audio: c.audio })).getAudioTracks());
            return new MediaStream(tracks);
        }
        return origGUM.call(this, c);
    };

    if (origGDM) proto.getDisplayMedia = async function (this: MediaDevices, c: any) {
        if (on("FakeStream")) return new MediaStream([blackTrack(1920, 1080)]);
        return origGDM.call(this, c);
    };

    // Ajoute une caméra virtuelle pour que Discord propose la caméra même sans webcam.
    if (origEnum) proto.enumerateDevices = async function (this: MediaDevices) {
        const list = await origEnum.call(this);
        if (!on("FakeCamera") || list.some((d: any) => d.kind === "videoinput")) return list;
        const fake = { deviceId: "bludcord-fake-camera", groupId: "bludcord", kind: "videoinput", label: "BludCord (caméra fictive)", toJSON() { return this; } };
        return [...list, fake];
    };
}

export const FakeDeafen: Plugin = {
    id: "FakeDeafen",
    name: "Faux casque coupé",
    description: "Les autres te voient micro et casque coupés, alors que tu entends tout. Tu restes audible si tu parles.",
    defaultEnabled: false,
    start() {
        if (!resendVoiceState()) toast("Faux casque coupé actif : il s'appliquera dès que tu rejoins un salon vocal.");
        else toast("Faux casque coupé appliqué.", "ok");
    },
    stop() { resendVoiceState(); }
};

export const FakeCamera: Plugin = {
    id: "FakeCamera",
    name: "Fausse caméra",
    description: "Quand tu actives la caméra en vocal, Discord diffuse une image noire : tu apparais « en cam » sans être filmé.",
    defaultEnabled: false,
    start() { toast("Fausse caméra active : la prochaine caméra lancée sera une image noire."); }
};

export const FakeStream: Plugin = {
    id: "FakeStream",
    name: "Faux partage d'écran",
    description: "Quand tu lances un partage d'écran, Discord diffuse une image noire au lieu de ton écran.",
    defaultEnabled: false,
    start() { toast("Faux partage d'écran actif."); }
};
