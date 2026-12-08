import { FakeCamera, FakeDeafen, FakeStream } from "./plugins/fakeVoice";
import { MicStereo, Stereo } from "./plugins/stereo";
import "./core/bludcoreCompat";
import { Native } from "./core/native";
import { register, startEnabled } from "./core/plugins";
import { Modules } from "./core/webpack";
import { toast } from "./core/ui";
import { api } from "./core/api";
import { AntiGroupe } from "./plugins/antiGroup";
import { Cleaner } from "./plugins/cleaner";
import { EmojiExport, Intro, VideoDownloader } from "./plugins/media";
import { Translate } from "./plugins/translate";
import { UsernameInParens } from "./plugins/usernames";
import { MultiAccounts } from "./plugins/multiAccounts";
import { loadUserPlugins, makePluginApi } from "./core/userPlugins";
import { startTitlebar } from "./core/titlebar";
import { startFrenchify } from "./core/frenchify";
import { startSettingsTweaks } from "./core/settingsTweaks";
import { startUpdates } from "./core/updates";

register(
    Intro,
    Translate,
    UsernameInParens,
    AntiGroupe,
    FakeDeafen,
    FakeCamera,
    FakeStream,
    Stereo,
    MicStereo,
    Cleaner,
    VideoDownloader,
    EmojiExport,
    MultiAccounts
);

(window as any).BludCord = {
    version: "1.8.1",
    makePluginApi,
    get: (url: string) => api("get", url),
    modules: () => ({ rest: !!Modules.RestAPI, flux: !!Modules.Flux, users: !!Modules.UserStore })
};

function boot() {
    if (Native && !Native.bludcoreLoaded) Native.setBludCore(true).then(() => toast("Redémarre BludCord (Ctrl+R) pour afficher la page Plugins.", "info", 8000));
    startTitlebar();
    startFrenchify();
    startSettingsTweaks();
    startEnabled();
    loadUserPlugins();
    startUpdates();
    console.log("%c BludCord %c prêt", "background:#e8284a;color:#fff;font-weight:bold;border-radius:3px", "");
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
else boot();
