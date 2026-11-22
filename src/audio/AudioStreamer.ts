/**
 * Checks whether an audio recording error is due to user or browser permission denial.
 */
export function isPermissionDeniedError(err: any): boolean {
  if (!err) return false;
  if (err.isPermissionDenied) return true;
  const name = err.name || "";
  const msg = (err.message || err.toString() || "").toLowerCase();
  return (
    name === "NotAllowedError" ||
    name === "PermissionDeniedError" ||
    name === "SecurityError" ||
    msg.includes("permission denied") ||
    msg.includes("not allowed") ||
    msg.includes("permission dismissed") ||
    msg.includes("permissions policy")
  );
}

/**
 * AudioStreamer handles recording from the user's microphone,
 * downsampling native sample rates to 16kHz, and encoding the
 * raw audio to PCM16 base64 format for the Gemini Live API.
 */
export class AudioStreamer {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private highPassFilter: BiquadFilterNode | null = null;
  private lowPassFilter: BiquadFilterNode | null = null;
  private speechEqFilter: BiquadFilterNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  
  private onAudioDataCallback: ((base64: string) => void) | null = null;
  private onVolumeCallback: ((volume: number, isSpeech?: boolean, rms?: number) => void) | null = null;
  private isRecording: boolean = false;
  private lastVolume: number = 0;

  // Crowded situation & adaptive noise suppression state
  private crowdedMode: boolean = AudioStreamer.readInitialCrowdedMode();
  private ambientNoiseFloor: number = 0.002;
  private initNoiseFrames: number = 0;
  private speechHangoverCounter: number = 0;
  private wasSpeechActive: boolean = false;
  private gateGain: number = 0.28;
  private smoothedMakeupGain: number = 1.05;
  private aiSpeaking: boolean = false;
  private freqDataBuffer: Uint8Array | null = null;

  // Voice Detection Sensitivity & Distance Range (1 to 100, default 82 for crisp Bangla & Banglish capture)
  private sensitivity: number = typeof localStorage !== "undefined" ? Math.max(1, Math.min(100, parseInt(localStorage.getItem("tune_voice_sensitivity") || "82", 10))) : 82;

  private preRollBuffer: Float32Array[] = [];

