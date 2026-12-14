#!/usr/bin/env python3
"""
Fetch and optimize domain-relevant recruitment photography into public/images/landing/*.webp.

Provider priority (configured via environment variables or .env):
  1. Pexels API (PEXELS_API_KEY)
  2. Unsplash API (UNSPLASH_ACCESS_KEY)
  3. Google Custom Search JSON API (GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX)

Usage:
  python3 scripts/fetch-media.py
  python3 scripts/fetch-media.py --force
  python3 scripts/fetch-media.py --dry-run
"""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

try:
    from PIL import Image, ImageOps
except ImportError as exc:
    print(
        "Error: Pillow is required. Install with: python3 -m pip install Pillow",
        file=sys.stderr,
    )
    raise SystemExit(1) from exc


ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_DIR = ROOT_DIR / "public" / "images" / "landing"
USER_AGENT = "KuotaKerjaMediaFetcher/1.0 (+https://kuotakerja.com)"


@dataclass(frozen=True)
class MediaSpec:
    filename: str
    queries: tuple[str, ...]
    min_width: int
    min_height: int
    target_width: int
    target_height: int
    description: str


MEDIA_SPECS: tuple[MediaSpec, ...] = (
    MediaSpec(
        filename="hero-operations.webp",
        queries=(
            "corporate human resources team office meeting laptop modern",
            "asian office team recruitment briefing daylight",
            "hr manager reviewing candidates modern office",
        ),
        min_width=1200,
        min_height=750,
        target_width=1600,
        target_height=1000,
        description="Hero recruitment operations backdrop",
    ),
    MediaSpec(
        filename="workflow-whatsapp.webp",
        queries=(
            "person holding smartphone messaging mobile workplace",
            "worker checking smartphone modern lobby",
            "young professional texting smartphone office",
        ),
        min_width=900,
        min_height=600,
        target_width=1200,
        target_height=900,
        description="Candidate WhatsApp screening experience",
    ),
    MediaSpec(
        filename="closing-briefing.webp",
        queries=(
            "hiring manager handshake interview corporate office",
            "asian business executives meeting conference table",
            "corporate onboarding agreement office daylight",
        ),
        min_width=1000,
        min_height=650,
        target_width=1440,
        target_height=960,
        description="Client shortlist & closing briefing",
    ),
)


def load_dotenv_file(env_path: Path) -> None:
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


def http_get_json(url: str, headers: Optional[dict[str, str]] = None) -> dict:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, **(headers or {})},
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def download_image_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=25) as resp:
        content_type = resp.headers.get("Content-Type", "").lower()
        if content_type and not content_type.startswith("image/"):
            raise ValueError(f"Unexpected Content-Type '{content_type}' from {url}")
        return resp.read()


def find_pexels_url(query: str, min_w: int, min_h: int, api_key: str) -> Optional[str]:
    params = urllib.parse.urlencode(
        {"query": query, "per_page": 8, "orientation": "landscape"}
    )
    data = http_get_json(
        f"https://api.pexels.com/v1/search?{params}",
        headers={"Authorization": api_key},
    )
    for photo in data.get("photos", []):
        if photo.get("width", 0) >= min_w and photo.get("height", 0) >= min_h:
            src = photo.get("src", {})
            return src.get("large2x") or src.get("original") or src.get("large")
    return None


def find_unsplash_url(query: str, min_w: int, min_h: int, access_key: str) -> Optional[str]:
    params = urllib.parse.urlencode(
        {"query": query, "per_page": 8, "orientation": "landscape"}
    )
    data = http_get_json(
        f"https://api.unsplash.com/search/photos?{params}",
        headers={"Authorization": f"Client-ID {access_key}"},
    )
    for photo in data.get("results", []):
        if photo.get("width", 0) >= min_w and photo.get("height", 0) >= min_h:
            urls = photo.get("urls", {})
            return urls.get("regular") or urls.get("full")
    return None


def find_google_cse_url(
    query: str, min_w: int, min_h: int, api_key: str, cx: str
) -> Optional[str]:
    params = urllib.parse.urlencode(
        {
            "key": api_key,
            "cx": cx,
            "q": query,
            "searchType": "image",
            "imgSize": "xlarge",
            "imgType": "photo",
            "num": 6,
            "safe": "active",
        }
    )
    data = http_get_json(f"https://www.googleapis.com/customsearch/v1?{params}")
    for item in data.get("items", []):
        img_meta = item.get("image", {})
        if img_meta.get("width", 0) >= min_w and img_meta.get("height", 0) >= min_h:
            return item.get("link")
    return None


