"""Bundle chrome-extension/ into a ready-to-upload zip for GitHub Releases or Chrome Web Store."""

import json
import zipfile
from pathlib import Path


def package_extension() -> Path:
    repo_dir = Path(__file__).resolve().parent.parent
    ext_dir = repo_dir / "chrome-extension"
    dist_dir = repo_dir / "dist"
    dist_dir.mkdir(parents=True, exist_ok=True)

    manifest = json.loads((ext_dir / "manifest.json").read_text(encoding="utf-8"))
    version = manifest.get("version", "1.0.0")
    out_zip = dist_dir / f"zynvox-live-captions-v{version}.zip"

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for file_path in sorted(ext_dir.rglob("*")):
            if file_path.is_file():
                zf.write(file_path, arcname=file_path.relative_to(ext_dir).as_posix())

    return out_zip


if __name__ == "__main__":
    archive = package_extension()
    print(f"Packaged Chrome extension: {archive}")
