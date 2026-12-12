const hasChromeRuntime = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL;
const isExtension = hasChromeRuntime || new URLSearchParams(window.location.search).get("extension") === "1";
if (isExtension) {
  document.documentElement.classList.add('is-extension');
}
const isWebContext = !isExtension;

let isRecording = false;
let websocket = null;
let recorder = null;
let chunkDuration = 100;
let websocketBaseUrl = "ws://localhost:8000/asr";
let websocketUrl = "ws://localhost:8000/asr";
let userClosing = false;
let wakeLock = null;
let startTime = null;
let timerInterval = null;
let audioContext = null;
let analyser = null;
let microphone = null;
let workletNode = null;
let recorderWorker = null;
let waveCanvas = document.getElementById("waveCanvas");
let waveCtx = waveCanvas ? waveCanvas.getContext("2d") : null;
let animationFrame = null;
let waitingForStop = false;
let lastReceivedData = null;
let lastSignature = null;
let availableMicrophones = [];
let selectedMicrophoneId = null;
let serverUseAudioWorklet = null;
let configReadyResolve;
let configReady = new Promise((r) => (configReadyResolve = r));
let outputAudioContext = null;
let audioSource = null;
let captureSourceMode = localStorage.getItem("zynvox_capture_source") || "tab"; // 'tab' | 'mic' (extension)
const LAG_DISPLAY_THRESHOLD = 0.1;

const MAX_RENDERED_LINES = 200;
const RECONNECT_BASE_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 30000;
let reconnectAttempts = 0;
let reconnectTimer = null;
let shouldReconnect = false;
let mediaStream = null;

if (waveCanvas && waveCtx) {
  waveCanvas.width = 72 * (window.devicePixelRatio || 1);
  waveCanvas.height = 28 * (window.devicePixelRatio || 1);
  waveCtx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
}

const statusText = document.getElementById("status");
const recordButton = document.getElementById("recordButton");
const chunkSelector = document.getElementById("chunkSelector");
const websocketInput = document.getElementById("websocketInput");
const sourceLanguageSelect = document.getElementById("sourceLanguageSelect");
const targetLanguageSelect = document.getElementById("targetLanguageSelect");
const linesTranscriptDiv = document.getElementById("linesTranscript");
const emptyStateDiv = document.getElementById("emptyState");
const timerElement = document.querySelector(".timer");
const themeRadios = document.querySelectorAll('input[name="theme"]');
const microphoneSelect = document.getElementById("microphoneSelect");
const settingsToggle = document.getElementById("settingsToggle");
const settingsDiv = document.querySelector(".settings");
const connectionBadge = document.getElementById("connectionBadge");
const connectionText = document.getElementById("connectionText");
const backendValue = document.getElementById("backendValue");
const sourceBadgeValue = document.getElementById("sourceBadgeValue");
const latencyValue = document.getElementById("latencyValue");
const copyTranscriptBtn = document.getElementById("copyTranscriptBtn");
const clearTranscriptBtn = document.getElementById("clearTranscriptBtn");
const captureChips = document.querySelectorAll(".capture-chip");

