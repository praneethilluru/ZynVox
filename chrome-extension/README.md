# ZynVox Live Captions (Chrome Extension)

Capture live browser tab audio or microphone input and stream it to a local **ZynVox** server for ultra-low-latency transcription, speaker diarization, and real-time translation.

## Quick Setup

1. Start the local ZynVox server:
   ```bash
   zynvox --model base --language en
   ```
2. From the repository root, sync web UI assets into the extension folder (already pre-synced in this checkout):
   ```bash
   python scripts/sync_extension.py
   ```
3. Open `chrome://extensions` in Google Chrome, enable **Developer mode**, click **Load unpacked**, and select the `chrome-extension/` folder.
4. Click the **ZynVox Live Captions** toolbar icon, verify the server URL (`ws://localhost:8000/asr`), select **Tab Audio** or **Mic**, pick source/target languages, and click **Start Listening**.
