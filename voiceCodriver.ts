import {
  ActiveTripState,
  CodriverFrequency,
  CodriverLanguage,
  TelemetrySnapshot,
} from '../types/game';

export type AnnouncementEventType =
  | 'welcome_aboard'
  | 'fasten_seatbelts'
  | 'next_stop_coming'
  | 'please_wait_boarding'
  | 'parking_area_ahead'
  | 'parking_bay_reached'
  | 'arriving_station'
  | 'heavy_traffic'
  | 'roadside_market'
  | 'narrow_road'
  | 'dangerous_turn'
  | 'dangerous_road'
  | 'road_condition'
  | 'road_construction'
  | 'speed_warning'
  | 'traffic_signal'
  | 'road_intersection'
  | 'motorcycle_caution'
  | 'robber_warning'
  | 'robber_ambush_close'
  | 'robber_escaped'
  | 'police_checkpoint'
  | 'police_dispatched'
  | 'police_cleared'
  | 'police_patrol_nearby'
  | 'night_caution'
  | 'bridge_chat'
  | 'tunnel_chat'
  | 'ferry_approach'
  | 'weigh_station'
  | 'road_surface_alert'
  | 'district_entry'
  | 'mega_bridge'
  | 'thank_you_traveling';

export interface CodriverMessage {
  id: number;
  bnText: string;
  enText: string;
  urgency: 'info' | 'caution' | 'alert';
  timestamp: number;
}

export type CodriverAction = 'horn' | 'map' | 'pause';

export interface VoiceCommandItem {
  id: string;
  bnPhrase: string;
}

export const SUPPORTED_VOICE_COMMANDS: VoiceCommandItem[] = [
  { id: 'right', bnPhrase: 'ডানে গাড়ি আছে?' },
  { id: 'left', bnPhrase: 'বামে গাড়ি আছে?' },
  { id: 'ahead', bnPhrase: 'সামনে কী আছে?' },
  { id: 'speed', bnPhrase: 'কত স্পিডে চলছি?' },
  { id: 'distance', bnPhrase: 'কত দূর বাকি?' },
  { id: 'next_stop', bnPhrase: 'পরের স্টপ কোথায়?' },
  { id: 'horn', bnPhrase: 'হর্ন বাজাও' },
  { id: 'map', bnPhrase: 'ম্যাপ দেখাও' },
  { id: 'pause', bnPhrase: 'গেম পজ করো' },
];

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const NATURAL_PAUSE_MS = 650;
const STALL_WATCHDOG_MS = 10000;

const CONTEXTUAL_BN_CONVERSATIONS = [
  'রাস্তা এখন বেশ পরিষ্কার, গাড়ি খুব সুন্দর চলছে। যাত্রীরাও আরামে আছেন।',
  'সব যাত্রীদের অনুরোধ করছি অনুগ্রহ করে সিটবেল্ট বেঁধে নিরাপদে বসুন।',
  'ওস্তাদ, লেন ধরে সুন্দর গতিতে চালান, আমরা ঠিক সময়ে গন্তব্যে পৌঁছাব ইনশাআল্লাহ।',
  'আশেপাশের ছোট গাড়ি আর পথচারীদের দিকে একটু খেয়াল রাখবেন।',
];

/**
 * Voice-Only Bangladeshi Bangla AI Co-Driver & Cabin PA System.
 * Speaks strictly in fluent Bangladeshi Bengali (bn-BD) with a natural male timbre,
 * non-overlapping queued playback, and zero on-screen written text or captions.
 */
export class BanglaVoiceCodriver {
  private lastAlertByKey = new Map<string, number>();
  private lastGlobalSpeakMs = 0;
  private recognition: SpeechRecognitionLike | null = null;
  private audioCtx: AudioContext | null = null;

  private enabled = true;
  private autoAlerts = true;
  private volume = 0.92;
  private announcementVolume = 0.96;
  private frequency: CodriverFrequency = 'balanced';
  private muted = false;
  private convoIdx = 0;
  private lastDistrictAnnounced = '';
  private lastBridgeAnnounced = '';

  private announcementQueue: Array<{
    bnText: string;
    urgency: CodriverMessage['urgency'];
    isAnnouncement: boolean;
  }> = [];
  private isSpeaking = false;
  private pauseTimer: number | null = null;
  private watchdogTimer: number | null = null;

  private onAction: (act: CodriverAction) => void;
  private onListeningChange: (listening: boolean) => void;

  constructor(
    _onMessage: ((msg: CodriverMessage) => void) | undefined,
    onAction: (act: CodriverAction) => void,
    onListeningChange: (listening: boolean) => void
  ) {
    this.onAction = onAction;
    this.onListeningChange = onListeningChange;
  }