const translationIcon = `<svg xmlns="http://www.w3.org/2000/svg" height="13px" viewBox="0 -960 960 960" width="13px" fill="currentColor"><path d="m603-202-34 97q-4 11-14 18t-22 7q-20 0-32.5-16.5T496-133l152-402q5-11 15-18t22-7h30q12 0 22 7t15 18l152 403q8 19-4 35.5T868-80q-13 0-22.5-7T831-106l-34-96H603ZM362-401 188-228q-11 11-27.5 11.5T132-228q-11-11-11-28t11-28l174-174q-35-35-63.5-80T190-640h84q20 39 40 68t48 58q33-33 68.5-92.5T484-720H80q-17 0-28.5-11.5T40-760q0-17 11.5-28.5T80-800h240v-40q0-17 11.5-28.5T360-880q17 0 28.5 11.5T400-840v40h240q17 0 28.5 11.5T680-760q0 17-11.5 28.5T640-720h-76q-21 72-63 148t-83 116l96 98-30 82-122-125Zm266 129h144l-72-204-72 204Z"/></svg>`;
const silenceIcon = `<svg xmlns="http://www.w3.org/2000/svg" height="13px" viewBox="0 -960 960 960" width="13px" fill="currentColor"><path d="M514-556 320-752q9-3 19-5.5t21-2.5q66 0 113 47t47 113q0 11-1.5 22t-4.5 22ZM40-200v-32q0-33 17-62t47-44q51-26 115-44t141-18q26 0 49.5 2.5T456-392l-56-54q-9 3-19 4.5t-21 1.5q-66 0-113-47t-47-113q0-11 1.5-21t4.5-19L84-764q-11-11-11-28t11-28q12-12 28.5-12t27.5 12l675 685q11 11 11.5 27.5T816-80q-11 13-28 12.5T759-80L641-200h39q0 33-23.5 56.5T600-120H120q-33 0-56.5-23.5T40-200Z"/></svg>`;
const languageIcon = `<svg xmlns="http://www.w3.org/2000/svg" height="12" viewBox="0 -960 960 960" width="12" fill="currentColor"><path d="M480-80q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-83 31.5-155.5t86-127Q252-817 325-848.5T480-880q83 0 155.5 31.5t127 86q54.5 54.5 86 127T880-480q0 82-31.5 155t-86 127.5q-54.5 54.5-127 86T480-80Z"/></svg>`;
const speakerIcon = `<svg xmlns="http://www.w3.org/2000/svg" height="14px" viewBox="0 -960 960 960" width="14px" fill="currentColor"><path d="M480-480q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 66-47 113t-113 47ZM160-240v-32q0-34 17.5-62.5T224-378q62-31 126-46.5T480-440q66 0 130 15.5T736-378q29 15 46.5 43.5T800-272v32q0 33-23.5 56.5T720-160H240q-33 0-56.5-23.5T160-240Z"/></svg>`;

function setConnectionState(state, label) {
  if (connectionBadge) connectionBadge.setAttribute("data-state", state);
  if (connectionText) connectionText.textContent = label;
}

function getWaveStroke() {
  const styles = getComputedStyle(document.documentElement);
  return styles.getPropertyValue("--wave-stroke").trim() || "#22d3ee";
}

let waveStroke = getWaveStroke();
function updateWaveStroke() {
  waveStroke = getWaveStroke();
}

function applyTheme(pref) {
  if (pref === "light") {
    document.documentElement.setAttribute("data-theme", "light");
  } else if (pref === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  updateWaveStroke();
}

const savedThemePref = localStorage.getItem("themePreference") || "dark";
applyTheme(savedThemePref);
if (themeRadios.length) {
  themeRadios.forEach((r) => {
    r.checked = r.value === savedThemePref;
    r.addEventListener("change", () => {
      if (r.checked) {
        localStorage.setItem("themePreference", r.value);
        applyTheme(r.value);
      }
    });
  });
}

const darkMq = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
const handleOsThemeChange = () => {
  if ((localStorage.getItem("themePreference") || "dark") === "system") updateWaveStroke();
};
if (darkMq && darkMq.addEventListener) {
  darkMq.addEventListener("change", handleOsThemeChange);
}

// Language preference restore
if (sourceLanguageSelect) {
  sourceLanguageSelect.value = localStorage.getItem("zynvox_source_lang") || "auto";
  sourceLanguageSelect.addEventListener("change", () => {
    localStorage.setItem("zynvox_source_lang", sourceLanguageSelect.value);
    rebuildWebSocketUrl();
  });
}
if (targetLanguageSelect) {
  targetLanguageSelect.value = localStorage.getItem("zynvox_target_lang") || "";
  targetLanguageSelect.addEventListener("change", () => {
    localStorage.setItem("zynvox_target_lang", targetLanguageSelect.value);
    rebuildWebSocketUrl();
  });
}

// Extension Tab vs Mic source switcher
function updateCaptureChips() {
  if (!isExtension) {
    if (sourceBadgeValue) sourceBadgeValue.textContent = "Microphone";
    return;
  }
  captureChips.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.source === captureSourceMode);
  });
  if (sourceBadgeValue) {
    sourceBadgeValue.textContent = captureSourceMode === "tab" ? "Tab Audio" : "Microphone";
  }
}

