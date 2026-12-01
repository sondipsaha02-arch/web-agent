/**
 * AudioPlayer handles playing back 24kHz PCM16 raw audio chunks
 * received from the Gemini Live API with precise timing to prevent
 * gaps or overlaps. It also provides real-time amplitude analysis
 * for visual waveforms.
 */
export class AudioPlayer {
  private audioContext: AudioContext | null = null;
  private analyserNode: AnalyserNode | null = null;
  private masterGainNode: GainNode | null = null;
  private warmthShelfNode: BiquadFilterNode | null = null;
  private toneFilterNode: BiquadFilterNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private currentMood: string = "calm";
  private targetGainValue: number = 1.0;
  private nextStartTime: number = 0;
  private activeSources: Array<{ source: AudioBufferSourceNode; gen: number }> = [];
  private playbackGeneration: number = 0;
  private isPlaying: boolean = false;
  private fadeTimeout: any = null;
  private isMuted: boolean = false;
  private isDucked: boolean = false;
  private isSoftBackchannel: boolean = false;
  private duckRatio: number = 0.28;

  constructor() {}

  /**
   * Smoothly ducks or restores playback volume when user voice activity is detected.
   * Keeps Speaky talking softly in the background without cutting off.
   */
  public setDucked(ducked: boolean, ratio: number = 0.28): void {
    if (this.isMuted) return;
    this.duckRatio = ratio;
    if (this.isDucked === ducked) return;
    this.isDucked = ducked;
    if (!this.audioContext || !this.masterGainNode) return;

    const now = this.audioContext.currentTime;
    const targetGain = this.computeEffectiveGain();
    this.masterGainNode.gain.cancelScheduledValues(now);
    this.masterGainNode.gain.setValueAtTime(this.masterGainNode.gain.value, now);
    this.masterGainNode.gain.linearRampToValueAtTime(targetGain, now + (ducked ? 0.12 : 0.25));
    console.log(`🔉 AudioPlayer: Voice volume ducking -> ${ducked ? "DUCKED (soft background voice)" : "NORMAL (full voice)"}`);
  }

  private computeEffectiveGain(): number {
    let gain = this.targetGainValue;
    if (this.isSoftBackchannel) {
      gain *= 0.56;
    }
    if (this.isDucked) {
      gain = Math.max(0.08, gain * this.duckRatio);
    }
    return gain;
  }

  /**
   * Smoothly softens and warms brief listening backchannels ("হুমম...", "হুঁ...", "হ্যাঁ...")
   * so they sound gentle, unhurried, and genuinely attentive rather than sharp or loud.
   */
  public setSoftBackchannel(soft: boolean): void {
    if (this.isSoftBackchannel === soft) return;
    this.isSoftBackchannel = soft;
    if (!this.audioContext || !this.toneFilterNode || !this.masterGainNode) return;

    const now = this.audioContext.currentTime;
    if (soft) {
      if (this.warmthShelfNode) {
        this.warmthShelfNode.gain.setTargetAtTime(2.0, now, 0.035);
      }
      this.toneFilterNode.type = "lowpass";
      this.toneFilterNode.frequency.setTargetAtTime(2350, now, 0.035);
      this.toneFilterNode.Q.setTargetAtTime(0.65, now, 0.035);
      this.masterGainNode.gain.setTargetAtTime(this.computeEffectiveGain(), now, 0.035);
    } else {
      this.applyToneFilter(this.currentMood);
      if (this.isDucked) {
        this.masterGainNode.gain.setTargetAtTime(this.computeEffectiveGain(), now, 0.045);
      }
    }
  }

  public getIsDucked(): boolean {
    return this.isDucked;
  }

