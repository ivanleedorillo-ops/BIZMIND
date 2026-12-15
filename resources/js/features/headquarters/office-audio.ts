export type MusicSettings = {
    enabled: boolean;
    volume: number;
};

const STORAGE_KEY = 'bizmind.hq.music';
const DEFAULT_SETTINGS: MusicSettings = {
    enabled: false,
    volume: 0.4,
};

export function loadMusicSettings(): MusicSettings {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS;
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return DEFAULT_SETTINGS;
        const parsed = JSON.parse(raw) as Partial<MusicSettings>;
        const volume =
            typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
                ? Math.max(0, Math.min(1, parsed.volume))
                : DEFAULT_SETTINGS.volume;
        return {
            enabled: Boolean(parsed.enabled),
            volume,
        };
    } catch {
        return DEFAULT_SETTINGS;
    }
}

export function saveMusicSettings(settings: MusicSettings): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
                enabled: Boolean(settings.enabled),
                volume: Math.max(0, Math.min(1, settings.volume)),
            }),
        );
    } catch {
        // Ignore storage quota or private-mode errors
    }
}

/**
 * Single-track background music controller for BIZMIND AI Headquarters.
 * Uses a single shared HTMLAudioElement instance so tab switches and re-renders
 * never duplicate playback, and handles browser autoplay policies cleanly.
 */
export class OfficeMusic {
    private audio: HTMLAudioElement | null = null;
    private settings: MusicSettings = DEFAULT_SETTINGS;
    private awaitingGesture = false;
    private activeOwners = 0;

    private readonly handleFirstGesture = () => {
        if (
            !this.awaitingGesture ||
            !this.settings.enabled ||
            this.activeOwners <= 0
        ) {
            this.detachGestureListeners();
            return;
        }
        this.awaitingGesture = false;
        this.detachGestureListeners();
        void this.tryPlay();
    };

    private ensureAudio(): HTMLAudioElement | null {
        if (typeof window === 'undefined' || typeof Audio === 'undefined') {
            return null;
        }
        if (this.audio) return this.audio;

        const audio = new Audio();
        audio.loop = true;
        audio.preload = 'auto';
        const supportsOgg =
            audio.canPlayType('audio/ogg; codecs="vorbis"') !== '';
        audio.src = supportsOgg
            ? '/audio/bizmind-office-theme.ogg'
            : '/audio/bizmind-office-theme.mp3';
        audio.volume = this.settings.volume;
        this.audio = audio;
        return audio;
    }

    private attachGestureListeners() {
        if (typeof window === 'undefined') return;
        window.addEventListener('pointerdown', this.handleFirstGesture, {
            passive: true,
        });
        window.addEventListener('keydown', this.handleFirstGesture, {
            passive: true,
        });
    }

    private detachGestureListeners() {
        if (typeof window === 'undefined') return;
        window.removeEventListener('pointerdown', this.handleFirstGesture);
        window.removeEventListener('keydown', this.handleFirstGesture);
    }

    private async tryPlay(): Promise<boolean> {
        const audio = this.ensureAudio();
        if (!audio) return false;
        audio.volume = Math.max(0, Math.min(1, this.settings.volume));
        if (!audio.paused) return true;
        try {
            await audio.play();
            this.awaitingGesture = false;
            this.detachGestureListeners();
            return true;
        } catch (err) {
            // Gracefully defer playback if blocked by browser autoplay policy
            const name = err instanceof DOMException ? err.name : '';
            if (name === 'NotAllowedError') {
                this.awaitingGesture = true;
                this.attachGestureListeners();
                return true;
            }
            return false;
        }
    }

    acquire(initial: MusicSettings): void {
        this.activeOwners++;
        this.settings = {
            enabled: Boolean(initial.enabled),
            volume: Math.max(0, Math.min(1, initial.volume)),
        };
        if (this.settings.enabled) {
            void this.tryPlay();
        } else if (this.audio && !this.audio.paused) {
            this.audio.pause();
        }
    }

    async apply(next: MusicSettings): Promise<boolean> {
        this.settings = {
            enabled: Boolean(next.enabled),
            volume: Math.max(0, Math.min(1, next.volume)),
        };
        saveMusicSettings(this.settings);
        if (this.audio) {
            this.audio.volume = this.settings.volume;
        }
        if (this.settings.enabled && this.activeOwners > 0) {
            return this.tryPlay();
        }
        this.awaitingGesture = false;
        this.detachGestureListeners();
        if (this.audio && !this.audio.paused) {
            this.audio.pause();
        }
        return true;
    }

    release(): void {
        this.activeOwners = Math.max(0, this.activeOwners - 1);
        if (this.activeOwners === 0) {
            this.awaitingGesture = false;
            this.detachGestureListeners();
            if (this.audio) {
                this.audio.pause();
                this.audio.currentTime = 0;
            }
        }
    }
}

let sharedMusic: OfficeMusic | null = null;
export function getOfficeMusic(): OfficeMusic {
    sharedMusic ??= new OfficeMusic();
    return sharedMusic;
}