captureChips.forEach((btn) => {
  btn.addEventListener("click", () => {
    captureSourceMode = btn.dataset.source === "mic" ? "mic" : "tab";
    localStorage.setItem("zynvox_capture_source", captureSourceMode);
    updateCaptureChips();
    if (statusText) {
      statusText.textContent =
        captureSourceMode === "tab"
          ? "Capture source set to active browser tab audio."
          : "Capture source set to microphone input.";
    }
  });
});
updateCaptureChips();

async function fetchHealthStatus() {
  if (!isWebContext || !backendValue) return;
  try {
    const res = await fetch("/health");
    if (!res.ok) return;
    const data = await res.json();
    const backend = data.backend || "auto";
    backendValue.textContent = data.ready ? `${backend} (ready)` : backend;
  } catch {
    // ignore
  }
}

async function enumerateMicrophones() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    const devices = await navigator.mediaDevices.enumerateDevices();
    availableMicrophones = devices.filter((device) => device.kind === "audioinput");
    populateMicrophoneSelect();
  } catch (error) {
    if (isWebContext && statusText) {
      statusText.textContent = "Microphone permission needed when you start recording.";
    }
  }
}

function populateMicrophoneSelect() {
  if (!microphoneSelect) return;
  microphoneSelect.innerHTML = '<option value="">Default Microphone</option>';
  availableMicrophones.forEach((device, index) => {
    const option = document.createElement("option");
    option.value = device.deviceId;
    option.textContent = device.label || `Microphone ${index + 1}`;
    microphoneSelect.appendChild(option);
  });

  const savedMicId = localStorage.getItem("selectedMicrophone");
  if (savedMicId && availableMicrophones.some((mic) => mic.deviceId === savedMicId)) {
    microphoneSelect.value = savedMicId;
    selectedMicrophoneId = savedMicId;
  }
}

function handleMicrophoneChange() {
  selectedMicrophoneId = microphoneSelect.value || null;
  localStorage.setItem("selectedMicrophone", selectedMicrophoneId || "");
  if (isRecording) {
    statusText.textContent = "Switching microphone...";
    stopRecording().then(() => setTimeout(toggleRecording, 600));
  }
}

function fmt1(x) {
  const n = Number(x);
  return Number.isFinite(n) ? n.toFixed(1) : x;
}

const host = isExtension ? "localhost" : window.location.hostname || "localhost";
const port = isExtension ? 8000 : window.location.port;
const protocol = !isExtension && window.location.protocol === "https:" ? "wss" : "ws";
const defaultWebSocketUrl = `${protocol}://${host}${port ? ":" + port : ""}/asr`;

websocketBaseUrl = localStorage.getItem("zynvox_ws_url") || defaultWebSocketUrl;
if (websocketInput) websocketInput.value = websocketBaseUrl;

function rebuildWebSocketUrl() {
  try {
    const u = new URL(websocketBaseUrl);
    const srcLang = sourceLanguageSelect ? sourceLanguageSelect.value : "auto";
    const tgtLang = targetLanguageSelect ? targetLanguageSelect.value : "";
    if (srcLang && srcLang !== "auto") u.searchParams.set("language", srcLang);
    else u.searchParams.delete("language");
    if (tgtLang) u.searchParams.set("target_language", tgtLang);
    else u.searchParams.delete("target_language");
    websocketUrl = u.toString();
  } catch {
    websocketUrl = websocketBaseUrl;
  }
}
rebuildWebSocketUrl();

if (websocketInput) {
  websocketInput.addEventListener("change", () => {
    const urlValue = websocketInput.value.trim();
    if (!urlValue.startsWith("ws://") && !urlValue.startsWith("wss://")) {
      statusText.textContent = "Invalid WebSocket URL (must start with ws:// or wss://)";
      setConnectionState("error", "Invalid URL");
      return;
    }
    websocketBaseUrl = urlValue;
    localStorage.setItem("zynvox_ws_url", websocketBaseUrl);
    rebuildWebSocketUrl();
    statusText.textContent = "Server WebSocket URL updated.";
    setConnectionState("standby", "Ready");
  });
}