def optimize_and_save_webp(raw_bytes: bytes, dest: Path, spec: MediaSpec) -> None:
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img = ImageOps.exif_transpose(img).convert("RGB")
        if img.width < spec.min_width or img.height < spec.min_height:
            raise ValueError(
                f"Downloaded image too small ({img.width}x{img.height} < {spec.min_width}x{spec.min_height})"
            )
        fitted = ImageOps.fit(
            img,
            (spec.target_width, spec.target_height),
            method=Image.Resampling.LANCZOS,
        )
        dest.parent.mkdir(parents=True, exist_ok=True)
        fitted.save(dest, format="WEBP", quality=84, method=6)


def resolve_candidate_url(spec: MediaSpec) -> tuple[Optional[str], Optional[str]]:
    pexels_key = os.environ.get("PEXELS_API_KEY", "").strip()
    unsplash_key = os.environ.get("UNSPLASH_ACCESS_KEY", "").strip()
    google_key = os.environ.get("GOOGLE_CSE_API_KEY", "").strip()
    google_cx = os.environ.get("GOOGLE_CSE_CX", "").strip()

    for query in spec.queries:
        if pexels_key:
            try:
                url = find_pexels_url(query, spec.min_width, spec.min_height, pexels_key)
                if url:
                    return "pexels", url
            except Exception as exc:
                print(f"  [warn] Pexels failed for '{query}': {exc}", file=sys.stderr)

        if unsplash_key:
            try:
                url = find_unsplash_url(query, spec.min_width, spec.min_height, unsplash_key)
                if url:
                    return "unsplash", url
            except Exception as exc:
                print(f"  [warn] Unsplash failed for '{query}': {exc}", file=sys.stderr)

        if google_key and google_cx:
            try:
                url = find_google_cse_url(
                    query, spec.min_width, spec.min_height, google_key, google_cx
                )
                if url:
                    return "google-cse", url
            except Exception as exc:
                print(f"  [warn] Google CSE failed for '{query}': {exc}", file=sys.stderr)

    return None, None


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch & optimize KuotaKerja landing images.")
    parser.add_argument("--force", action="store_true", help="Overwrite existing .webp files")
    parser.add_argument("--dry-run", action="store_true", help="Resolve URLs without writing files")
    args = parser.parse_args()

    load_dotenv_file(ROOT_DIR / ".env")
    load_dotenv_file(ROOT_DIR / ".env.local")

    has_provider = any(
        [
            os.environ.get("PEXELS_API_KEY", "").strip(),
            os.environ.get("UNSPLASH_ACCESS_KEY", "").strip(),
            (
                os.environ.get("GOOGLE_CSE_API_KEY", "").strip()
                and os.environ.get("GOOGLE_CSE_CX", "").strip()
            ),
        ]
    )

    if not has_provider:
        existing = [spec.filename for spec in MEDIA_SPECS if (OUTPUT_DIR / spec.filename).exists()]
        print(
            "No media API key configured (set PEXELS_API_KEY, UNSPLASH_ACCESS_KEY, "
            "or GOOGLE_CSE_API_KEY + GOOGLE_CSE_CX in .env).",
            file=sys.stderr,
        )
        if len(existing) == len(MEDIA_SPECS):
            print(f"Existing optimized local assets intact in {OUTPUT_DIR}: {', '.join(existing)}")
            return 0
        return 1

    failures = 0
    for spec in MEDIA_SPECS:
        dest = OUTPUT_DIR / spec.filename
        if dest.exists() and not args.force:
            print(f"[skip] {spec.filename} already exists (use --force to refresh)")
            continue

        provider, url = resolve_candidate_url(spec)
        if not url:
            print(f"[fail] No matching >= {spec.min_width}x{spec.min_height} image for {spec.filename}", file=sys.stderr)
            failures += 1
            continue

        print(f"[fetch] {spec.filename} via {provider}: {url}")
        if args.dry_run:
            continue

        try:
            raw = download_image_bytes(url)
            optimize_and_save_webp(raw, dest, spec)
            size_kb = dest.stat().st_size // 1024
            print(f"[saved] {dest.relative_to(ROOT_DIR)} ({size_kb} KB)")
        except (urllib.error.URLError, ValueError, OSError) as exc:
            print(f"[error] Failed saving {spec.filename}: {exc}", file=sys.stderr)
            failures += 1

    return 1 if failures > 0 else 0


if __name__ == "__main__":
    raise SystemExit(main())
