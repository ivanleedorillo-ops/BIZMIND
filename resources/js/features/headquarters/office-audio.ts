export type OfficeSound = 'door' | 'assignment' | 'sip';
export type AudioLevels = {
    master: number;
    effects: number;
    ambience: number;
    enabled: boolean;
};

export class OfficeAudio {
    private readonly context = new AudioContext();
    private readonly master = this.context.createGain();
    private readonly ambience = this.context.createGain();
    private readonly effects = this.context.createGain();
    private readonly room = this.context.createBufferSource();

    constructor() {
        const context = this.context;
        const loop = context.createBuffer(
            1,
            context.sampleRate * 2,
            context.sampleRate,
        );
        const samples = loop.getChannelData(0);
        let lowPass = 0;
        for (let index = 0; index < samples.length; index++) {
            lowPass = lowPass * 0.995 + (Math.random() - 0.5) * 0.005;
            samples[index] =
                lowPass * Math.sin((Math.PI * index) / samples.length) ** 2;
        }
        this.room.buffer = loop;
        this.room.loop = true;
        this.master.gain.value = 0;
        this.room
            .connect(this.ambience)
            .connect(this.master)
            .connect(context.destination);
        this.effects.connect(this.master);
        this.room.start();
    }

    async enable() {
        await this.context.resume();
    }

    setLevels(levels: AudioLevels) {
        const now = this.context.currentTime;
        this.master.gain.setTargetAtTime(
            levels.enabled ? levels.master : 0,
            now,
            0.035,
        );
        this.effects.gain.setTargetAtTime(levels.effects * 0.085, now, 0.035);
        this.ambience.gain.setTargetAtTime(levels.ambience * 0.28, now, 0.035);
    }

    play(sound: OfficeSound) {
        if (
            this.context.state !== 'running' ||
            this.master.gain.value < 0.01 ||
            document.hidden
        )
            return;
        const time = this.context.currentTime;
        const tone = this.context.createOscillator();
        const envelope = this.context.createGain();
        tone.type = sound === 'door' ? 'triangle' : 'sine';
        tone.frequency.setValueAtTime(
            sound === 'door' ? 180 : sound === 'sip' ? 260 : 520,
            time,
        );
        tone.frequency.exponentialRampToValueAtTime(
            sound === 'door' ? 82 : sound === 'sip' ? 130 : 780,
            time + 0.09,
        );
        envelope.gain.setValueAtTime(0.001, time);
        envelope.gain.exponentialRampToValueAtTime(
            sound === 'door' ? 0.12 : sound === 'sip' ? 0.06 : 0.35,
            time + 0.025,
        );
        envelope.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
        tone.connect(envelope).connect(this.effects);
        tone.onended = () => {
            tone.disconnect();
            envelope.disconnect();
        };
        tone.start(time);
        tone.stop(time + 0.16);
    }

    close() {
        this.room.stop();
        void this.context.close().catch(() => {});
    }
}