function setupWebSocket() {
  rebuildWebSocketUrl();
  configReady = new Promise((r) => (configReadyResolve = r));
  setConnectionState("connecting", "Connecting...");

  return new Promise((resolve, reject) => {
    try {
      websocket = new WebSocket(websocketUrl);
    } catch (error) {
      statusText.textContent = "Invalid WebSocket URL. Please check Settings.";
      setConnectionState("error", "Error");
      reject(error);
      return;
    }

    websocket.onopen = () => {
      statusText.textContent = "Connected to ZynVox server.";
      setConnectionState("connected", "Connected");
      resolve();
    };

    websocket.onclose = () => {
      if (userClosing) {
        if (waitingForStop) {
          statusText.textContent = "Finalized transcription.";
          if (lastReceivedData) {
            renderLinesWithBuffer(
              lastReceivedData.lines || [],
              lastReceivedData.buffer_diarization || "",
              lastReceivedData.buffer_transcription || "",
              lastReceivedData.buffer_translation || "",
              0,
              0,
              true
            );
          }
        }
        setConnectionState("standby", "Standby");
      } else if (shouldReconnect && isRecording) {
        websocket = null;
        setConnectionState("reconnecting", "Reconnecting...");
        scheduleReconnect();
        return;
      } else {
        statusText.textContent = "Disconnected from ZynVox server.";
        setConnectionState("standby", "Disconnected");
        if (isRecording) stopRecording();
      }
      isRecording = false;
      waitingForStop = false;
      userClosing = false;
      lastReceivedData = null;
      websocket = null;
      updateUI();
    };

    websocket.onerror = () => {
      statusText.textContent = "Unable to connect to ZynVox server.";
      setConnectionState("error", "Error");
      reject(new Error("Error connecting to WebSocket"));
    };

    websocket.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "config") {
        serverUseAudioWorklet = !!data.useAudioWorklet;
        const transport = serverUseAudioWorklet ? "PCM" : "WebM";
        setConnectionState("connected", `Live · ${transport}`);
        statusText.textContent = serverUseAudioWorklet
          ? "Streaming raw PCM audio (AudioWorklet)."
          : "Streaming WebM audio frames.";
        if (configReadyResolve) configReadyResolve();
        return;
      }

      if (data.type === "error") {
        statusText.textContent = data.error || "Transcription error.";
        setConnectionState("error", "Error");
        return;
      }

      if (data.type === "diff" || data.type === "snapshot") return;

      if (data.type === "ready_to_stop") {
        waitingForStop = false;
        if (lastReceivedData) {
          renderLinesWithBuffer(
            lastReceivedData.lines || [],
            lastReceivedData.buffer_diarization || "",
            lastReceivedData.buffer_transcription || "",
            lastReceivedData.buffer_translation || "",
            0,
            0,
            true
          );
        }
        statusText.textContent = "Transcription complete. Ready when you are.";
        setConnectionState("standby", "Standby");
        recordButton.disabled = false;
        if (websocket) websocket.close();
        return;
      }

      lastReceivedData = data;
      let translationStatus = document.getElementById("translationStatus");
      if (!translationStatus) {
        translationStatus = document.createElement("p");
        translationStatus.id = "translationStatus";
        translationStatus.setAttribute("role", "status");
        statusText.insertAdjacentElement("afterend", translationStatus);
      }
      translationStatus.textContent = data.translation_error || "";
      translationStatus.hidden = !data.translation_error;

      const {
        lines = [],
        buffer_transcription = "",
        buffer_diarization = "",
        buffer_translation = "",
        remaining_time_transcription = 0,
        remaining_time_transcription_processing = null,
        remaining_time_transcription_policy = null,
        remaining_time_diarization = 0,
        status = "active_transcription",
      } = data;

      const totalLag = Math.max(
        Number(remaining_time_transcription_processing ?? remaining_time_transcription ?? 0),
        0
      );
      if (latencyValue) latencyValue.textContent = `${fmt1(totalLag)}s`;

      renderLinesWithBuffer(
        lines,
        buffer_diarization,
        buffer_transcription,
        buffer_translation,
        remaining_time_diarization,
        remaining_time_transcription,
        false,
        status,
        remaining_time_transcription_processing,
        remaining_time_transcription_policy
      );
    };
  });
}