  private static readInitialCrowdedMode(): boolean {
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem("tune_long_term_memory");
        if (raw) {
          const parsed = JSON.parse(raw);
          return parsed?.preferences?.crowded_mode !== false;
        }
      }
    } catch {
      // ignore storage errors
    }
    return true;
  }

  private onNoiseStatusCallback: ((status: {
    noiseFloor: number;
    isSpeech: boolean;
    rawSpeech: boolean;
    rms: number;
    threshold: number;
    sensitivity: number;
    crowdedMode: boolean;
  }) => void) | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("tune_voice_sensitivity_changed", (e: any) => {
        if (e.detail && typeof e.detail.sensitivity === "number") {
          this.setSensitivity(e.detail.sensitivity);
        }
      });
    }
  }

  /**
   * Notifies AudioStreamer when AI voice playback is active so speaker bleed
   * does not trigger the mic gate while real close-range user speech can still interrupt.
   */
  public setAiSpeaking(speaking: boolean): void {
    this.aiSpeaking = speaking;
  }

  /**
   * Sets the voice detection sensitivity & distance scale (1 to 100).
   * Persists value to localStorage.
   */
  public setSensitivity(value: number): void {
    const clamped = Math.max(1, Math.min(100, Math.round(value)));
    this.sensitivity = clamped;
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("tune_voice_sensitivity", clamped.toString());
    }
    console.log(`🎙️ AudioStreamer Voice Detection Sensitivity set to: ${clamped}%`);
  }

  public getSensitivity(): number {
    return this.sensitivity;
  }

  /**
   * Returns current mic input volume [0.0 - 1.0]
   */
  public getVolume(): number {
    if (!this.isRecording) return 0;
    return this.lastVolume;
  }

  /**
   * Returns real-time 16-band normalized frequency spectrum data [0.0 - 1.0]
   */
  public getFrequencyData(): number[] {
    if (!this.isRecording || !this.analyserNode) {
      return new Array(16).fill(0);
    }
    const buffer = this.freqDataBuffer && this.freqDataBuffer.length === this.analyserNode.frequencyBinCount
      ? this.freqDataBuffer
      : new Uint8Array(this.analyserNode.frequencyBinCount);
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
   * Toggles or sets Crowded Situation Noise Isolation mode and updates live DSP filters.
   */
  public setCrowdedMode(enabled: boolean): void {
    this.crowdedMode = enabled;
    if (this.highPassFilter && this.audioContext) {
      const targetHz = enabled ? 95 : 75;
      this.highPassFilter.frequency.setTargetAtTime(targetHz, this.audioContext.currentTime, 0.03);
    }
    if (this.lowPassFilter && this.audioContext) {
      const targetLpHz = enabled ? 6800 : 7200;
      this.lowPassFilter.frequency.setTargetAtTime(targetLpHz, this.audioContext.currentTime, 0.03);
    }
    console.log(`🎙️ AudioStreamer Crowded Mode set to: ${enabled}`);
  }

  public getCrowdedMode(): boolean {
    return this.crowdedMode;
  }

  public setNoiseStatusCallback(cb: (status: {
    noiseFloor: number;
    isSpeech: boolean;
    rawSpeech?: boolean;
    rms?: number;
    threshold?: number;
    sensitivity?: number;
    crowdedMode: boolean;
  }) => void): void {
    this.onNoiseStatusCallback = cb;
  }

  public resumeIfSuspended(): void {
    if (this.audioContext && this.audioContext.state === "suspended") {
      this.audioContext.resume().catch(() => {});
    }
  }

  /**
   * Computes ratio of human vocal formant energy (~160Hz–4000Hz) vs sub-bass rumble (<120Hz) & high hiss (>5600Hz).
   * Preserves Bengali vocal fundamentals (100–250Hz) and sibilants so soft/conversational Bangla is never misclassified as noise.
   */
  private getVocalBandRatio(sampleRate: number): number {
    if (!this.analyserNode || !this.freqDataBuffer) return 1.5;
    this.analyserNode.getByteFrequencyData(this.freqDataBuffer);

    const binCount = this.freqDataBuffer.length;
    const binHz = sampleRate / (this.analyserNode.fftSize || 512);

    const rumbleEnd = Math.max(0, Math.floor(120 / binHz));
    const vocalStart = Math.max(1, Math.floor(160 / binHz));
    const vocalEnd = Math.min(binCount - 1, Math.ceil(4000 / binHz));
    const hissStart = Math.min(binCount - 1, Math.floor(5600 / binHz));

    let vocalSum = 0;
    let vocalBins = 0;
    for (let i = vocalStart; i <= vocalEnd; i++) {
      vocalSum += this.freqDataBuffer[i];
      vocalBins++;
    }

    let noiseBandSum = 0;
    let noiseBandBins = 0;
    for (let i = 0; i <= rumbleEnd && i < vocalStart; i++) {
      noiseBandSum += this.freqDataBuffer[i];
      noiseBandBins++;
    }
    for (let i = hissStart; i < binCount; i++) {
      noiseBandSum += this.freqDataBuffer[i];
      noiseBandBins++;
    }

    const vocalAvg = vocalBins > 0 ? vocalSum / vocalBins : 0;
    const noiseAvg = noiseBandBins > 0 ? noiseBandSum / noiseBandBins : 0;
    return (vocalAvg + 6) / (noiseAvg + 6);
  }

  /**
   * Starts recording audio from the user's microphone.
   * @param onAudioData Callback that receives the base64 encoded PCM16 audio chunks.
   * @param onVolume Callback that receives real-time audio volume (0.0 to 1.0).
   */
  async start(
    onAudioData: (base64: string) => void,
    onVolume?: (volume: number, isSpeech?: boolean, rms?: number) => void
  ): Promise<void> {
    if (this.isRecording) return;

    this.onAudioDataCallback = onAudioData;
    if (onVolume) this.onVolumeCallback = onVolume;

    this.preRollBuffer = [];
    this.speechHangoverCounter = 0;
    this.wasSpeechActive = false;
    this.gateGain = 0.28;
    this.smoothedMakeupGain = 1.05;
    this.initNoiseFrames = 0;
    this.ambientNoiseFloor = 0.0016;

    try {
      // 1. Request microphone stream: try advanced constraints -> fallback to basic audio: true
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const noApiErr = new Error("Microphone access API (getUserMedia) is not supported in this browser or iframe.");
        (noApiErr as any).isPermissionDenied = true;
        throw noApiErr;
      }

      try {
        this.mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
            sampleRate: { ideal: 48000 },
            sampleSize: 16,
            googNoiseSuppression: true,
            googEchoCancellation: true,
            googAutoGainControl: true,
            googHighpassFilter: true,
            googAudioMirroring: false,
            googNoiseSuppression2: true,
            googEchoCancellation2: true,
          } as any,
        });
      } catch (constraintErr: any) {
        // If the error was explicitly Permission Denied / NotAllowedError, rethrow immediately
        if (
          constraintErr?.name === "NotAllowedError" ||
          constraintErr?.name === "PermissionDeniedError" ||
          constraintErr?.message?.includes("Permission denied") ||
          constraintErr?.message?.includes("not allowed")
        ) {
          throw constraintErr;
        }

        console.warn("⚠️ Advanced audio constraints failed, trying minimal constraints:", constraintErr);
        try {
          this.mediaStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch (minimalErr: any) {
          if (
            minimalErr?.name === "NotAllowedError" ||
            minimalErr?.name === "PermissionDeniedError" ||
            minimalErr?.message?.includes("Permission denied")
          ) {
            throw minimalErr;
          }
          console.warn("⚠️ Minimal constraints failed, trying plain audio: true fallback:", minimalErr);
          this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        }
      }

      // Initialize Web Audio API context
      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
      if (this.audioContext.state === "suspended") {
        await this.audioContext.resume();
      }
      const sampleRate = this.audioContext.sampleRate;

      this.sourceNode = this.audioContext.createMediaStreamSource(this.mediaStream);

      // 2. Build Audiophile-Grade Speech DSP Chain
      // A) High-Pass Filter (75Hz normal / 95Hz crowded): Cuts AC hum & desk rumble while keeping warm Bengali vowel fundamentals
      this.highPassFilter = this.audioContext.createBiquadFilter();
      this.highPassFilter.type = "highpass";
      this.highPassFilter.frequency.value = this.crowdedMode ? 95 : 75;
      this.highPassFilter.Q.value = 0.707;

      // B) Anti-Aliasing Low-Pass Filter (6800-7200Hz): Preserves crisp Bengali & English consonants right below 8kHz Nyquist
      this.lowPassFilter = this.audioContext.createBiquadFilter();
      this.lowPassFilter.type = "lowpass";
      this.lowPassFilter.frequency.value = this.crowdedMode ? 6800 : 7200;
      this.lowPassFilter.Q.value = 0.707;

      // C) Formant Presence Peaking EQ (2400Hz): +2.5dB clarity boost for clear Bangla/Banglish articulation
      this.speechEqFilter = this.audioContext.createBiquadFilter();
      this.speechEqFilter.type = "peaking";
      this.speechEqFilter.frequency.value = 2400;
      this.speechEqFilter.gain.value = 2.5;
      this.speechEqFilter.Q.value = 0.8;

      // D) Hardware-Thread Voice Dynamics Compressor: Gently levels soft Bangla words & prevents plosive clipping before 16kHz quantization
      this.compressorNode = this.audioContext.createDynamicsCompressor();
      this.compressorNode.threshold.value = -24;
      this.compressorNode.knee.value = 18;
      this.compressorNode.ratio.value = 3.2;
      this.compressorNode.attack.value = 0.005;
      this.compressorNode.release.value = 0.12;

      // E) AnalyserNode (512-pt FFT for spectral vocal validation & visualizer)
      this.analyserNode = this.audioContext.createAnalyser();
      this.analyserNode.fftSize = 512;
      this.analyserNode.smoothingTimeConstant = 0.4;
      this.freqDataBuffer = new Uint8Array(this.analyserNode.frequencyBinCount);

      // ScriptProcessorNode optimized for ultra-low latency (1024 samples ~ 21ms @ 48kHz)
      this.processorNode = this.audioContext.createScriptProcessor(1024, 1, 1);

      // Connect Node Graph: Source -> HighPass -> LowPass -> SpeechEQ -> Compressor -> Processor -> Destination
      this.sourceNode.connect(this.highPassFilter);
      this.highPassFilter.connect(this.lowPassFilter);
      this.lowPassFilter.connect(this.speechEqFilter);
      this.speechEqFilter.connect(this.compressorNode);
      this.compressorNode.connect(this.processorNode);
      this.compressorNode.connect(this.analyserNode);
      this.processorNode.connect(this.audioContext.destination);

      this.processorNode.onaudioprocess = (e) => {
        // Silence output buffer to prevent local acoustic loopback/hum
        if (e.outputBuffer && e.outputBuffer.numberOfChannels > 0) {
          e.outputBuffer.getChannelData(0).fill(0);
        }
        if (!this.isRecording) return;

        const inputBuffer = e.inputBuffer.getChannelData(0);
        const bufferLength = inputBuffer.length;

        // 1. Calculate RMS energy of filtered audio stream
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += inputBuffer[i] * inputBuffer[i];
        }
        const rms = Math.sqrt(sum / bufferLength);

        // 2. Spectral Vocal-Band Validation (verifies voice formants vs low rumble / hiss)
        const vocalRatio = this.getVocalBandRatio(sampleRate);

        // 3. Consonant-Inclusive Dynamic Voice Activity Detection
        const sensNorm = this.sensitivity / 100.0;
        const baseThreshold = this.crowdedMode
          ? (0.0062 * Math.pow(1 - sensNorm * 0.84, 2) + 0.0014)
          : (0.0045 * Math.pow(1 - sensNorm * 0.86, 2) + 0.0009);
        const baseMultiplier = this.crowdedMode
          ? (1.75 - 0.55 * sensNorm)
          : (1.50 - 0.45 * sensNorm);
        const aiBleedFactor = this.aiSpeaking ? 1.12 : 1.0;
        const speechThreshold = Math.max(baseThreshold, this.ambientNoiseFloor * baseMultiplier) * aiBleedFactor;

        // Inclusive vocal-band check so sibilants (স, শ, ফ, চ, sh, s, t) never get blocked as hiss
        const minVocalRatio = this.crowdedMode ? 0.68 : 0.58;
        const isVocalDominant = vocalRatio >= minVocalRatio || rms >= speechThreshold * 1.25;
        const rawSpeechDetected = rms >= speechThreshold && isVocalDominant;
        const softOnsetDetected = !rawSpeechDetected && rms >= speechThreshold * 0.42 && vocalRatio >= 0.55;

        // 4. Asymmetric Ambient Noise Floor Tracking
        if (!rawSpeechDetected && rms < this.ambientNoiseFloor * 1.35) {
          const alpha = this.initNoiseFrames < 15 ? 0.15 : 0.025;
          this.ambientNoiseFloor = Math.max(
            0.0007,
            Math.min(0.020, this.ambientNoiseFloor * (1 - alpha) + rms * alpha)
          );
          if (this.initNoiseFrames < 15) this.initNoiseFrames++;
        }

        const hangoverFrames = this.crowdedMode ? 18 : 20; // ~380ms-420ms preserves trailing soft syllables
        if (rawSpeechDetected) {
          this.speechHangoverCounter = hangoverFrames;
        } else if (this.speechHangoverCounter > 0) {
          this.speechHangoverCounter--;
        }

        const isSpeechActive = this.speechHangoverCounter > 0;

        if (this.onNoiseStatusCallback) {
          this.onNoiseStatusCallback({
            noiseFloor: this.ambientNoiseFloor,
            isSpeech: isSpeechActive,
            rawSpeech: rawSpeechDetected,
            rms,
            threshold: speechThreshold,
            sensitivity: this.sensitivity,
            crowdedMode: this.crowdedMode,
          });
        }

        // 5. Report visualizer volume
        const rawVolume = Math.min(1.0, rms * (7.5 + sensNorm * 4.5));
        const visualVolume = isSpeechActive ? rawVolume : Math.min(0.03, rawVolume * 0.25);
        this.lastVolume = visualVolume;
        if (this.onVolumeCallback) {
          this.onVolumeCallback(visualVolume, isSpeechActive, rms);
        }

        // 6. Anti-aliased Downsample to 16kHz with Smooth Slow-Attack/Release Makeup Gain (zero pumping distortion)
        const downsampled = this.downsample(inputBuffer, sampleRate, 16000);
        const targetMakeup = isSpeechActive && rms > 0.0005 && rms < 0.04
          ? Math.min(1.85, Math.max(1.02, 0.048 / Math.max(rms, 0.004)))
          : 1.05;
        this.smoothedMakeupGain += (targetMakeup - this.smoothedMakeupGain) * 0.08;

        // 7. Continuous Acoustic Soft-Expander (NEVER hard-chops to digital 0x0000 and NEVER duplicates pre-roll frames)
        // Keeping gentle attenuated room floor lets Gemini Live's neural ASR/VAD preserve opening consonants & adapt cleanly
        let targetGateGain = this.crowdedMode && rms > 0.014 ? 0.14 : 0.28;
        if (isSpeechActive) {
          targetGateGain = 1.0;
        } else if (softOnsetDetected) {
          targetGateGain = 0.72;
        }

        const gateAlpha = targetGateGain > this.gateGain ? 0.65 : 0.14;
        this.gateGain += (targetGateGain - this.gateGain) * gateAlpha;

        const combinedGain = this.smoothedMakeupGain * this.gateGain;
        for (let i = 0; i < downsampled.length; i++) {
          const v = downsampled[i] * combinedGain;
          downsampled[i] = Math.abs(v) > 0.85 ? Math.tanh(v) : v;
        }

        const pcm16 = this.float32ToInt16(downsampled);
        const base64 = this.int16ToBase64(pcm16);
        if (this.onAudioDataCallback && base64) {
          this.onAudioDataCallback(base64);
        }

        this.wasSpeechActive = isSpeechActive;
      };

      this.isRecording = true;
      console.log(`🎙️ AudioStreamer started recording with active noise gate (crowdedMode=${this.crowdedMode}, native: ${sampleRate}Hz -> 16000Hz)`);
    } catch (err: any) {
      if (isPermissionDeniedError(err)) {
        console.warn("⚠️ Microphone permission was denied or blocked by browser/user:", err?.message || err);
        err.isPermissionDenied = true;
      } else {
        console.error("Failed to start audio recording:", err);
      }
      this.stop();
      throw err;
    }
  }

  /**
   * Stops recording and cleans up resources.
   */
  stop(): void {
    this.isRecording = false;
    this.onAudioDataCallback = null;
    this.onVolumeCallback = null;
    this.onNoiseStatusCallback = null;
    this.preRollBuffer = [];
    this.speechHangoverCounter = 0;
    this.wasSpeechActive = false;
    this.gateGain = 0;
    this.aiSpeaking = false;
    this.freqDataBuffer = null;

    if (this.processorNode) {
      this.processorNode.disconnect();
      this.processorNode = null;
    }

    if (this.compressorNode) {
      this.compressorNode.disconnect();
      this.compressorNode = null;
    }

    if (this.speechEqFilter) {
      this.speechEqFilter.disconnect();
      this.speechEqFilter = null;
    }

    if (this.lowPassFilter) {
      this.lowPassFilter.disconnect();
      this.lowPassFilter = null;
    }

    if (this.highPassFilter) {
      this.highPassFilter.disconnect();
      this.highPassFilter = null;
    }

    if (this.analyserNode) {
      this.analyserNode.disconnect();
      this.analyserNode = null;
    }

    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    if (this.audioContext) {
      if (this.audioContext.state !== "closed") {
        this.audioContext.close();
      }
      this.audioContext = null;
    }

    console.log("🎙️ AudioStreamer stopped and cleaned up");
  }

  /**
   * Anti-aliased downsampler: exact block average on integer ratios (e.g. 48kHz -> 16kHz),
   * smooth linear interpolation on non-integer hardware rates (e.g. 44.1kHz -> 16kHz).
   */
  private downsample(
    buffer: Float32Array,
    inputSampleRate: number,
    outputSampleRate: number
  ): Float32Array {
    if (inputSampleRate === outputSampleRate) {
      return buffer;
    }

    const ratio = inputSampleRate / outputSampleRate;
    const newLength = Math.max(1, Math.round(buffer.length / ratio));
    const result = new Float32Array(newLength);

    if (Number.isInteger(ratio)) {
      const intRatio = ratio;
      for (let i = 0; i < newLength; i++) {
        const start = i * intRatio;
        let accum = 0;
        let count = 0;
        for (let j = 0; j < intRatio && start + j < buffer.length; j++) {
          accum += buffer[start + j];
          count++;
        }
        result[i] = count > 0 ? accum / count : 0;
      }
      return result;
    }

    for (let i = 0; i < newLength; i++) {
      const srcIdx = i * ratio;
      const idx0 = Math.floor(srcIdx);
      const idx1 = Math.min(buffer.length - 1, idx0 + 1);
      const frac = srcIdx - idx0;
      result[i] = buffer[idx0] * (1 - frac) + buffer[idx1] * frac;
    }

    return result;
  }

  /**
   * Converts Float32Array values [-1.0, 1.0] to PCM16 Int16Array values [-32768, 32767].
   */
  private float32ToInt16(buffer: Float32Array): Int16Array {
    const l = buffer.length;
    const int16Array = new Int16Array(l);
    for (let i = 0; i < l; i++) {
      const s = Math.max(-1.0, Math.min(1.0, buffer[i]));
      int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return int16Array;
  }

  /**
   * Converts an Int16Array to a base64 string.
   */
  private int16ToBase64(int16Array: Int16Array): string {
    const buffer = int16Array.buffer;
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
}
