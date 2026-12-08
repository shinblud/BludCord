export interface BludNativeApi {
    translate(text: string, lang: string): Promise<{ text: string; source: string }>;
    getIntro(): Promise<boolean>;
    setIntro(v: boolean): Promise<boolean>;
    downloadVideo(url: string): Promise<{ folder: string }>;
    onVideoProgress(cb: (d: { text: string; pct?: number }) => void): () => void;
    saveEmojis(name: string, list: { id: string; name: string; animated: boolean }[]): Promise<{ folder: string; count: number }>;
    apiHeaders(): Promise<Record<string, string> | null>;
    checkUpdate(): Promise<{ current: string; available: boolean; version?: string; notes?: string; size?: number }>;
    installUpdate(): Promise<void>;
    onUpdateProgress(cb: (pct: number) => void): () => void;
    onUpdateMenu(cb: () => void): void;
    setBludCore(v: boolean): Promise<boolean>;
    bludcoreLoaded: boolean;
    reload(): void;
    setTitlebarColors(bg: string, fg: string): void;
    accountsList(): Promise<{ id: string; name: string; running: boolean; loggedIn: boolean }[]>;
    accountsAdd(): Promise<string>;
    accountsShow(id: string): Promise<void>;
    accountsRemove(id: string): Promise<void>;
    accountsSetOn(on: boolean): Promise<void>;
    onAccountsChanged(cb: () => void): () => void;
    logoUrl: string;
    listPlugins(): Promise<{ file: string; name: string; description: string; code: string }[]>;
    savePlugin(oldFile: string | null, name: string, description: string, code: string, ext?: string): Promise<string>;
    compilePlugin(code: string, file: string): { js: string } | { error: string };
    importDropped(): Promise<{ imported: string[]; errors: string[] }>;
    pickPlugins(mode: "folder" | "files"): Promise<{ imported: string[]; errors: string[]; canceled?: boolean }>;
    openPlugin(name: string): Promise<string>;
    deletePlugin(file: string): Promise<boolean>;
    openPluginsFolder(): Promise<string>;
    insertCss(css: string): Promise<string>;
    removeCss(key: string): Promise<void>;
    runUserPlugin(id: string, code: string, lineOffset?: number): Promise<{ ok: boolean; error?: string }>;
}

export const Native: BludNativeApi = (window as any).BludNative;