function startMediaRecorder(stream) {
  try {
    recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
  } catch (e) {
    recorder = new MediaRecorder(stream);
  }
  recorder.ondataavailable = (e) => {
    if (websocket && websocket.readyState === WebSocket.OPEN && e.data && e.data.size > 0) {
      websocket.send(e.data);
    }
  };
  recorder.start(chunkDuration);
}

function scheduleReconnect() {
  if (!shouldReconnect || reconnectTimer) return;
  const backoff = Math.min(
    RECONNECT_BASE_DELAY_MS * Math.pow(2, reconnectAttempts),
    RECONNECT_MAX_DELAY_MS
  );
  const delay = backoff + Math.random() * 250;
  reconnectAttempts++;
  statusText.textContent = `Reconnecting (attempt ${reconnectAttempts})...`;
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (!shouldReconnect) return;
    try {
      await setupWebSocket();
      reconnectAttempts = 0;
      lastSignature = null;
      if (!serverUseAudioWorklet && mediaStream) {
        if (recorder) {
          try { recorder.stop(); } catch (e) {}
        }
        startMediaRecorder(mediaStream);
      }
    } catch {
      scheduleReconnect();
    }
  }, delay);
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function renderLinesWithBuffer(
  lines,
  buffer_diarization,
  buffer_transcription,
  buffer_translation,
  remaining_time_diarization,
  remaining_time_transcription,
  isFinalizing = false,
  current_status = "active_transcription",
  remaining_time_transcription_processing = null,
  remaining_time_transcription_policy = null
) {
  if (emptyStateDiv) {
    const hasAnyContent =
      (lines && lines.length > 0) ||
      !!buffer_transcription ||
      !!buffer_diarization ||
      !!buffer_translation;
    emptyStateDiv.hidden = hasAnyContent;
  }

  if (current_status === "no_audio_detected") {
    linesTranscriptDiv.innerHTML =
      "<p style='text-align: center; color: var(--muted); margin-top: 20px;'><em>Waiting for speech...</em></p>";
    return;
  }

  const showLoading = !isFinalizing && (lines || []).some((it) => it.speaker == 0);
  const computeLag = remaining_time_transcription_processing ?? remaining_time_transcription;
  const policyLag = remaining_time_transcription_policy ?? 0;
  const showComputeLag = !isFinalizing && computeLag > LAG_DISPLAY_THRESHOLD;
  const showPolicyLag = !isFinalizing && policyLag > LAG_DISPLAY_THRESHOLD;
  const showDiaLag = !isFinalizing && !!buffer_diarization && remaining_time_diarization > 0;

  const signature = JSON.stringify({
    lines: (lines || []).map((it) => ({
      speaker: it.speaker,
      text: it.text,
      translation: it.translation,
      start: it.start,
      end: it.end,
      detected_language: it.detected_language,
    })),
    buffer_transcription: buffer_transcription || "",
    buffer_diarization: buffer_diarization || "",
    buffer_translation: buffer_translation,
    status: current_status,
    showLoading,
    showComputeLag,
    showPolicyLag,
    showDiaLag,
    isFinalizing: !!isFinalizing,
  });

  if (lastSignature === signature) {
    const c = document.querySelector(".lag-compute-value");
    if (c) c.textContent = fmt1(computeLag);
    const p = document.querySelector(".lag-policy-value");
    if (p) p.textContent = fmt1(policyLag);
    const d = document.querySelector(".lag-diarization-value");
    if (d) d.textContent = fmt1(remaining_time_diarization);
    const ld = document.querySelector(".loading-diarization-value");
    if (ld) ld.textContent = fmt1(remaining_time_diarization);
    return;
  }
  lastSignature = signature;

  const effectiveLines =
    (lines || []).length === 0 && (buffer_transcription || buffer_diarization)
      ? [{ speaker: 1, text: "" }]
      : lines || [];

  const hiddenCount = Math.max(0, effectiveLines.length - MAX_RENDERED_LINES);
  const visibleLines = hiddenCount > 0 ? effectiveLines.slice(hiddenCount) : effectiveLines;

  const linesHtml = visibleLines
    .map((item, idx) => {
      if (item.speaker === -2) {
        const tInfo = item.start !== undefined && item.end !== undefined ? ` ${escapeHtml(item.start)} - ${escapeHtml(item.end)}` : "";
        return `<div class="silence">${silenceIcon}<span>Silence${tInfo}</span></div>`;
      }

      let timeInfo = "";
      if (item.start !== undefined && item.end !== undefined) {
        timeInfo = ` ${escapeHtml(item.start)} - ${escapeHtml(item.end)}`;
      }

      let speakerLabel = "";
      if (item.speaker == 0 && !isFinalizing) {
        speakerLabel = `<span class="loading"><span class="spinner"></span><span>Diarizing (<span class="loading-diarization-value">${fmt1(
          remaining_time_diarization
        )}</span>s)</span></span>`;
      } else if (item.speaker !== 0) {
        const spkNum = escapeHtml(item.speaker || 1);
        speakerLabel = `<span class="speaker-pill" data-speaker="${spkNum}">${speakerIcon}<span>Speaker ${spkNum}</span><span id="timeInfo">${timeInfo}</span></span>`;
        if (item.detected_language) {
          speakerLabel += `<span class="label_language">${languageIcon}<span>${escapeHtml(item.detected_language)}</span></span>`;
        }
      }

      let currentLineText = escapeHtml(item.text);

      if (idx === visibleLines.length - 1) {
        if (!isFinalizing) {
          if (showComputeLag) {
            speakerLabel += `<span class="label_compute" title="Audio awaiting decode"><span class="spinner"></span><span><span class="lag-compute-value">${fmt1(computeLag)}</span>s</span></span>`;
          }
          if (showPolicyLag) {
            speakerLabel += `<span class="label_policy" title="Streaming holdback"><span class="spinner"></span><span>Policy <span class="lag-policy-value">${fmt1(policyLag)}</span>s</span></span>`;
          }
          if (buffer_diarization && remaining_time_diarization) {
            speakerLabel += `<span class="label_diarization"><span class="spinner"></span><span>Dia <span class="lag-diarization-value">${fmt1(remaining_time_diarization)}</span>s</span></span>`;
          }
        }

        if (buffer_diarization) {
          currentLineText += isFinalizing
            ? (currentLineText && buffer_diarization.trim() ? " " : "") + escapeHtml(buffer_diarization.trim())
            : `<span class="buffer_diarization">${escapeHtml(buffer_diarization)}</span>`;
        }
        if (buffer_transcription) {
          currentLineText += isFinalizing
            ? (currentLineText && buffer_transcription.trim() ? " " : "") + escapeHtml(buffer_transcription.trim())
            : `<span class="buffer_transcription">${escapeHtml(buffer_transcription)}</span>`;
        }
      }

      let translationContent = item.translation ? escapeHtml(item.translation.trim()) : "";
      if (idx === visibleLines.length - 1 && buffer_translation) {
        const piece = isFinalizing
          ? escapeHtml(buffer_translation)
          : `<span class="buffer_translation">${escapeHtml(buffer_translation)}</span>`;
        translationContent += piece;
      }

      const translationHtml =
        translationContent.trim().length > 0
          ? `<div class="label_translation">${translationIcon}<span class="translation_text">${translationContent}</span></div>`
          : "";

      if (currentLineText.trim().length === 0 && !speakerLabel && !translationHtml) return "";

      return `
        <article class="transcript-card">
          <div class="card-meta">${speakerLabel}</div>
          <div class="textcontent">${currentLineText}</div>
          ${translationHtml}
        </article>`;
    })
    .join("");

  const hiddenNotice =
    hiddenCount > 0
      ? `<p class="hidden-lines-notice">${hiddenCount} earlier turns collapsed</p>`
      : "";
  linesTranscriptDiv.innerHTML = hiddenNotice + linesHtml;
  const transcriptContainer = document.querySelector(".transcript-container");
  if (transcriptContainer) {
    transcriptContainer.scrollTo({ top: transcriptContainer.scrollHeight, behavior: "smooth" });
  }
}

