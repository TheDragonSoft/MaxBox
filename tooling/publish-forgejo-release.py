#!/usr/bin/env python3
"""Packages release megabox.exe into Portable ZIP + SHA256SUMS.txt and publishes
an idempotent Forgejo Release via Forgejo's REST API (/api/v1/repos/.../releases)."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import uuid
import zipfile
from pathlib import Path


def resolve_token() -> str:
    for env_name in ("FORGEJO_TOKEN", "GITHUB_TOKEN"):
        val = os.environ.get(env_name, "").strip()
        if val:
            return val
    token_file = Path.home() / ".config" / "forgejo" / "token"
    if token_file.is_file():
        val = token_file.read_text(encoding="utf-8").strip()
        if val:
            return val
    raise SystemExit("Missing Forgejo API token (set FORGEJO_TOKEN/GITHUB_TOKEN or ~/.config/forgejo/token).")


def extract_changelog_notes(changelog_path: Path, tag: str) -> str:
    version = tag.lstrip("v")
    if changelog_path.is_file():
        text = changelog_path.read_text(encoding="utf-8")
        pattern = re.compile(
            rf"^##\s+\[?{re.escape(version)}\]?[^\n]*\n(.*?)(?=^##\s+|\Z)",
            re.MULTILINE | re.DOTALL,
        )
        match = pattern.search(text)
        if match:
            body = match.group(1).strip()
            if body:
                return body
    return f"MegaBox release `{tag}` (Windows x64 Portable build cross-compiled on `devbox-host`)."


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def api_request(
    method: str,
    url: str,
    token: str,
    *,
    json_body: dict | None = None,
    raw_body: bytes | None = None,
    content_type: str | None = None,
    timeout: int = 120,
) -> tuple[int, bytes]:
    headers = {
        "Authorization": f"token {token}",
        "Accept": "application/json",
    }
    data = raw_body
    if json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        headers["Content-Type"] = "application/json"
    elif content_type:
        headers["Content-Type"] = content_type

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as err:
        return err.code, err.read()


def encode_multipart_file(field_name: str, filename: str, file_bytes: bytes) -> tuple[bytes, str]:
    boundary = f"----MegaBoxForgejoBoundary{uuid.uuid4().hex}"
    head = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{field_name}"; filename="{filename}"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode("utf-8")
    tail = f"\r\n--{boundary}--\r\n".encode("utf-8")
    return head + file_bytes + tail, f"multipart/form-data; boundary={boundary}"


def stage_assets(exe_path: Path, stage_dir: Path, tag: str) -> list[Path]:
    if not exe_path.is_file():
        raise SystemExit(f"Release binary not found: {exe_path}")

    zip_path = stage_dir / f"megabox-{tag}-portable-win64.zip"
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        zf.write(exe_path, arcname="megabox.exe")
        zf.writestr("portable.txt", "Portable mode enabled\n")

    standalone_exe = stage_dir / f"megabox-{tag}-win64.exe"
    standalone_exe.write_bytes(exe_path.read_bytes())

    assets = [zip_path, standalone_exe]
    sums_lines = [f"{sha256_file(p)}  {p.name}" for p in assets]
    sums_path = stage_dir / "SHA256SUMS.txt"
    sums_path.write_text("\n".join(sums_lines) + "\n", encoding="utf-8")
    assets.append(sums_path)
    return assets


def main() -> None:
    parser = argparse.ArgumentParser(description="Publish MegaBox release assets to Forgejo Releases.")
    parser.add_argument("--tag", required=True, help="Git tag to publish (e.g. v0.2.1)")
    parser.add_argument("--exe", required=True, help="Path to release megabox.exe")
    parser.add_argument("--changelog", default="CHANGELOG.md", help="Path to CHANGELOG.md")
    parser.add_argument(
        "--repo",
        default=os.environ.get("GITHUB_REPOSITORY", "GordyTheKat/MegaBox"),
        help="Owner/repo slug on Forgejo",
    )
    parser.add_argument(
        "--api-url",
        default=os.environ.get("FORGEJO_API_URL")
        or os.environ.get("GITHUB_API_URL")
        or "http://192.168.2.212:3000/api/v1",
        help="Forgejo API v1 base URL",
    )
    args = parser.parse_args()

    token = resolve_token()
    api_base = args.api_url.rstrip("/")
    repo = args.repo.strip("/")
    tag = args.tag.strip()
    notes = extract_changelog_notes(Path(args.changelog), tag)

    # 1. Get or create Forgejo Release for this tag
    tag_url = f"{api_base}/repos/{repo}/releases/tags/{urllib.parse.quote(tag, safe='')}"
    status, body = api_request("GET", tag_url, token)
    if status == 200:
        release = json.loads(body.decode("utf-8"))
        rel_id = release["id"]
        patch_url = f"{api_base}/repos/{repo}/releases/{rel_id}"
        p_status, p_body = api_request(
            "PATCH",
            patch_url,
            token,
            json_body={"name": f"MegaBox {tag}", "body": notes, "draft": False, "prerelease": False},
        )
        if p_status not in (200, 201):
            raise SystemExit(f"Failed updating Forgejo release {rel_id}: HTTP {p_status}: {p_body.decode('utf-8', 'replace')}")
        release = json.loads(p_body.decode("utf-8"))
        print(f"Updated existing Forgejo release id={rel_id} ({release.get('html_url')})")
    elif status == 404:
        create_url = f"{api_base}/repos/{repo}/releases"
        c_status, c_body = api_request(
            "POST",
            create_url,
            token,
            json_body={
                "tag_name": tag,
                "name": f"MegaBox {tag}",
                "body": notes,
                "draft": False,
                "prerelease": False,
            },
        )
        if c_status not in (200, 201):
            raise SystemExit(f"Failed creating Forgejo release for {tag}: HTTP {c_status}: {c_body.decode('utf-8', 'replace')}")
        release = json.loads(c_body.decode("utf-8"))
        rel_id = release["id"]
        print(f"Created Forgejo release id={rel_id} ({release.get('html_url')})")
    else:
        raise SystemExit(f"Unexpected response querying release {tag}: HTTP {status}: {body.decode('utf-8', 'replace')}")

    existing_assets = {a["name"]: a["id"] for a in (release.get("assets") or [])}

    # 2. Stage & upload release assets idempotently
    with tempfile.TemporaryDirectory(prefix="megabox-forgejo-rel-") as tmp:
        assets = stage_assets(Path(args.exe), Path(tmp), tag)
        for asset_path in assets:
            if asset_path.name in existing_assets:
                del_url = f"{api_base}/repos/{repo}/releases/{rel_id}/assets/{existing_assets[asset_path.name]}"
                api_request("DELETE", del_url, token)

            payload, ctype = encode_multipart_file("attachment", asset_path.name, asset_path.read_bytes())
            up_url = (
                f"{api_base}/repos/{repo}/releases/{rel_id}/assets?"
                + urllib.parse.urlencode({"name": asset_path.name})
            )
            u_status, u_body = api_request("POST", up_url, token, raw_body=payload, content_type=ctype)
            if u_status not in (200, 201):
                raise SystemExit(
                    f"Failed uploading release asset {asset_path.name}: HTTP {u_status}: "
                    f"{u_body.decode('utf-8', 'replace')}"
                )
            uploaded = json.loads(u_body.decode("utf-8"))
            print(f"  [UPLOADED] {uploaded.get('name')} ({uploaded.get('size')} bytes)")

    print(f"Forgejo Release ready: {release.get('html_url')}")


if __name__ == "__main__":
    main()
