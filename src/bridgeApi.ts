// T03: the Playgama Bridge as this game uses it, and nothing more. It was `any` (src/platform.ts,
// src/saveStore.ts); this names each module, call and field the game touches, so a typo or a call the
// Bridge does not have fails the type check instead of the player's session. Modules that a platform may
// leave out (analytics, device, payments, leaderboards, player) are optional and read with `?.`.
// Types only: nothing here is in the build.

/** What a state event hands the listener: a state name for ads, a flag for pause and audio. */
type Listener<T> = (value: T) => void;

export interface Bridge {
  initialize(): Promise<unknown>;
  EVENT_NAME: {
    PAUSE_STATE_CHANGED: string;
    AUDIO_STATE_CHANGED: string;
    INTERSTITIAL_STATE_CHANGED: string;
    REWARDED_STATE_CHANGED: string;
  };
  platform: {
    id: string;
    language?: string;
    isAudioEnabled?: boolean;
    /** Whether a link may lead out of the game (Playgama 1.2.6; src/legal.ts). */
    isExternalLinksAllowed?: boolean;
    /** The page's ?payload=, where a dare code arrives (src/challenge.ts). */
    payload?: unknown;
    on(event: string, fn: Listener<boolean>): void;
    sendMessage(msg: string, data?: Record<string, string>): void;
  };
  device?: { type?: string };
  /** §3.3.145: the platform's loading screen, 0-100, before game_ready. Missing on old Bridges. */
  setGameLoadingProgress?(percent: number): void;
  /** Not on every Bridge: the dare card falls back to the browser's clipboard (src/view/dareCard.ts). */
  clipboard?: { write?(text: string): Promise<unknown> };
  analytics?: { send(name: string, data: Record<string, string | number | boolean>): void };
  advertisement: {
    interstitialState?: string;
    isRewardedSupported?: boolean;
    on(event: string, fn: Listener<string>): void;
    /** Missing on old Bridges: called with `?.`. */
    off?(event: string, fn: Listener<string>): void;
    showInterstitial(placement: string): void;
    showRewarded(placement: string): void;
  };
  storage: {
    /** One value per key asked for. */
    get(keys: string[]): Promise<unknown[]>;
    set(keys: string[], values: string[]): Promise<void>;
    delete(keys: string[]): Promise<void>;
  };
  payments?: {
    isSupported?: boolean;
    getCatalog(): Promise<unknown[]>;
    purchase(id: string): Promise<unknown>;
    getPurchases(): Promise<unknown[]>;
    /** T13: a consumable, given in the game, is spent here; until it is it stays in `getPurchases`. */
    consumePurchase?(id: string): Promise<unknown>;
  };
  leaderboards?: {
    type?: string;
    setScore(board: string, score: number): Promise<unknown>;
    getEntries(board: string): Promise<unknown>;
    showNativePopup(board: string): Promise<unknown>;
  };
  player?: {
    id?: string | number | null;
    isAuthorizationSupported?: boolean;
    isAuthorized?: boolean;
    authorize(): Promise<unknown>;
  };
}