function updateTimer() {
  if (!startTime || !timerElement) return;
  const elapsed = Math.floor((Date.now() - startTime) / 1000);
  const minutes = Math.floor(elapsed / 60).toString().padStart(2, "0");
  const seconds = (elapsed % 60).toString().padStart(2, "0");
  timerElement.textContent = `${minutes}:${seconds}`;
}

function drawWaveform() {
  if (!analyser || !waveCtx || !waveCanvas) return;
  const dpr = window.devicePixelRatio || 1;
  const w = waveCanvas.width / dpr;
  const h = waveCanvas.height / dpr;
  const bufferLength = analyser.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);
  analyser.getByteTimeDomainData(dataArray);

  waveCtx.clearRect(0, 0, w, h);
  waveCtx.lineWidth = 1.6;
  waveCtx.strokeStyle = waveStroke;
  waveCtx.beginPath();

  const sliceWidth = w / bufferLength;
  let x = 0;
  for (let i = 0; i < bufferLength; i++) {
    const v = dataArray[i] / 128.0;
    const y = (v * h) / 2;
    if (i === 0) waveCtx.moveTo(x, y);
    else waveCtx.lineTo(x, y);
    x += sliceWidth;
  }
  waveCtx.lineTo(w, h / 2);
  waveCtx.stroke();
  animationFrame = requestAnimationFrame(drawWaveform);
}

