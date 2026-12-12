<div align="center">

<img src="./zynvox/web/src/zynvox_logo.svg" alt="ZynVox Logo" width="88" height="88" />

# ZynVox

**Ultra-low-latency local speech-to-text, speaker diarization, and real-time translation.**

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-22D3EE.svg?style=flat-square)](./LICENSE)
[![Python](https://img.shields.io/badge/Python-3.11--3.13-0D1322?style=flat-square&logo=python&logoColor=22D3EE)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Server-FastAPI%20%2B%20WebSockets-0D1322?style=flat-square&logo=fastapi&logoColor=22D3EE)](https://fastapi.tiangolo.com/)
[![Chrome Extension](https://img.shields.io/badge/Extension-Manifest%20V3-6366F1?style=flat-square&logo=googlechrome&logoColor=white)](#chrome-extension-zynvox-live-captions)

[Features](#key-features) · [Architecture](#architecture-overview) · [Quick Start](#installation--quick-start) · [CLI Reference](#cli-usage) · [APIs](#api-endpoints) · [Chrome Extension](#chrome-extension-zynvox-live-captions) · [Docker](#docker-deployment) · [License](#license)

</div>

---

## Key Features

- **Streaming ASR Engine:** Real-time chunk & native token streaming across Faster-Whisper, Whisper (SimulStreaming / LocalAgreement), MLX Whisper, Voxtral, Qwen3-ASR, Canary, and FunASR backends.
- **Speaker Diarization:** Live multi-speaker attribution powered by Sortformer and Diart with distinct color-coded speaker pills and monotonic timestamps.
- **Real-Time Translation:** Simultaneous translation via in-process NLLB, MLX translation models, or streaming AlignAtt4LLM sidecars selectable globally or per WebSocket session (`?target_language=...`).
- **Dark-Mode Web Studio:** Built-in FastAPI web UI (`http://localhost:8000`) featuring live waveform visualization, AudioWorklet raw PCM streaming, speaker turn cards, translation previews, and live compute/policy latency indicators.
- **Drop-In API Compatibility:** Exposes OpenAI REST (`/v1/audio/transcriptions`), OpenAI Realtime (`/v1/realtime`), Deepgram WebSocket (`/v1/listen`), native WebSocket (`/asr`), Wyoming protocol, and MCP stdio tooling (`zynvox mcp`).
- **Chrome Extension:** Manifest V3 **ZynVox Live Captions** popup supporting browser tab audio capture, microphone input, configurable server URL, and source/target language controls.

---

## Architecture Overview

```text
Audio Input (Browser Mic / Chrome Tab / Local File / Agent)
   │
   ├──▶ Silero VAD & Adaptive Chunking
   │       │
   │       ├──▶ ASR Backend (SimulStreaming / LocalAgreement / Native Streaming)
   │       ├──▶ Speaker Diarization (Sortformer / Diart)
   │       └──▶ Real-Time Translation (NLLB / MLX / AlignAtt)
   │
   └──▶ Output Transports
           ├── Web Studio & Native WebSocket (/asr)
           ├── OpenAI Realtime (/v1/realtime) & REST (/v1/audio/transcriptions)
           ├── Deepgram Compatible (/v1/listen)
           ├── Wyoming Server & MCP stdio (zynvox mcp)
           └── Chrome Extension Popup (ZynVox Live Captions)
```

---

## Installation & Quick Start

### Prerequisites

- **Python** `3.11` – `3.13`
- **FFmpeg** installed and available on `PATH` (required for container audio formats)

### Editable Local Install

```bash
# Clone or enter the ZynVox repository, then install in editable mode
pip install -e .
```

Or using `uv`:

```bash
uv venv --python 3.12
uv pip install -e .
```

Optional extras:

```bash
pip install -e ".[cpu]"                  # CPU Torch runtime
pip install -e ".[cu129]"                # CUDA 12.9 GPU runtime
pip install -e ".[translation]"          # NLLB simultaneous translation
pip install -e ".[diarization-sortformer]" # NVIDIA Sortformer speaker diarization
pip install -e ".[mcp,listen]"           # MCP server + local microphone capture
```

---

## CLI Usage

Start the ZynVox server and open **http://localhost:8000** in your browser:

```bash
# Show all commands and options
zynvox --help

# Start FastAPI server with base English model
zynvox --model base --language en

# Start with speaker diarization + low-latency PCM worklet + translation
zynvox --model small --language en --diarization --target-language es --pcm-input

# Live microphone transcription in terminal
zynvox listen --model base --language en

# Offline file transcription and subtitle generation
zynvox transcribe audio.wav
zynvox transcribe --format srt audio.wav -o subtitles.srt

# List available backends and local models
zynvox models

# Download or remove models offline
zynvox pull base
zynvox rm base

# Run diagnostics & dependency check
zynvox check
zynvox diagnose audio.wav

# Start MCP stdio server for LLM agents
zynvox mcp --model base --language en
```

---

## API Endpoints

Once the server is running on `http://localhost:8000`:

| Endpoint | Protocol | Description |
| :--- | :--- | :--- |
| `/` | `HTTP GET` | Built-in **ZynVox** dark-mode Web Studio UI |
| `/health` | `HTTP GET` | Server health, backend name, and readiness status |
| `/asr` | `WebSocket` | Native ZynVox real-time stream (`?language=&target_language=&mode=full\|diff`) |
| `/v1/realtime` | `WebSocket` | OpenAI Realtime API-compatible transcription session |
| `/v1/listen` | `WebSocket` | Deepgram-compatible live transcription endpoint |
| `/v1/audio/transcriptions` | `HTTP POST` | OpenAI-compatible REST audio transcription (`json`, `verbose_json`, `diarized_json`, `text`, `srt`, `vtt`) |
| `/v1/models` | `HTTP GET` | Active model metadata |

Example OpenAI-compatible REST call:

```bash
curl -X POST http://localhost:8000/v1/audio/transcriptions \
  -F file=@audio.wav \
  -F response_format=json
```

---

## Chrome Extension (ZynVox Live Captions)

Capture live audio directly from Chrome tabs or your microphone:

1. Start the local ZynVox server:
   ```bash
   zynvox --model base --language en
   ```
2. *(Optional if editing frontend assets)* Sync web UI files to `chrome-extension/`:
   ```bash
   python scripts/sync_extension.py
   ```
3. Open `chrome://extensions` in Google Chrome.
4. Enable **Developer mode** (top-right toggle).
5. Click **Load unpacked** and choose the [`chrome-extension/`](./chrome-extension) directory.
6. Click **ZynVox Live Captions** from your Chrome toolbar, configure the WebSocket URL (`ws://localhost:8000/asr`), choose **Tab Audio** or **Mic**, select Source/Target languages, and click **Start Listening**.

---

## Docker Deployment

```bash
# Build and launch CPU service
docker compose up zynvox-cpu

# Build and launch GPU service with Sortformer diarization
docker compose up zynvox-gpu-sortformer
```

Or build directly:

```bash
docker build -t zynvox:cpu -f Dockerfile.cpu .
docker run --rm -p 8000:8000 zynvox:cpu
```

---

## Testing

```bash
pip install -e ".[test]"
pytest
```

---

## License & Attribution

**ZynVox** is developed and maintained by **Praneeth Reddy Illuru** and licensed under the **GNU General Public License v3.0 or later (`GPL-3.0-or-later`)**. See [LICENSE](./LICENSE), [LICENSE-APACHE-2.0](./LICENSE-APACHE-2.0), and [NOTICE](./NOTICE) for full license terms and upstream Apache-2.0 attributions.