  public configure(cfg: {
    enabled: boolean;
    autoAlerts: boolean;
    volume: number;
    announcementVolume?: number;
    frequency: CodriverFrequency;
    language?: CodriverLanguage;
    muted: boolean;
  }): void {
    this.enabled = cfg.enabled;
    this.autoAlerts = cfg.autoAlerts;
    this.volume = cfg.volume;
    if (cfg.announcementVolume !== undefined) {
      this.announcementVolume = cfg.announcementVolume;
    }
    this.frequency = cfg.frequency;
    this.muted = cfg.muted;
  }

  private getCooldownMs(): number {
    if (this.frequency === 'minimal') return 14000;
    if (this.frequency === 'frequent') return 4500;
    return 7500;
  }

  /** Play a warm two-tone bus cabin PA speaker chime routed through a cabin speaker bandpass filter */
  private playCabinSpeakerChime(urgency: CodriverMessage['urgency'], activeVol: number): void {
    if (this.muted || activeVol <= 0.01) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.audioCtx) this.audioCtx = new AudioCtx();
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});

      const now = this.audioCtx.currentTime;
      const bandpass = this.audioCtx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 1400;
      bandpass.Q.value = 0.7;

      const masterGain = this.audioCtx.createGain();
      masterGain.gain.value = Math.min(0.13, 0.085 * activeVol);
      bandpass.connect(masterGain);
      masterGain.connect(this.audioCtx.destination);

      const notes =
        urgency === 'alert'
          ? [784, 622]
          : urgency === 'caution'
            ? [587, 740]
            : [523, 659];

      notes.forEach((freq, idx) => {
        if (!this.audioCtx) return;
        const osc = this.audioCtx.createOscillator();
        const g = this.audioCtx.createGain();
        osc.type = 'triangle';
        const t0 = now + idx * 0.11;
        osc.frequency.setValueAtTime(freq, t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.85, t0 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
        osc.connect(g);
        g.connect(bandpass);
        osc.start(t0);
        osc.stop(t0 + 0.17);
      });
    } catch {
      // Ignore Web Audio autoplay restrictions before first interaction
    }
  }

  /** Select the most natural Bangladeshi male Bengali voice available on Android / Windows PC / Web */
  private pickBanglaMaleVoice(
    voices: SpeechSynthesisVoice[]
  ): { voice: SpeechSynthesisVoice | null; isExplicitMale: boolean } {
    if (voices.length === 0) {
      return { voice: null, isExplicitMale: false };
    }

    const bnVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('bn'));
    if (bnVoices.length === 0) {
      return { voice: null, isExplicitMale: false };
    }

    const scored = [...bnVoices].sort((a, b) => {
      const score = (v: SpeechSynthesisVoice): number => {
        const meta = `${v.name} ${v.lang}`.toLowerCase();
        let s = 0;
        if (v.lang.toLowerCase().includes('bn-bd') || meta.includes('bangladesh')) s += 10;
        if (/pradeep|bashkar|hemant|tanvir|anwar|male|man|purush/i.test(meta)) s += 8;
        if (/natural|neural|online|google|microsoft/i.test(meta)) s += 5;
        if (/nabanita|tanisha|kalpana|female|woman/i.test(meta)) s -= 6;
        if (!v.localService) s += 1;
        return s;
      };
      return score(b) - score(a);
    });

    const chosen = scored[0] ?? null;
    const isExplicitMale = chosen
      ? /pradeep|bashkar|hemant|tanvir|anwar|male|man/i.test(chosen.name)
      : false;
    return { voice: chosen, isExplicitMale };
  }

  public speak(
    bnText: string,
    _enFallback?: string,
    urgency: CodriverMessage['urgency'] = 'info',
    force = false,
    isAnnouncement = false
  ): void {
    if (!this.enabled || !bnText) return;
    const now = Date.now();
    if (!force && !isAnnouncement && now - this.lastGlobalSpeakMs < 1800) return;

    // Queue non-overlapping Bangla speech cleanly with natural pauses
    if (this.isSpeaking && !force) {
      if (this.announcementQueue.length < 4) {
        this.announcementQueue.push({ bnText, urgency, isAnnouncement });
      }
      return;
    }

    this.dispatchUtterance(bnText, urgency, force, isAnnouncement);
  }

  /** Direct Bangladeshi Traffic Police Officer Bangla voice dialogue at checkpoints */
  public speakPoliceOfficer(bnText: string, urgency: CodriverMessage['urgency'] = 'info'): void {
    if (!bnText) return;
    const activeVol = Math.max(this.volume, this.announcementVolume, 0.85);
    if (this.muted || activeVol <= 0.01) return;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        if (!this.audioCtx) this.audioCtx = new AudioCtx();
        if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
        const t0 = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const g = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(urgency === 'alert' ? 2450 : 2100, t0);
        osc.frequency.linearRampToValueAtTime(urgency === 'alert' ? 2850 : 2350, t0 + 0.09);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.045 * activeVol, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.13);
        osc.connect(g);
        g.connect(this.audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.14);
      }
    } catch {
      // Ignore AudioContext blocks
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      this.clearTimers();
      synth.cancel();
      this.announcementQueue = [];

      const voices = synth.getVoices();
      const { voice, isExplicitMale } = this.pickBanglaMaleVoice(voices);
      const utter = new SpeechSynthesisUtterance(bnText);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang || 'bn-BD';
      } else {
        utter.lang = 'bn-BD';
      }
      utter.volume = Math.max(0, Math.min(1, activeVol));
      utter.rate = 0.94;
      utter.pitch = isExplicitMale ? 0.88 : 0.82;

      this.isSpeaking = true;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (this.watchdogTimer !== null) {
          window.clearTimeout(this.watchdogTimer);
          this.watchdogTimer = null;
        }
        this.isSpeaking = false;
      };
      utter.onend = finish;
      utter.onerror = finish;
      this.watchdogTimer = window.setTimeout(finish, STALL_WATCHDOG_MS);
      synth.speak(utter);
    } catch {
      this.isSpeaking = false;
    }
  }

  /** Speaks a contextual Bangla dialogue line as driver, co-driver, other driver, crowd, police, or emergency responder */
  public speakBanglaCharacter(
    role: 'driver' | 'codriver' | 'other_driver' | 'crowd' | 'police' | 'emergency',
    bnText: string,
    interrupt = false
  ): void {
    if (!bnText) return;
    const activeVol = Math.max(this.volume, this.announcementVolume, 0.85);
    if (this.muted || activeVol <= 0.01) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    try {
      const synth = window.speechSynthesis;
      if (interrupt) {
        this.clearTimers();
        synth.cancel();
        this.announcementQueue = [];
      }

      const voices = synth.getVoices();
      const { voice, isExplicitMale } = this.pickBanglaMaleVoice(voices);
      const utter = new SpeechSynthesisUtterance(bnText);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang || 'bn-BD';
      } else {
        utter.lang = 'bn-BD';
      }

      utter.volume = Math.max(0, Math.min(1, activeVol));
      if (role === 'driver') {
        utter.rate = 0.94;
        utter.pitch = isExplicitMale ? 0.88 : 0.83;
      } else if (role === 'codriver') {
        utter.rate = 0.97;
        utter.pitch = isExplicitMale ? 0.95 : 0.9;
      } else if (role === 'other_driver') {
        utter.rate = 1.04;
        utter.pitch = isExplicitMale ? 1.02 : 0.96;
      } else if (role === 'crowd') {
        utter.rate = 1.06;
        utter.pitch = 1.05;
      } else if (role === 'police') {
        utter.rate = 0.94;
        utter.pitch = isExplicitMale ? 0.86 : 0.81;
      } else {
        utter.rate = 0.98;
        utter.pitch = 0.92;
      }

      this.isSpeaking = true;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (this.watchdogTimer !== null) {
          window.clearTimeout(this.watchdogTimer);
          this.watchdogTimer = null;
        }
        this.isSpeaking = false;
      };
      utter.onend = finish;
      utter.onerror = finish;
      this.watchdogTimer = window.setTimeout(finish, STALL_WATCHDOG_MS);
      synth.speak(utter);
    } catch {
      this.isSpeaking = false;
    }
  }

  private clearTimers(): void {
    if (this.pauseTimer !== null) {
      window.clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    if (this.watchdogTimer !== null) {
      window.clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private dispatchUtterance(
    bnText: string,
    urgency: CodriverMessage['urgency'],
    force: boolean,
    isAnnouncement: boolean
  ): void {
    this.lastGlobalSpeakMs = Date.now();
    const activeVol = isAnnouncement ? this.announcementVolume : this.volume;

    this.playCabinSpeakerChime(urgency, activeVol);

    if (this.muted || activeVol <= 0.01 || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.isSpeaking = false;
      return;
    }

    try {
      const synth = window.speechSynthesis;
      if (force) {
        this.clearTimers();
        synth.cancel();
        this.announcementQueue = [];
      }

      const voices = synth.getVoices();
      const { voice, isExplicitMale } = this.pickBanglaMaleVoice(voices);

      const utter = new SpeechSynthesisUtterance(bnText);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang || 'bn-BD';
      } else {
        utter.lang = 'bn-BD';
      }
      utter.volume = Math.max(0, Math.min(1, activeVol));
      // Natural Bangladeshi male cadence and warm baritone pitch
      utter.rate = 0.96;
      utter.pitch = isExplicitMale ? 0.94 : 0.87;

      this.isSpeaking = true;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        if (this.watchdogTimer !== null) {
          window.clearTimeout(this.watchdogTimer);
          this.watchdogTimer = null;
        }
        const next = this.announcementQueue.shift();
        if (next) {
          this.pauseTimer = window.setTimeout(() => {
            this.pauseTimer = null;
            this.isSpeaking = false;
            this.dispatchUtterance(next.bnText, next.urgency, false, next.isAnnouncement);
          }, NATURAL_PAUSE_MS);
        } else {
          this.isSpeaking = false;
        }
      };

      utter.onend = finish;
      utter.onerror = finish;
      this.watchdogTimer = window.setTimeout(finish, STALL_WATCHDOG_MS);
      synth.speak(utter);
    } catch {
      this.isSpeaking = false;
    }
  }

  /** Trigger automatic voice-only Bangla passenger, hazard, robber & police announcements */
  public announceEvent(event: AnnouncementEventType, contextName?: string): void {
    if (!this.enabled) return;
    switch (event) {
      case 'welcome_aboard':
        if (this.canTrigger('ann_welcome', 18000)) {
          this.speak(
            'প্রিয় যাত্রীবৃন্দ, আমাদের বাসে স্বাগতম। অনুগ্রহ করে সিটবেল্ট বেঁধে নিন, আমরা যাত্রা শুরু করছি।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'fasten_seatbelts':
        if (this.canTrigger('ann_belts', 28000)) {
          this.speak(
            'নিরাপদ যাত্রার জন্য অনুগ্রহ করে সিটবেল্ট বেঁধে রাখুন।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'next_stop_coming':
        if (this.canTrigger('ann_next_stop', 18000)) {
          this.speak(
            'সামনে বাস স্টপ, যাত্রী ওঠানোর জন্য প্রস্তুত হন।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'arriving_station':
        if (this.canTrigger('ann_arriving', 22000)) {
          this.speak(
            'আমরা গন্তব্য বাস স্টেশনে পৌঁছে যাচ্ছি। যাত্রীদের নামার জন্য প্রস্তুত হতে বলুন।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'please_wait_boarding':
        if (this.canTrigger('ann_boarding', 12000)) {
          this.speak(
            'যাত্রীরা বাসে উঠছেন, অনুগ্রহ করে একটু অপেক্ষা করুন।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'parking_area_ahead':
        if (this.canTrigger('ann_park_ahead', 24000)) {
          this.speak(
            'সামনে নির্ধারিত বাস পার্কিং এলাকা। লাইন দেখে নিরাপদে গাড়ি পার্ক করুন।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'parking_bay_reached':
        if (this.canTrigger('ann_parked', 12000)) {
          this.speak(
            'চমৎকার, বাসটি নির্ধারিত পার্কিং বে-তে নিরাপদে পার্ক করা হয়েছে।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'heavy_traffic':
        if (this.canTrigger('ann_traffic', 20000)) {
          this.speak(
            'ওস্তাদ, সামনে রাস্তায় ভারী ট্রাফিক জ্যাম আছে। অনুগ্রহ করে গতি কমিয়ে ধীরে চালান।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'roadside_market':
        if (this.canTrigger('ann_market', 22000)) {
          this.speak(
            'সামনে রাস্তার পাশে হাট-বাজার, মানুষজন পার হচ্ছে, একটু আস্তে চালান।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'narrow_road':
        if (this.canTrigger('ann_narrow', 24000)) {
          this.speak(
            'সাবধান, সামনে রাস্তা সরু হয়ে আসছে, পাশের গাড়ি দেখে চালান।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'dangerous_road':
      case 'dangerous_turn':
        if (this.canTrigger('ann_turn', 16000)) {
          this.speak(
            'সামনে রাস্তা একটু বিপজ্জনক, সাবধানে গাড়ি চালান।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'road_condition':
        if (this.canTrigger('ann_road_cond', 26000)) {
          this.speak(
            'সামনে রাস্তা একটু বিপজ্জনক, আবহাওয়া ও রাস্তার অবস্থা দেখে সাবধানে গাড়ি চালান।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'road_construction':
        if (this.canTrigger('ann_road_work', 24000)) {
          this.speak(
            'সামনে রাস্তার মেরামত কাজ চলছে, গতি কমিয়ে লেনে থাকুন।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'speed_warning':
        if (this.canTrigger('ann_speed', 14000)) {
          this.speak(
            'ওস্তাদ, গাড়ির গতি অনেক বেশি হয়ে গেছে, অনুগ্রহ করে একটু গতি কমান।',
            undefined,
            'alert',
            false,
            true
          );
        }
        break;
      case 'traffic_signal':
        if (this.canTrigger('ann_signal', 14000)) {
          this.speak(
            'সামনে ট্রাফিক সিগন্যাল, থামার জন্য প্রস্তুত হোন।',
            undefined,
            'alert',
            false,
            true
          );
        }
        break;
      case 'road_intersection':
        if (this.canTrigger('ann_intersection', 20000)) {
          this.speak(
            'সামনে রাস্তার মোড় আসছে, দুই পাশ দেখে সাবধানে পার হোন।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'motorcycle_caution':
        if (this.canTrigger('ann_moto', 16000)) {
          this.speak(
            'পাশে মোটরসাইকেল ও ছোট যানবাহন আছে, একটু সাবধানে চালান।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'robber_warning':
        if (this.canTrigger('ann_robber_warn', 18000)) {
          this.speak(
            'সামনে ডাকাতির আশঙ্কা আছে, সাবধানে এগিয়ে যান।',
            undefined,
            'alert',
            false,
            true
          );
        }
        break;
      case 'robber_ambush_close':
        if (this.canTrigger('ann_robber_close', 14000)) {
          this.speak(
            'ওস্তাদ, সামনে ডাকাত ও চাঁদাবাজরা রাস্তা আটকেছে! থামাবেন না, পাশ কাটিয়ে চলে যান অথবা পুলিশে খবর দিন।',
            undefined,
            'alert',
            false,
            true
          );
        }
        break;
      case 'robber_escaped':
        if (this.canTrigger('ann_robber_escaped', 12000)) {
          this.speak(
            'আলহামদুলিল্লাহ, আমরা নিরাপদে ডাকাতির ঝুঁকি পার হয়ে এসেছি।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'police_checkpoint':
        if (this.canTrigger('ann_police_cp', 18000)) {
          this.speak(
            'সামনে পুলিশ চেকপোস্ট, গতি কমিয়ে দিন।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'police_dispatched':
        if (this.canTrigger('ann_police_disp', 10000)) {
          this.speak(
            'হাইওয়ে পুলিশে জরুরি খবর দেওয়া হয়েছে, পেট্রোল গাড়ি আসছে।',
            undefined,
            'info',
            true,
            true
          );
        }
        break;
      case 'police_cleared':
        if (this.canTrigger('ann_police_clear', 12000)) {
          this.speak(
            'পুলিশ পেট্রোল পৌঁছে ডাকাতদের সরিয়ে দিয়েছে, সামনের রাস্তা এখন নিরাপদ।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'police_patrol_nearby':
        if (this.canTrigger('ann_police_patrol', 28000)) {
          this.speak(
            'পাশ দিয়ে হাইওয়ে পুলিশের টহল গাড়ি যাচ্ছে, নিয়ম মেনে গাড়ি চালান।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'night_caution':
        if (this.canTrigger('ann_night', 45000)) {
          this.speak(
            'রাতের মহাসড়ক, নির্জন এলাকায় সতর্ক থাকুন এবং হেডলাইট ঠিক রাখুন।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'bridge_chat':
        if (this.canTrigger('ann_bridge', 35000)) {
          this.speak(
            'আমরা বড় সেতুর ওপর দিয়ে যাচ্ছি, নদীর বাতাস বেশ ভালো, তবে গতি সীমা মেনে চলুন।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'tunnel_chat':
        if (this.canTrigger('ann_tunnel', 35000)) {
          this.speak(
            'সামনে টানেল, হেডলাইট চালু রাখুন এবং সাবধানে লেন ধরে চলুন।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'ferry_approach':
        if (this.canTrigger('ann_ferry', 26000)) {
          this.speak(
            'সামনে বিআইডব্লিউটিসি ফেরি ঘাট, গতি কমিয়ে ফেরিতে ওঠার জন্য প্রস্তুত হোন।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'weigh_station':
        if (this.canTrigger('ann_weigh', 28000)) {
          this.speak(
            'সামনে হাইওয়ে ওজন স্কেল স্টেশন, বাম লেনের গাড়ি দেখে সাবধানে চালান।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'road_surface_alert':
        if (this.canTrigger('ann_surface', 24000)) {
          this.speak(
            'ওস্তাদ সাবধান, রাস্তায় পানি বা ভাঙা অংশ আছে, একটু আস্তে গাড়ি চালান।',
            undefined,
            'caution',
            false,
            true
          );
        }
        break;
      case 'district_entry':
        if (contextName && this.canTrigger(`ann_dist_${contextName}`, 45000)) {
          this.speak(
            `আমরা এখন ${contextName} জেলায় প্রবেশ করছি, সবাই নিরাপদে থাকুন।`,
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'mega_bridge':
        if (contextName && this.canTrigger(`ann_mbridge_${contextName}`, 45000)) {
          this.speak(
            `আমরা এখন বিখ্যাত ${contextName} পার হচ্ছি, সুন্দর গতিতে লেন ধরে চলুন।`,
            undefined,
            'info',
            false,
            true
          );
        }
        break;
      case 'thank_you_traveling':
        if (this.canTrigger('ann_thanks', 16000)) {
          this.speak(
            'নিরাপদে গাড়ি চালানোর জন্য ধন্যবাদ, আমাদের সাথে যাত্রা করার জন্য কৃতজ্ঞতা।',
            undefined,
            'info',
            false,
            true
          );
        }
        break;
    }
  }

  private canTrigger(key: string, minKeyCooldownMs: number): boolean {
    const now = Date.now();
    const last = this.lastAlertByKey.get(key) ?? 0;
    if (now - last < minKeyCooldownMs) return false;
    this.lastAlertByKey.set(key, now);
    return true;
  }

  /** Evaluates live game telemetry & road conditions to trigger spoken Bangla voice announcements automatically */
  public evaluateRealTimeTelemetry(t: TelemetrySnapshot, trip: ActiveTripState): void {
    if (!this.enabled || !this.autoAlerts) return;
    const cd = this.getCooldownMs();

    // 1. Highest Priority: Robbers & Extortionists Ahead
    if (t.robberEncounterActive && t.robberAheadM !== null) {
      if (t.robberAheadM < 65) {
        this.announceEvent('robber_ambush_close');
        return;
      } else if (t.robberAheadM < 195) {
        this.announceEvent('robber_warning');
        return;
      }
    }

    // 2. Highway Police Checkpoint Ahead
    if (t.policeCheckpointAheadM !== null && t.policeCheckpointAheadM < 165) {
      this.announceEvent('police_checkpoint');
      return;
    }

    // 3. Critical front braking alert
    if (t.frontVehicleDistM !== null && t.frontVehicleDistM < 22 && t.speedKmh > 28) {
      if (this.canTrigger('brake_front', Math.max(5000, cd * 0.75))) {
        this.speak(
          'ওস্তাদ সাবধান, সামনে গাড়ি খুব কাছে, এখনই ব্রেক করুন।',
          undefined,
          'alert',
          false,
          true
        );
        return;
      }
    }

    // 4. Speed warnings (higher sensitivity in rain/flooded monsoon/fog)
    const effectiveLimit =
      trip.weather === 'flooded_monsoon'
        ? Math.min(t.speedLimitKmh, 58)
        : trip.weather === 'monsoon_rain' || trip.weather === 'winter_fog'
          ? Math.min(t.speedLimitKmh, 65)
          : t.speedLimitKmh;
    if (t.speedKmh > effectiveLimit + 6) {
      this.announceEvent('speed_warning');
      return;
    }

    // 5. Red or yellow traffic signal ahead
    if (
      t.trafficSignalAhead &&
      t.trafficSignalAhead.state !== 'green' &&
      t.trafficSignalAhead.distM < 85 &&
      t.speedKmh > 16
    ) {
      this.announceEvent('traffic_signal');
      return;
    }

    // 6. Motorcycles & nearby two-wheelers
    if (t.motorcycleNearby && t.speedKmh > 18) {
      this.announceEvent('motorcycle_caution');
      return;
    }

    // 7. Roadside markets
    if (t.marketAheadM !== null && t.marketAheadM < 130 && t.speedKmh > 22) {
      this.announceEvent('roadside_market');
      return;
    }

    // 8. Narrow roads
    if (t.currentRoadType === 'narrow_road' && t.speedKmh > 24) {
      this.announceEvent('narrow_road');
      return;
    }

    // 9. Dangerous turns & sharp curves
    if (t.upcomingCurveSeverity > 0.4 && t.speedKmh > 32) {
      this.announceEvent('dangerous_road');
      return;
    }

    // 10. Road intersections & roundabouts
    if (
      (t.intersectionAheadM !== null && t.intersectionAheadM < 120) ||
      t.currentRoadType === 'roundabout'
    ) {
      this.announceEvent('road_intersection');
      return;
    }

    // 11. Upcoming bus stops, pickup points & terminals
    if (t.busStopAheadM !== null && t.busStopAheadM < 155) {
      if (t.progress01 > 0.85) {
        this.announceEvent('arriving_station', trip.toDistrict.terminalName);
      } else {
        this.announceEvent('next_stop_coming', t.busStopAheadName ?? undefined);
      }
      return;
    }

    // 12. Parking areas ahead
    if (
      t.nearbyParkingBay &&
      !t.nearbyParkingBay.parked &&
      t.nearbyParkingBay.distM < 45 &&
      t.nearbyParkingBay.distM > 10
    ) {
      this.announceEvent('parking_area_ahead');
      return;
    }

    // 13. Toll plaza & heavy traffic advisories
    if (t.tollPlazaAheadM !== null && t.tollPlazaAheadM < 145) {
      if (this.canTrigger('toll_ahead', 22000)) {
        this.speak(
          'সামনে টোল প্লাজা, গতি কমিয়ে টোলের জন্য প্রস্তুত থাকুন।',
          undefined,
          'caution',
          false,
          true
        );
        return;
      }
    }

    if (
      trip.activeEvent?.type === 'traffic_congestion' ||
      trip.activeEvent?.type === 'festival_traffic'
    ) {
      this.announceEvent('heavy_traffic');
      return;
    }

    // 14. Roaming Highway Police Patrol nearby
    if (t.policePatrolNearbyM !== null && t.policePatrolNearbyM < 75 && t.speedKmh > 15) {
      this.announceEvent('police_patrol_nearby');
      return;
    }

    // 15. Side traffic awareness (Balanced / Frequent modes)
    if (this.frequency !== 'minimal' && t.speedKmh > 18) {
      if (t.rightVehicleType && this.canTrigger('right_traffic', cd * 1.4)) {
        this.speak(
          'ডান পাশে গাড়ি আছে, একটু চেপে সাবধানে থাকুন।',
          undefined,
          'caution',
          false,
          true
        );
        return;
      }
      if (t.leftVehicleType && this.canTrigger('left_traffic', cd * 1.4)) {
        this.speak(
          'বাম পাশে গাড়ি আছে, ওভারটেক করার আগে দেখে নিন।',
          undefined,
          'caution',
          false,
          true
        );
        return;
      }
    }

    // 16. Inclement weather / night / bridge / ferry / weigh station / district entry / tunnel
    if (
      t.ferry &&
      (t.ferry.stage === 'approaching' || t.ferry.stage === 'ready_to_board')
    ) {
      this.announceEvent('ferry_approach');
      return;
    }

    if (t.weighStationAheadM !== null && t.weighStationAheadM < 130) {
      this.announceEvent('weigh_station');
      return;
    }

    if (
      (trip.weather === 'flooded_monsoon' ||
        t.currentRoadSurface === 'damaged_asphalt' ||
        t.currentRoadSurface === 'haor_causeway') &&
      t.speedKmh > 38
    ) {
      this.announceEvent('road_surface_alert');
      return;
    }

    if (
      (trip.weather === 'monsoon_rain' || trip.weather === 'winter_fog') &&
      t.speedKmh > 42
    ) {
      this.announceEvent('road_condition');
      return;
    }

    if (
      (trip.weather === 'night_clear' || trip.timeOfDay >= 19 || trip.timeOfDay <= 5.5) &&
      t.speedKmh > 30
    ) {
      this.announceEvent('night_caution');
      return;
    }

    if (t.activeBridgeName && t.activeBridgeName !== this.lastBridgeAnnounced && t.speedKmh > 18) {
      this.lastBridgeAnnounced = t.activeBridgeName;
      this.announceEvent('mega_bridge', t.activeBridgeName);
      return;
    }

    if (
      t.currentDistrictName &&
      t.currentDistrictName !== this.lastDistrictAnnounced &&
      t.progress01 > 0.04
    ) {
      this.lastDistrictAnnounced = t.currentDistrictName;
      this.announceEvent('district_entry', t.currentDistrictName);
      return;
    }

    if (t.currentRoadType === 'bridge' && t.speedKmh > 25) {
      this.announceEvent('bridge_chat');
      return;
    }

    if (t.currentRoadType === 'tunnel' && t.speedKmh > 20) {
      this.announceEvent('tunnel_chat');
      return;
    }

    if (t.fuelPercent < 18 && this.canTrigger('low_fuel', 30000)) {
      this.speak(
        'ওস্তাদ, ডিজেল কমে এসেছে, সামনে পাম্প দেখে তেল নিয়ে নিন।',
        undefined,
        'caution',
        false,
        true
      );
      return;
    }

    // 17. Contextual natural Bengali driving conversations during smooth stretches
    if (
      this.frequency !== 'minimal' &&
      t.speedKmh > 35 &&
      t.progress01 > 0.12 &&
      t.progress01 < 0.9 &&
      this.canTrigger('contextual_chat', this.frequency === 'frequent' ? 28000 : 48000)
    ) {
      if (t.progress01 > 0.48 && t.progress01 < 0.58 && this.canTrigger('halfway_chat', 120000)) {
        this.speak(
          `আমরা ${trip.toDistrict.bnName} যাওয়ার অর্ধেক পথ পার হয়ে এসেছি, সামনে আরও ${t.distanceRemainingKm} কিলোমিটার বাকি।`,
          undefined,
          'info',
          false,
          false
        );
      } else {
        const line = CONTEXTUAL_BN_CONVERSATIONS[this.convoIdx % CONTEXTUAL_BN_CONVERSATIONS.length];
        this.convoIdx++;
        this.speak(line, undefined, 'info', false, false);
      }
    }
  }

  /** Executes a spoken or quick-clicked Bangla command strictly in Bengali voice */
  public handleCommand(rawTranscript: string, t: TelemetrySnapshot, trip: ActiveTripState): boolean {
    const q = rawTranscript.toLowerCase().trim();
    if (!q) return false;

    if (q.includes('ডান') || q.includes('right')) {
      if (t.rightVehicleType) {
        this.speak('হ্যাঁ ওস্তাদ, ডান পাশে একটি গাড়ি আছে, সাবধান।', undefined, 'caution', true);
      } else {
        this.speak('না, ডান পাশ এখন পুরোপুরি পরিষ্কার আছে।', undefined, 'info', true);
      }
      return true;
    }

    if (q.includes('বাম') || q.includes('left')) {
      if (t.leftVehicleType) {
        this.speak('হ্যাঁ, বাম পাশে গাড়ি আছে, চাপবেন না।', undefined, 'caution', true);
      } else {
        this.speak('বাম পাশ এখন ফাঁকা আছে।', undefined, 'info', true);
      }
      return true;
    }

    if (q.includes('সামনে') || q.includes('কী আছে') || q.includes('ahead')) {
      if (t.robberAheadM !== null) {
        this.speak('সামনে ডাকাতির আশঙ্কা আছে, সাবধানে এগিয়ে যান।', undefined, 'alert', true);
      } else if (t.policeCheckpointAheadM !== null) {
        this.speak('সামনে পুলিশ চেকপোস্ট, গতি কমিয়ে দিন।', undefined, 'caution', true);
      } else if (t.frontVehicleDistM !== null) {
        this.speak(
          `সামনে প্রায় ${t.frontVehicleDistM} মিটার দূরে গাড়ি আছে।`,
          undefined,
          t.frontVehicleDistM < 25 ? 'alert' : 'caution',
          true
        );
      } else if (t.tollPlazaAheadM !== null) {
        this.speak(`সামনে ${t.tollPlazaAheadM} মিটারে টোল প্লাজা আছে।`, undefined, 'info', true);
      } else if (t.busStopAheadM !== null) {
        this.speak('সামনে বাস স্টপ, যাত্রী ওঠানোর জন্য প্রস্তুত হন।', undefined, 'info', true);
      } else if (t.upcomingCurveSeverity > 0.35) {
        this.speak('সামনে রাস্তা একটু বিপজ্জনক, সাবধানে গাড়ি চালান।', undefined, 'caution', true);
      } else {
        this.speak('সামনের রাস্তা পরিষ্কার আছে, নিশ্চিন্তে চালান।', undefined, 'info', true);
      }
      return true;
    }

    if (q.includes('স্পিড') || q.includes('গতি') || q.includes('speed')) {
      this.speak(`আমরা এখন ঘণ্টায় ${t.speedKmh} কিলোমিটার গতিতে চলছি।`, undefined, 'info', true);
      return true;
    }

    if (q.includes('দূর') || q.includes('বাকি') || q.includes('distance')) {
      this.speak(
        `${trip.toDistrict.bnName} পৌঁছাতে আর ${t.distanceRemainingKm} কিলোমিটার বাকি আছে।`,
        undefined,
        'info',
        true
      );
      return true;
    }

    if (q.includes('স্টপ') || q.includes('গন্তব্য') || q.includes('stop')) {
      if (t.busStopAheadM !== null) {
        this.speak('সামনে বাস স্টপ, যাত্রী ওঠানোর জন্য প্রস্তুত হন।', undefined, 'info', true);
      } else {
        this.speak(
          `আমাদের গন্তব্য ${trip.toDistrict.bnName}, আর ${t.distanceRemainingKm} কিলোমিটার বাকি।`,
          undefined,
          'info',
          true
        );
      }
      return true;
    }

    if (q.includes('হর্ন') || q.includes('horn') || q.includes('honk')) {
      this.onAction('horn');
      this.speak('হর্ন বাজানো হয়েছে।', undefined, 'info', true);
      return true;
    }

    if (q.includes('ম্যাপ') || q.includes('মানচিত্র') || q.includes('map')) {
      this.onAction('map');
      this.speak('ম্যাপ খোলা হচ্ছে।', undefined, 'info', true);
      return true;
    }

    if (q.includes('পজ') || q.includes('থামাও') || q.includes('pause')) {
      this.speak('গেম পজ করা হয়েছে।', undefined, 'info', true);
      this.onAction('pause');
      return true;
    }

    return false;
  }

  public startVoiceRecognition(
    getTelemetry: () => TelemetrySnapshot,
    getTrip: () => ActiveTripState
  ): boolean {
    if (!this.enabled) return false;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;

    if (!SpeechRec) return false;

    try {
      this.recognition?.stop();
    } catch {
      // ignore
    }

    const rec = new SpeechRec();
    rec.lang = 'bn-BD';
    rec.continuous = false;
    rec.interimResults = false;

    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        const matched = this.handleCommand(transcript, getTelemetry(), getTrip());
        if (!matched) {
          this.speak('দুঃখিত ওস্তাদ, কথাটি বুঝতে পারিনি, আবার বলুন।', undefined, 'info', true);
        }
      }
    };
    rec.onerror = () => this.onListeningChange(false);
    rec.onend = () => this.onListeningChange(false);

    try {
      rec.start();
      this.recognition = rec;
      this.onListeningChange(true);
      return true;
    } catch {
      this.onListeningChange(false);
      return false;
    }
  }

  public stopListening(): void {
    try {
      this.recognition?.stop();
    } catch {
      // ignore
    }
    this.onListeningChange(false);
  }

  public dispose(): void {
    this.clearTimers();
    this.stopListening();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    try {
      this.audioCtx?.close();
    } catch {
      // ignore
    }
  }
}