async function getMicrophoneStream() {
  const audioConstraints = selectedMicrophoneId
    ? { audio: { deviceId: { exact: selectedMicrophoneId } } }
    : { audio: true };
  return navigator.mediaDevices.getUserMedia(audioConstraints);
}

async function startRecording() {
  try {
    try {
      wakeLock = await navigator.wakeLock.request("screen");
    } catch {}

    let stream;
    if (hasChromeRuntime && captureSourceMode === "tab") {
      try {
        stream = await new Promise((resolve, reject) => {
          chrome.tabCapture.capture({ audio: true }, (s) => {
            if (s) resolve(s);
            else reject(new Error(chrome.runtime?.lastError?.message || "Tab capture failed"));
          });
        });
        try {
          outputAudioContext = new (window.AudioContext || window.webkitAudioContext)();
          audioSource = outputAudioContext.createMediaStreamSource(stream);
          audioSource.connect(outputAudioContext.destination);
        } catch {}
        if (sourceBadgeValue) sourceBadgeValue.textContent = "Tab Audio";
        statusText.textContent = "Capturing active browser tab audio.";
      } catch (tabErr) {
        stream = await getMicrophoneStream();
        if (sourceBadgeValue) sourceBadgeValue.textContent = "Microphone (fallback)";
        statusText.textContent = "Tab capture unavailable; streaming microphone audio.";
      }
    } else {
      stream = await getMicrophoneStream();
      if (sourceBadgeValue) sourceBadgeValue.textContent = "Microphone";
    }

    mediaStream = stream;
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    microphone = audioContext.createMediaStreamSource(stream);
    microphone.connect(analyser);

    if (serverUseAudioWorklet) {
      if (!audioContext.audioWorklet) throw new Error("AudioWorklet not supported");
      await audioContext.audioWorklet.addModule("/web/pcm_worklet.js");
      workletNode = new AudioWorkletNode(audioContext, "pcm-forwarder", {
        numberOfInputs: 1,
        numberOfOutputs: 0,
        channelCount: 1,
      });
      microphone.connect(workletNode);

      recorderWorker = new Worker("/web/recorder_worker.js");
      recorderWorker.postMessage({
        command: "init",
        config: { sampleRate: audioContext.sampleRate },
      });

      recorderWorker.onmessage = (e) => {
        if (websocket && websocket.readyState === WebSocket.OPEN) {
          websocket.send(e.data.buffer);
        }
      };

      workletNode.port.onmessage = (e) => {
        const data = e.data;
        const ab = data instanceof ArrayBuffer ? data : data.buffer;
        recorderWorker.postMessage({ command: "record", buffer: ab }, [ab]);
      };
    } else {
      startMediaRecorder(stream);
    }

    startTime = Date.now();
    timerInterval = setInterval(updateTimer, 1000);
    drawWaveform();

    isRecording = true;
    shouldReconnect = true;
    updateUI();
  } catch (err) {
    if (window.location.hostname === "0.0.0.0") {
      statusText.textContent = "Microphone blocked on 0.0.0.0 — open http://localhost:8000 instead.";
    } else {
      statusText.textContent = "Microphone permission required or device unavailable.";
    }
    setConnectionState("error", "Mic Error");
  }
}

