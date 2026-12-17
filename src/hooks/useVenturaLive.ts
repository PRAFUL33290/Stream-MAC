import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AssistantSettings,
  JournalEntry,
  LiveConnectionState,
  ShortcutItem,
} from "../types";
import {
  computeRmsLevel,
  downsampleTo16kHz,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from "../utils/audioPcm";

interface UseVenturaLiveOptions {
  settings: AssistantSettings;
  onAddJournalEntry: (entry: Omit<JournalEntry, "id" | "timestamp">) => void;
}

export function useVenturaLive({
  settings,
  onAddJournalEntry,
}: UseVenturaLiveOptions) {
  const [connectionState, setConnectionState] =
    useState<LiveConnectionState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [screenShareBlockedByIframe, setScreenShareBlockedByIframe] =
    useState(false);
  const [micBlocked, setMicBlocked] = useState(false);
  const [micPermissionState, setMicPermissionState] = useState<
    "prompt" | "granted" | "denied" | "unknown"
  >("unknown");
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>(
    []
  );
  const [selectedMicId, setSelectedMicId] = useState<string>("");
  const [isMicActive, setIsMicActive] = useState(false);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isPttPressed, setIsPttPressed] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [sharedSourceLabel, setSharedSourceLabel] = useState<string>("");
  const [isGeminiSpeaking, setIsGeminiSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [geminiLevel, setGeminiLevel] = useState(0);
  const [liveUserCaption, setLiveUserCaption] = useState("");
  const [liveGeminiCaption, setLiveGeminiCaption] = useState("");
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);

  // Refs to prevent stale closures inside WebSocket / audio / interval callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const frameIntervalRef = useRef<number | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const onAddJournalRef = useRef(onAddJournalEntry);
  onAddJournalRef.current = onAddJournalEntry;

  const isMicMutedRef = useRef(isMicMuted);
  isMicMutedRef.current = isMicMuted;

  const isPttPressedRef = useRef(isPttPressed);
  isPttPressedRef.current = isPttPressed;

  const selectedMicIdRef = useRef(selectedMicId);
  selectedMicIdRef.current = selectedMicId;

  const refreshAudioDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === "audioinput");
      setAudioInputDevices(inputs);
    } catch {
      // ignore enumeration errors
    }
  }, []);

  // Watch browser microphone permission status in real time
  useEffect(() => {
    let active = true;
    let statusObj: PermissionStatus | null = null;

    const checkPerm = async () => {
      if (navigator.permissions?.query) {
        try {
          statusObj = await navigator.permissions.query({
            name: "microphone" as PermissionName,
          });
          if (!active) return;
          setMicPermissionState(statusObj.state);
          if (statusObj.state === "granted") {
            setMicBlocked(false);
            refreshAudioDevices();
          }
          statusObj.onchange = () => {
            if (!active || !statusObj) return;
            setMicPermissionState(statusObj.state);
            if (statusObj.state === "granted") {
              setMicBlocked(false);
              refreshAudioDevices();
            }
          };
        } catch {
          // Safari / browsers without microphone permission query
        }
      }
      refreshAudioDevices();
    };

    checkPerm();
    navigator.mediaDevices?.addEventListener?.("devicechange", refreshAudioDevices);

    return () => {
      active = false;
      if (statusObj) statusObj.onchange = null;
      navigator.mediaDevices?.removeEventListener?.(
        "devicechange",
        refreshAudioDevices
      );
    };
  }, [refreshAudioDevices]);

  const requestMicrophonePermission = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);
    setMicBlocked(false);
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMessage("Le microphone n'est pas pris en charge dans ce navigateur.");
      return false;
    }
    try {
      const tempStream = await navigator.mediaDevices.getUserMedia({
        audio: selectedMicIdRef.current
          ? { deviceId: { ideal: selectedMicIdRef.current } }
          : true,
      });
      tempStream.getTracks().forEach((t) => t.stop());
      setMicPermissionState("granted");
      setMicBlocked(false);
      await refreshAudioDevices();
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setMicPermissionState("denied");
        setMicBlocked(true);
      } else if (name === "NotFoundError") {
        setErrorMessage(
          "Aucun microphone détecté sur ce Mac. Vérifiez Réglages Système > Son > Entrée."
        );
      } else {
        setErrorMessage("Impossible d'accéder au microphone.");
      }
      return false;
    }
  }, [refreshAudioDevices]);

  const userTranscriptBufferRef = useRef("");
  const geminiTranscriptBufferRef = useRef("");
  const speakingTimeoutRef = useRef<number | null>(null);

  const stopPlaybackQueue = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Ignore already stopped nodes
      }
    });
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
    setIsGeminiSpeaking(false);
    setGeminiLevel(0);
  }, []);

  const flushTranscriptBuffers = useCallback(() => {
    const userText = userTranscriptBufferRef.current.trim();
    const geminiText = geminiTranscriptBufferRef.current.trim();

    if (userText && settingsRef.current.autoLogSpeech) {
      onAddJournalRef.current({
        kind: "voice_user",
        title: "Question vocale",
        summary: userText,
      });
    }
    if (geminiText && settingsRef.current.autoLogSpeech) {
      onAddJournalRef.current({
        kind: "voice_gemini",
        title: "Réponse de Ventura Stream",
        summary: geminiText,
      });
    }
    userTranscriptBufferRef.current = "";
    geminiTranscriptBufferRef.current = "";
  }, []);

  const playAudioChunk = useCallback((base64Pcm: string) => {
    let ctx = outputAudioCtxRef.current;
    if (!ctx || ctx.state === "closed") {
      ctx = new AudioContext({ sampleRate: 24000 });
      outputAudioCtxRef.current = ctx;
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const float32 = pcm16Base64ToFloat32(base64Pcm);
    if (!float32.length) return;

    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    setIsGeminiSpeaking(true);
    setGeminiLevel(computeRmsLevel(float32));

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        if (speakingTimeoutRef.current) {
          window.clearTimeout(speakingTimeoutRef.current);
        }
        speakingTimeoutRef.current = window.setTimeout(() => {
          if (activeSourcesRef.current.size === 0) {
            setIsGeminiSpeaking(false);
            setGeminiLevel(0);
          }
        }, 180);
      }
    };
  }, []);

  const captureCurrentScreenFrame = useCallback((): {
    base64: string;
    dataUrl: string;
  } | null => {
    const video = videoElRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return null;
    }
    if (!canvasRef.current) {
      canvasRef.current = document.createElement("canvas");
    }
    const canvas = canvasRef.current;
    const maxWidth = 1024;
    const scale = Math.min(1, maxWidth / video.videoWidth);
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.74);
    const base64 = dataUrl.split(",")[1] || "";
    if (!base64) return null;
    return { base64, dataUrl };
  }, []);

  const stopScreenShare = useCallback(() => {
    if (frameIntervalRef.current !== null) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => {
        track.onended = null;
        track.stop();
      });
      screenStreamRef.current = null;
    }
    setScreenStream(null);
    setIsScreenSharing(false);
    setSharedSourceLabel("");
  }, []);

  const startFrameLoop = useCallback(() => {
    if (frameIntervalRef.current !== null) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    const fps = Math.min(1, settingsRef.current.frameRateFps);
    const intervalMs = Math.max(1000, Math.round(1000 / fps));

    frameIntervalRef.current = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      const frame = captureCurrentScreenFrame();
      if (frame?.base64) {
        ws.send(JSON.stringify({ type: "video", data: frame.base64 }));
      }
    }, intervalMs);
  }, [captureCurrentScreenFrame]);

  const startScreenShare = useCallback(async (): Promise<boolean> => {
    setErrorMessage(null);
    setScreenShareBlockedByIframe(false);
    const wasAlreadySharing = Boolean(screenStreamRef.current);

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErrorMessage(
        "Le partage d'écran n'est pas disponible dans ce navigateur. Collez une capture avec ⌘ V ou importez une image."
      );
      return false;
    }

    // Check Permissions-Policy first so embedded iframes don't trigger a browser console violation
    const docPolicy =
      (
        document as unknown as {
          permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
          featurePolicy?: { allowsFeature?: (name: string) => boolean };
        }
      ).permissionsPolicy ||
      (
        document as unknown as {
          featurePolicy?: { allowsFeature?: (name: string) => boolean };
        }
      ).featurePolicy;

    if (docPolicy?.allowsFeature && !docPolicy.allowsFeature("display-capture")) {
      setScreenShareBlockedByIframe(true);
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: 5, max: 15 },
        },
        audio: false,
      });

      // Detach old stream cleanly without triggering stopScreenShare()
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => {
          t.onended = null;
          t.stop();
        });
      }

      screenStreamRef.current = stream;
      setScreenStream(stream);
      setIsScreenSharing(true);

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        const settings = videoTrack.getSettings() as MediaTrackSettings & {
          displaySurface?: string;
        };
        const surface = settings.displaySurface;
        const rawLabel = (videoTrack.label || "").trim();
        const isGenericId = /^(screen|window|web-contents-media-stream):/i.test(
          rawLabel
        );
        const prettySurface =
          surface === "window"
            ? "Fenêtre sélectionnée"
            : surface === "browser"
            ? "Onglet sélectionné"
            : "Écran entier";
        setSharedSourceLabel(
          rawLabel && !isGenericId ? rawLabel : prettySurface
        );

        videoTrack.onended = () => {
          // Only stop if this track is still the active stream
          if (screenStreamRef.current === stream) {
            stopScreenShare();
          }
        };
      }

      if (videoElRef.current) {
        videoElRef.current.srcObject = stream;
        videoElRef.current.play().catch(() => {});
      }

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        startFrameLoop();
        // Send an immediate frame so Gemini sees the newly chosen window right away
        window.setTimeout(() => {
          const ws = wsRef.current;
          if (!ws || ws.readyState !== WebSocket.OPEN) return;
          const fresh = captureCurrentScreenFrame();
          if (fresh?.base64) {
            ws.send(JSON.stringify({ type: "video", data: fresh.base64 }));
          }
        }, 350);
      }
      return true;
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      const rawMsg = err instanceof Error ? err.message.toLowerCase() : "";
      const isPolicyBlock =
        rawMsg.includes("permissions policy") ||
        rawMsg.includes("disallowed") ||
        rawMsg.includes("feature policy");

      // If user simply cancelled while switching screens, keep existing screen share silently
      if (wasAlreadySharing && name === "NotAllowedError" && !isPolicyBlock) {
        return false;
      }

      if (isPolicyBlock) {
        setScreenShareBlockedByIframe(true);
      } else if (name === "NotAllowedError") {
        if (window.self !== window.top) {
          setScreenShareBlockedByIframe(true);
        } else {
          setErrorMessage(
            "Partage d'écran annulé ou bloqué par le navigateur. Si vous venez d'activer l'autorisation macOS, actualisez la page ou redémarrez Chrome."
          );
        }
      } else {
        setErrorMessage("Impossible de démarrer la capture d'écran.");
      }
      return false;
    }
  }, [captureCurrentScreenFrame, startFrameLoop, stopScreenShare]);

  const stopMicrophone = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== "closed") {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }
    setIsMicActive(false);
    setMicLevel(0);
  }, []);

  const stopSession = useCallback(() => {
    flushTranscriptBuffers();
    if (frameIntervalRef.current !== null) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    stopMicrophone();
    stopPlaybackQueue();
    if (outputAudioCtxRef.current && outputAudioCtxRef.current.state !== "closed") {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    setConnectionState("idle");
    setSessionSeconds(0);
  }, [flushTranscriptBuffers, stopMicrophone, stopPlaybackQueue]);

  const startSession = useCallback(
    async (withScreen = false, options?: { allowNoMic?: boolean }) => {
      const allowNoMic = Boolean(options?.allowNoMic);
      setErrorMessage(null);
      setMicBlocked(false);

      if (connectionState === "connecting" || connectionState === "live") {
        return;
      }

      setConnectionState("connecting");

      // 1. Acquire microphone FIRST while user-click gesture is still active
      //    (calling getDisplayMedia first can cause Chrome --app windows to suppress the mic prompt).
      let micStream: MediaStream | null = null;
      let inputCtx: AudioContext | null = null;

      if (!allowNoMic) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              ...(selectedMicIdRef.current
                ? { deviceId: { ideal: selectedMicIdRef.current } }
                : {}),
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          micStreamRef.current = micStream;
          setIsMicActive(true);
          setMicPermissionState("granted");
          setMicBlocked(false);
          refreshAudioDevices();

          inputCtx = new AudioContext({ sampleRate: 16000 });
          inputAudioCtxRef.current = inputCtx;
          if (inputCtx.state === "suspended") {
            await inputCtx.resume();
          }
        } catch (err) {
          const name = err instanceof Error ? err.name : "";
          stopMicrophone();
          setConnectionState("error");
          if (name === "NotAllowedError" || name === "PermissionDeniedError") {
            setMicPermissionState("denied");
            setMicBlocked(true);
          } else if (name === "NotFoundError") {
            setErrorMessage(
              "Aucun microphone détecté sur ce Mac. Branchez un micro ou vérifiez Réglages Système > Son > Entrée."
            );
          } else {
            setErrorMessage(
              "Impossible d'initialiser le microphone pour la session vocale."
            );
          }
          return;
        }
      }

      // 2. Request screen share AFTER mic permission succeeds
      if (withScreen && !screenStreamRef.current) {
        await startScreenShare();
      }

      try {
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        outputAudioCtxRef.current = outputCtx;
        if (outputCtx.state === "suspended") {
          await outputCtx.resume();
        }

        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const params = new URLSearchParams({
          voice: settingsRef.current.voiceName,
          style: settingsRef.current.style,
        });
        const ws = new WebSocket(
          `${protocol}//${window.location.host}/api/live?${params.toString()}`
        );
        wsRef.current = ws;

        if (micStream && inputCtx) {
          const source = inputCtx.createMediaStreamSource(micStream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (event) => {
            const channelData = event.inputBuffer.getChannelData(0);
            const muted = isMicMutedRef.current;
            const pttMode = settingsRef.current.listeningMode === "push-to-talk";
            const canTransmit = !muted && (!pttMode || isPttPressedRef.current);

            if (!canTransmit) {
              setMicLevel(0);
              return;
            }

            setMicLevel(computeRmsLevel(channelData));

            const activeWs = wsRef.current;
            if (!activeWs || activeWs.readyState !== WebSocket.OPEN) return;

            const pcm16k = downsampleTo16kHz(channelData, inputCtx!.sampleRate);
            const base64 = float32ToPcm16Base64(pcm16k);
            activeWs.send(JSON.stringify({ type: "audio", data: base64 }));
          };

          source.connect(processor);
          // Connect to a silent gain node so onaudioprocess ticks without local feedback
          const silentGain = inputCtx.createGain();
          silentGain.gain.value = 0;
          processor.connect(silentGain);
          silentGain.connect(inputCtx.destination);
        }

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data as string) as {
              type: string;
              data?: string;
              text?: string;
              message?: string;
              payload?: {
                kind?: string;
                title?: string;
                summary?: string;
                steps?: string[];
                shortcuts?: string[];
              };
            };

            if (msg.type === "ready") {
              setConnectionState("live");
              if (screenStreamRef.current) {
                startFrameLoop();
              }
            } else if (msg.type === "audio" && msg.data) {
              playAudioChunk(msg.data);
            } else if (msg.type === "interrupted") {
              stopPlaybackQueue();
            } else if (msg.type === "inputTranscript" && msg.text) {
              userTranscriptBufferRef.current += msg.text;
              setLiveUserCaption(userTranscriptBufferRef.current.trim());
            } else if (msg.type === "outputTranscript" && msg.text) {
              geminiTranscriptBufferRef.current += msg.text;
              setLiveGeminiCaption(geminiTranscriptBufferRef.current.trim());
            } else if (msg.type === "turnComplete") {
              flushTranscriptBuffers();
            } else if (msg.type === "journalStep" && msg.payload) {
              const p = msg.payload;
              const shortcuts: ShortcutItem[] = Array.isArray(p.shortcuts)
                ? p.shortcuts.map((k) => ({ keys: k, action: "Raccourci suggéré" }))
                : [];
              onAddJournalRef.current({
                kind: p.kind === "diagnostic" ? "diagnostic" : "observation",
                title: p.title || "Note d'assistance en direct",
                summary: p.summary || "",
                steps: Array.isArray(p.steps)
                  ? p.steps.map((text, idx) => ({
                      id: `live-step-${Date.now()}-${idx}`,
                      text,
                      done: false,
                    }))
                  : undefined,
                shortcuts: shortcuts.length ? shortcuts : undefined,
              });
            } else if (msg.type === "error") {
              setErrorMessage(msg.message || "Erreur Gemini Live.");
              setConnectionState("error");
            } else if (msg.type === "closed") {
              setConnectionState((prev) => (prev === "live" ? "idle" : prev));
            }
          } catch {
            // ignore malformed JSON
          }
        };

        ws.onerror = () => {
          setErrorMessage("Impossible de joindre le serveur vocal Gemini Live.");
          setConnectionState("error");
        };

        ws.onclose = () => {
          stopMicrophone();
          if (frameIntervalRef.current !== null) {
            window.clearInterval(frameIntervalRef.current);
            frameIntervalRef.current = null;
          }
          setConnectionState((prev) => (prev === "error" ? "error" : "idle"));
        };
      } catch {
        setErrorMessage(
          "Impossible de démarrer la session audio Gemini Live."
        );
        stopMicrophone();
        setConnectionState("error");
      }
    },
    [
      connectionState,
      flushTranscriptBuffers,
      playAudioChunk,
      startFrameLoop,
      startScreenShare,
      stopMicrophone,
      stopPlaybackQueue,
    ]
  );

  const sendLiveImageFrame = useCallback((base64: string): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN || !base64) return false;
    ws.send(JSON.stringify({ type: "video", data: base64 }));
    return true;
  }, []);

  const sendLiveTextPrompt = useCallback(
    (text: string, includeFreshFrame = true): boolean => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      if (includeFreshFrame) {
        const frame = captureCurrentScreenFrame();
        if (frame?.base64) {
          ws.send(JSON.stringify({ type: "video", data: frame.base64 }));
        }
      }
      ws.send(JSON.stringify({ type: "text", text }));
      setLiveUserCaption(text);
      return true;
    },
    [captureCurrentScreenFrame]
  );

  const updateLiveStyle = useCallback((style: AssistantSettings["style"]) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "contextUpdate", style }));
    }
  }, []);

  // Restart frame interval if user changes FPS setting mid-session
  useEffect(() => {
    if (connectionState === "live" && isScreenSharing) {
      startFrameLoop();
    }
  }, [settings.frameRateFps, connectionState, isScreenSharing, startFrameLoop]);

  // Session duration clock
  useEffect(() => {
    if (connectionState !== "live") return;
    const timer = window.setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [connectionState]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopSession();
      stopScreenShare();
    };
  }, [stopScreenShare, stopSession]);

  return {
    connectionState,
    errorMessage,
    screenShareBlockedByIframe,
    micBlocked,
    micPermissionState,
    audioInputDevices,
    selectedMicId,
    setSelectedMicId,
    requestMicrophonePermission,
    clearError: () => {
      setErrorMessage(null);
      setScreenShareBlockedByIframe(false);
      setMicBlocked(false);
    },
    isMicActive,
    isMicMuted,
    setIsMicMuted,
    isPttPressed,
    setIsPttPressed,
    isScreenSharing,
    sharedSourceLabel,
    screenStream,
    isGeminiSpeaking,
    micLevel,
    geminiLevel,
    liveUserCaption,
    liveGeminiCaption,
    sessionSeconds,
    videoElRef,
    startSession,
    stopSession,
    startScreenShare,
    stopScreenShare,
    captureCurrentScreenFrame,
    sendLiveImageFrame,
    sendLiveTextPrompt,
    updateLiveStyle,
  };
}
