import base64
import importlib.resources as resources
import logging

logger = logging.getLogger(__name__)


def get_web_interface_html():
    """Loads the HTML for the web interface using importlib.resources."""
    try:
        with resources.files("zynvox.web").joinpath("live_transcription.html").open("r", encoding="utf-8") as f:
            return f.read()
    except Exception as e:
        logger.error(f"Error loading web interface HTML: {e}")
        return "<html><body><h1>Error loading ZynVox interface</h1></body></html>"


def _svg_data_uri(filename: str) -> str:
    with resources.files("zynvox.web").joinpath("src", filename).open("r", encoding="utf-8") as f:
        svg = f.read()
    return f"data:image/svg+xml;base64,{base64.b64encode(svg.encode('utf-8')).decode('utf-8')}"


def get_inline_ui_html():
    """Returns the complete ZynVox web interface HTML with all assets embedded."""
    try:
        with resources.files("zynvox.web").joinpath("live_transcription.html").open("r", encoding="utf-8") as f:
            html_content = f.read()
        with resources.files("zynvox.web").joinpath("live_transcription.css").open("r", encoding="utf-8") as f:
            css_content = f.read()
        with resources.files("zynvox.web").joinpath("live_transcription.js").open("r", encoding="utf-8") as f:
            js_content = f.read()
        with resources.files("zynvox.web").joinpath("pcm_worklet.js").open("r", encoding="utf-8") as f:
            worklet_code = f.read()
        with resources.files("zynvox.web").joinpath("recorder_worker.js").open("r", encoding="utf-8") as f:
            worker_code = f.read()

        js_content = js_content.replace(
            'await audioContext.audioWorklet.addModule("/web/pcm_worklet.js");',
            'const workletBlob = new Blob([`' + worklet_code + '`], { type: "application/javascript" });\n'
            'const workletUrl = URL.createObjectURL(workletBlob);\n'
            'await audioContext.audioWorklet.addModule(workletUrl);',
        )
        js_content = js_content.replace(
            'recorderWorker = new Worker("/web/recorder_worker.js");',
            'const workerBlob = new Blob([`' + worker_code + '`], { type: "application/javascript" });\n'
            'const workerUrl = URL.createObjectURL(workerBlob);\n'
            'recorderWorker = new Worker(workerUrl);',
        )

        logo_uri = _svg_data_uri("zynvox_logo.svg")
        system_uri = _svg_data_uri("system_mode.svg")
        light_uri = _svg_data_uri("light_mode.svg")
        dark_uri = _svg_data_uri("dark_mode.svg")
        settings_uri = _svg_data_uri("settings.svg")

        html_content = html_content.replace(
            '<link rel="stylesheet" href="live_transcription.css" />',
            f"<style>\n{css_content}\n</style>",
        )
        html_content = html_content.replace(
            '<script src="live_transcription.js"></script>',
            f"<script>\n{js_content}\n</script>",
        )
        html_content = html_content.replace("/web/src/zynvox_logo.svg", logo_uri)
        html_content = html_content.replace("/web/src/system_mode.svg", system_uri)
        html_content = html_content.replace("/web/src/light_mode.svg", light_uri)
        html_content = html_content.replace("/web/src/dark_mode.svg", dark_uri)
        html_content = html_content.replace("web/src/settings.svg", settings_uri)

        return html_content

    except Exception as e:
        logger.error(f"Error creating embedded web interface: {e}")
        return "<html><body><h1>Error loading embedded ZynVox interface</h1></body></html>"


if __name__ == "__main__":
    import pathlib

    import uvicorn
    from fastapi import FastAPI
    from fastapi.responses import HTMLResponse
    from starlette.staticfiles import StaticFiles

    import zynvox.web as webpkg

    app = FastAPI()
    web_dir = pathlib.Path(webpkg.__file__).parent
    app.mount("/web", StaticFiles(directory=str(web_dir)), name="web")

    @app.get("/")
    async def get():
        return HTMLResponse(get_inline_ui_html())

    uvicorn.run(app=app)