async function stopRecording() {
  if (wakeLock) {
    try { await wakeLock.release(); } catch {}
    wakeLock = null;
  }

  shouldReconnect = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  reconnectAttempts = 0;

  userClosing = true;
  waitingForStop = true;

  if (websocket && websocket.readyState === WebSocket.OPEN) {
    websocket.send(new Blob([], { type: "audio/webm" }));
    statusText.textContent = "Finalizing remaining audio...";
  } else {
    waitingForStop = false;
    userClosing = false;
    if (websocket) {
      try { websocket.close(); } catch {}
      websocket = null;
    }
  }

  if (recorder) {
    try { recorder.stop(); } catch {}
    recorder = null;
  }
  if (recorderWorker) {
    recorderWorker.terminate();
    recorderWorker = null;
  }
  if (workletNode) {
    try { workletNode.port.onmessage = null; } catch {}
    try { workletNode.disconnect(); } catch {}
    workletNode = null;
  }
  if (microphone) {
    microphone.disconnect();
    microphone = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
  analyser = null;

  if (audioContext && audioContext.state !== "closed") {
    try { await audioContext.close(); } catch {}
    audioContext = null;
  }
  if (audioSource) {
    audioSource.disconnect();
    audioSource = null;
  }
  if (outputAudioContext && outputAudioContext.state !== "closed") {
    try { await outputAudioContext.close(); } catch {}
    outputAudioContext = null;
  }
  if (animationFrame) {
    cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  if (timerElement) timerElement.textContent = "00:00";
  startTime = null;

  isRecording = false;
  updateUI();
}

async function toggleRecording() {
  if (!isRecording) {
    if (waitingForStop) return;
    try {
      if (websocket && websocket.readyState === WebSocket.OPEN) {
        await configReady;
        await startRecording();
      } else {
        await setupWebSocket();
        await configReady;
        await startRecording();
      }
    } catch {
      statusText.textContent = "Could not connect to WebSocket or capture audio.";
      setConnectionState("error", "Disconnected");
    }
  } else {
    stopRecording();
  }
}

function updateUI() {
  recordButton.classList.toggle("recording", isRecording);
  recordButton.disabled = waitingForStop;
  if (!isRecording && !waitingForStop) {
    if (!statusText.textContent) statusText.textContent = "Click Start Listening to stream audio locally.";
  }
}

if (copyTranscriptBtn) {
  copyTranscriptBtn.addEventListener("click", async () => {
    const cards = Array.from(linesTranscriptDiv.querySelectorAll(".textcontent"));
    const txt = cards.map((el) => el.innerText.trim()).filter(Boolean).join("\n");
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      copyTranscriptBtn.textContent = "Copied";
      setTimeout(() => { copyTranscriptBtn.textContent = "Copy"; }, 1400);
    } catch {}
  });
}

if (clearTranscriptBtn) {
  clearTranscriptBtn.addEventListener("click", () => {
    linesTranscriptDiv.innerHTML = "";
    lastSignature = null;
    if (emptyStateDiv) emptyStateDiv.hidden = false;
  });
}

if (recordButton) recordButton.addEventListener("click", toggleRecording);
if (microphoneSelect) microphoneSelect.addEventListener("change", handleMicrophoneChange);
if (settingsToggle && settingsDiv) {
  settingsToggle.addEventListener("click", () => {
    settingsDiv.classList.toggle("visible");
    settingsToggle.classList.toggle("active");
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  fetchHealthStatus();
  if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      availableMicrophones = devices.filter((d) => d.kind === "audioinput");
      if (availableMicrophones.some((d) => d.label)) populateMicrophoneSelect();
    } catch {}
  }
});

if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
  navigator.mediaDevices.addEventListener("devicechange", enumerateMicrophones);
}

if (hasChromeRuntime) {
  async function checkAndRequestPermissions() {
    try {
      const micPermission = await navigator.permissions.query({ name: "microphone" });
      const permissionDisplay = document.getElementById("audioPermission");
      if (permissionDisplay) permissionDisplay.innerText = `MICROPHONE: ${micPermission.state}`;
    } catch {}
  }
  void checkAndRequestPermissions();
}