  /**
   * Toggles or sets whether Speaky's voice output is muted for silent text-only mode.
   */
  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (muted) {
      this.hardStop();
    }
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  /**
   * Initializes the Balanced Voice Engine Web Audio chain:
   * source -> warmthShelf (consistent warm body) -> toneFilter (subtle mood shaping) -> soft compressor -> masterGain -> analyser -> destination
   */
  private initContext(): void {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 24000, // Gemini Live output rate is strictly 24kHz
      });
      
      this.analyserNode = this.audioContext.createAnalyser();
      this.analyserNode.fftSize = 256;

      this.masterGainNode = this.audioContext.createGain();
      this.masterGainNode.gain.value = this.targetGainValue;

      // Consistent base vocal warmth across all emotional deliveries
      this.warmthShelfNode = this.audioContext.createBiquadFilter();
      this.warmthShelfNode.type = "lowshelf";
      this.warmthShelfNode.frequency.value = 220;
      this.warmthShelfNode.gain.value = 1.4;

      // Tone-aware subtle acoustic EQ (never distorts core voice identity)
      this.toneFilterNode = this.audioContext.createBiquadFilter();
      this.toneFilterNode.type = "lowpass";
      this.toneFilterNode.frequency.value = 7800;

      // Gentle dynamics glue so energetic phrases stay smooth & non-synthetic
      this.compressorNode = this.audioContext.createDynamicsCompressor();
      this.compressorNode.threshold.value = -16;
      this.compressorNode.knee.value = 18;
      this.compressorNode.ratio.value = 2.6;
      this.compressorNode.attack.value = 0.008;
      this.compressorNode.release.value = 0.16;

      this.warmthShelfNode.connect(this.toneFilterNode);
      this.toneFilterNode.connect(this.compressorNode);
      this.compressorNode.connect(this.masterGainNode);
      this.masterGainNode.connect(this.analyserNode);
      this.analyserNode.connect(this.audioContext.destination);

      // Apply initial mood profile
      this.applyToneFilter(this.currentMood);
    }

    if (this.audioContext.state === "suspended") {
      this.audioContext.resume();
    }
  }

  /**
   * Dynamically adjusts Speaky's balanced vocal delivery EQ & energy without changing core voice identity.
   * Rule: Same voice. Different moods. Natural expression.
   */
  public setMoodTone(mood: string): void {
    this.currentMood = mood;
    if (this.audioContext) {
      this.applyToneFilter(mood);
    }
  }

  private applyToneFilter(mood: string): void {
    if (!this.audioContext || !this.toneFilterNode || !this.masterGainNode) return;
    const now = this.audioContext.currentTime;
    const moodLower = (mood || "").toLowerCase();

    if (this.isSoftBackchannel) {
      if (this.warmthShelfNode) {
        this.warmthShelfNode.gain.setTargetAtTime(2.0, now, 0.04);
      }
      this.toneFilterNode.type = "lowpass";
      this.toneFilterNode.frequency.setTargetAtTime(2350, now, 0.04);
      this.toneFilterNode.Q.setTargetAtTime(0.65, now, 0.04);
      this.masterGainNode.gain.setTargetAtTime(this.computeEffectiveGain(), now, 0.04);
      return;
    }

    if (moodLower === "excited") {
      // Excited: energetic crispness with natural emphasis (bounded, never shrill)
      if (this.warmthShelfNode) this.warmthShelfNode.gain.setTargetAtTime(1.4, now, 0.08);
      this.toneFilterNode.type = "peaking";
      this.toneFilterNode.frequency.setTargetAtTime(3300, now, 0.08);
      this.toneFilterNode.Q.setTargetAtTime(1.15, now, 0.08);
      this.toneFilterNode.gain.setTargetAtTime(2.8, now, 0.08);
      this.targetGainValue = 1.08;
    } else if (["playful", "laughing"].includes(moodLower)) {
      // Playful: lively, witty, slightly mischievous clarity
      if (this.warmthShelfNode) this.warmthShelfNode.gain.setTargetAtTime(1.2, now, 0.08);
      this.toneFilterNode.type = "peaking";
      this.toneFilterNode.frequency.setTargetAtTime(3100, now, 0.08);
      this.toneFilterNode.Q.setTargetAtTime(1.1, now, 0.08);
      this.toneFilterNode.gain.setTargetAtTime(2.2, now, 0.08);
      this.targetGainValue = 1.04;
    } else if (moodLower === "happy") {
      // Happy: warm and enthusiastic
      if (this.warmthShelfNode) this.warmthShelfNode.gain.setTargetAtTime(1.8, now, 0.08);
      this.toneFilterNode.type = "peaking";
      this.toneFilterNode.frequency.setTargetAtTime(2900, now, 0.08);
      this.toneFilterNode.Q.setTargetAtTime(1.0, now, 0.08);
      this.toneFilterNode.gain.setTargetAtTime(2.0, now, 0.08);
      this.targetGainValue = 1.05;
    } else if (moodLower === "surprised") {
      // Surprised: crisp natural lift without exaggerating
      if (this.warmthShelfNode) this.warmthShelfNode.gain.setTargetAtTime(1.0, now, 0.08);
      this.toneFilterNode.type = "peaking";
      this.toneFilterNode.frequency.setTargetAtTime(3500, now, 0.08);
      this.toneFilterNode.Q.setTargetAtTime(1.05, now, 0.08);
      this.toneFilterNode.gain.setTargetAtTime(2.4, now, 0.08);
      this.targetGainValue = 1.05;
    } else if (["concerned", "supportive", "sad", "disappointed", "scolded", "baby_pout"].includes(moodLower)) {
      // Empathetic: gentle, soft, patient warmth
      if (this.warmthShelfNode) this.warmthShelfNode.gain.setTargetAtTime(2.2, now, 0.08);
      this.toneFilterNode.type = "lowpass";
      this.toneFilterNode.frequency.setTargetAtTime(2950, now, 0.08);
      this.toneFilterNode.Q.setTargetAtTime(0.65, now, 0.08);
      this.targetGainValue = 0.90;
    } else if (moodLower === "angry") {
      // Serious / Firm: calm, mature, grounded presence
      if (this.warmthShelfNode) this.warmthShelfNode.gain.setTargetAtTime(1.6, now, 0.08);
      this.toneFilterNode.type = "peaking";
      this.toneFilterNode.frequency.setTargetAtTime(2100, now, 0.08);
      this.toneFilterNode.Q.setTargetAtTime(0.9, now, 0.08);
      this.toneFilterNode.gain.setTargetAtTime(1.2, now, 0.08);
      this.targetGainValue = 1.01;
    } else if (["thinking", "curious", "confused"].includes(moodLower)) {
      // Curious / Professional Focus: expressive, clear, focused articulation
      if (this.warmthShelfNode) this.warmthShelfNode.gain.setTargetAtTime(1.2, now, 0.08);
      this.toneFilterNode.type = "peaking";
      this.toneFilterNode.frequency.setTargetAtTime(2500, now, 0.08);
      this.toneFilterNode.Q.setTargetAtTime(1.0, now, 0.08);
      this.toneFilterNode.gain.setTargetAtTime(1.8, now, 0.08);
      this.targetGainValue = 0.99;
    } else {
      // Casual / Calm Base Voice: warm, smooth, clear, relaxed natural texture
      if (this.warmthShelfNode) this.warmthShelfNode.gain.setTargetAtTime(1.4, now, 0.08);
      this.toneFilterNode.type = "lowpass";
      this.toneFilterNode.frequency.setTargetAtTime(7600, now, 0.08);
      this.toneFilterNode.Q.setTargetAtTime(0.7, now, 0.08);
      this.targetGainValue = 1.0;
    }

    this.masterGainNode.gain.setTargetAtTime(this.computeEffectiveGain(), now, 0.08);
  }

  /**
   * Schedules a raw PCM16 base64 chunk for gapless playback.
   */
  playChunk(base64Data: string): void {
    if (this.isMuted) return;
    this.initContext();
    if (!this.audioContext || !this.analyserNode || !this.masterGainNode || !this.toneFilterNode) return;

    if (this.audioContext.state === "suspended") {
      this.audioContext.resume().catch((err) => console.warn("Failed to resume AudioContext:", err));
    }

    const currentTime = this.audioContext.currentTime;
    const chunkGen = this.playbackGeneration;

    const isFreshStart = !this.isPlaying || this.nextStartTime <= 0;

    // Ensure master gain is cleanly restored ONLY when starting fresh or recovering from a cancelled fade
    if (!this.isPlaying || this.fadeTimeout) {
      if (this.fadeTimeout) {
        clearTimeout(this.fadeTimeout);
        this.fadeTimeout = null;
      }
      this.masterGainNode.gain.setTargetAtTime(this.computeEffectiveGain(), currentTime, 0.015);
    }

    // Convert Base64 back to Float32 sample data
    const float32Data = this.base64ToFloat32(base64Data);
    if (float32Data.length === 0) return;

    // Apply a silky 14ms linear fade-in on the first chunk of an utterance so soft cues & replies never pop
    if (isFreshStart) {
      const fadeSamples = Math.min(336, float32Data.length);
      for (let i = 0; i < fadeSamples; i++) {
        float32Data[i] *= i / fadeSamples;
      }
    }

    // Create an AudioBuffer
    const audioBuffer = this.audioContext.createBuffer(1, float32Data.length, 24000);
    audioBuffer.getChannelData(0).set(float32Data);

    const source = this.audioContext.createBufferSource();
    source.buffer = audioBuffer;
    
    // Route through warmthShelfNode -> toneFilterNode -> compressor -> masterGain -> analyzer
    source.connect(this.warmthShelfNode || this.toneFilterNode);

    // Smooth jitter cushion: 45ms on fresh utterance start, 24ms recovery if network packet arrives late
    if (isFreshStart) {
      this.nextStartTime = currentTime + 0.045;
    } else if (this.nextStartTime < currentTime + 0.004) {
      this.nextStartTime = currentTime + 0.024;
    }

    source.start(this.nextStartTime);
    const entry = { source, gen: chunkGen };
    this.activeSources.push(entry);
    this.isPlaying = true;

    // Clean up completed sources
    source.onended = () => {
      const idx = this.activeSources.indexOf(entry);
      if (idx !== -1) {
        this.activeSources.splice(idx, 1);
      }
      if (this.activeSources.length === 0) {
        this.isPlaying = false;
        this.nextStartTime = 0;
        if (this.isSoftBackchannel) {
          this.setSoftBackchannel(false);
        }
        if (this.isDucked) {
          this.setDucked(false);
        }
      }
    };

    // Advance scheduling pointer
    this.nextStartTime += audioBuffer.duration;
  }

  /**
   * Stops scheduled playback smoothly with a gentle volume fade-out when interrupted by the user.
   * @param fadeOutDurationMs Duration of the smooth soft fade-out in milliseconds (default 350ms).
   */
  stop(fadeOutDurationMs: number = 220): void {
    if (this.fadeTimeout) {
      clearTimeout(this.fadeTimeout);
      this.fadeTimeout = null;
    }

    const genToStop = this.playbackGeneration;
    this.playbackGeneration++;

    if (fadeOutDurationMs > 0 && this.masterGainNode && this.audioContext && this.isPlaying) {
      const currTime = this.audioContext.currentTime;
      const fadeSec = fadeOutDurationMs / 1000;
      this.masterGainNode.gain.cancelScheduledValues(currTime);
      this.masterGainNode.gain.setValueAtTime(this.masterGainNode.gain.value, currTime);
      this.masterGainNode.gain.linearRampToValueAtTime(0.001, currTime + fadeSec);

      this.fadeTimeout = setTimeout(() => {
        this.hardStopGeneration(genToStop);
      }, fadeOutDurationMs);
    } else {
      this.hardStopGeneration(genToStop);
    }
  }

  /**
   * Smoothly stops ongoing audio sources from prior turn and resets scheduling pointer
   * immediately without ever killing audio chunks queued for a newer turn generation.
   */
  public softInterruptAndReset(fadeMs: number = 65): void {
    const genToStop = this.playbackGeneration;
    this.playbackGeneration++;
    this.nextStartTime = 0;
    this.isDucked = false;

    if (!this.audioContext || !this.isPlaying) {
      this.hardStopGeneration(genToStop);
      return;
    }
    const currTime = this.audioContext.currentTime;
    if (this.masterGainNode && fadeMs > 0) {
      const fadeSec = fadeMs / 1000;
      this.masterGainNode.gain.cancelScheduledValues(currTime);
      this.masterGainNode.gain.setValueAtTime(this.masterGainNode.gain.value, currTime);
      this.masterGainNode.gain.linearRampToValueAtTime(0.001, currTime + fadeSec);
    }
    setTimeout(() => {
      this.hardStopGeneration(genToStop);
    }, fadeMs);
  }

  private hardStopGeneration(maxGenToStop: number): void {
    const remaining: Array<{ source: AudioBufferSourceNode; gen: number }> = [];
    for (const entry of this.activeSources) {
      if (entry.gen <= maxGenToStop) {
        try {
          entry.source.stop();
        } catch {}
      } else {
        remaining.push(entry);
      }
    }
    this.activeSources = remaining;
    if (remaining.length === 0) {
      this.nextStartTime = 0;
      this.isPlaying = false;
      this.isDucked = false;
      if (this.isSoftBackchannel) {
        this.isSoftBackchannel = false;
        this.applyToneFilter(this.currentMood);
      } else if (this.masterGainNode && this.audioContext) {
        const now = this.audioContext.currentTime;
        this.masterGainNode.gain.setTargetAtTime(this.targetGainValue, now, 0.015);
      }
    }
  }

  /**
   * Immediate hard stop of all active audio sources.
   */
  private hardStop(): void {
    if (this.fadeTimeout) {
      clearTimeout(this.fadeTimeout);
      this.fadeTimeout = null;
    }
    this.playbackGeneration++;
    this.activeSources.forEach((entry) => {
      try {
        entry.source.stop();
      } catch (err) {
        // Source already finished or not started
      }
    });
    this.activeSources = [];
    this.nextStartTime = 0;
    this.isPlaying = false;
    this.isDucked = false;
    if (this.masterGainNode && this.audioContext) {
      const currTime = this.audioContext.currentTime;
      this.masterGainNode.gain.cancelScheduledValues(currTime);
      this.masterGainNode.gain.setValueAtTime(this.targetGainValue, currTime);
    }
  }

  /**
   * Resumes audio context if suspended when tab becomes active or in background.
   */
  public resumeIfSuspended(): void {
    if (this.audioContext && this.audioContext.state === "suspended") {
      this.audioContext.resume().catch(() => {});
    }
  }

  /**
   * Returns current playing state.
   */
  getIsPlaying(): boolean {
    return this.isPlaying;
  }

  /**
   * Computes the real-time RMS volume of the playing voice.
   * Useful for syncing voice waveforms. Returns 0.0 to 1.0.
   */
  getVolume(): number {
    if (!this.analyserNode || !this.isPlaying) return 0;
    
    const bufferLength = this.analyserNode.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyserNode.getByteTimeDomainData(dataArray);

    let sum = 0;
    for (let i = 0; i < bufferLength; i++) {
      const deviation = dataArray[i] - 128; // Center point is 128 (8-bit)
      sum += deviation * deviation;
    }
    const rms = Math.sqrt(sum / bufferLength);
    // Scale the raw RMS to [0.0, 1.0] visually
    return Math.min(1.0, rms / 48.0);
  }

  /**
   * Computes real-time frequency spectrum bins of the playing AI voice.
   */
  getFrequencies(): number[] {
    if (!this.analyserNode || !this.isPlaying) return new Array(16).fill(0);
    const buffer = new Uint8Array(this.analyserNode.frequencyBinCount);
    this.analyserNode.getByteFrequencyData(buffer);
    const bins = 16;
    const step = Math.max(1, Math.floor(buffer.length / bins));
    const result: number[] = [];
    for (let i = 0; i < bins; i++) {
      let sum = 0;
      for (let j = 0; j < step; j++) {
        sum += buffer[i * step + j] || 0;
      }
      const val = (sum / step) / 255.0;
      result.push(Math.min(1.0, val * 1.5));
    }
    return result;
  }

  /**
   * Converts base64 PCM16 data into a Float32Array [-1.0, 1.0] for Web Audio API.
   */
  private base64ToFloat32(base64: string): Float32Array {
    try {
      const binary = atob(base64);
      const len = binary.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      
      const int16Array = new Int16Array(bytes.buffer);
      const float32Array = new Float32Array(int16Array.length);
      for (let i = 0; i < int16Array.length; i++) {
        float32Array[i] = int16Array[i] / 32768.0;
      }
      return float32Array;
    } catch (err) {
      console.error("Failed to decode base64 audio playing chunk:", err);
      return new Float32Array(0);
    }
  }
}
