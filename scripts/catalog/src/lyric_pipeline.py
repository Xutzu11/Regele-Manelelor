#!/usr/bin/env python3
"""
Production Lyric-Cut Extraction Pipeline v3 for Regele Manelelor ("Continuă Versul").

Upgrades in v3 for multi-hour large-scale runs:
  - Coordinator-side polite LRCLIB lookup (--require-lrclib skips non-LRCLIB songs in ~0.25s
    with ZERO Demucs/Whisper/Gemini cost, and caches official lrclib_lyrics right in SQLite!)
  - Batched TEXT-ONLY Gemini structuring (--gemini-batch 5 => 5x fewer API calls!)
  - --max-audio budget (caps how many audio-analyzed songs to process in a continuous run)
  - 100% incremental checkpointing into data/regele.db (resumable across runs)
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import math
import multiprocessing as mp
import os
import re
import sqlite3
import subprocess
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

# ─────────────────────────────────────────────────────────────────────────────
# Romanian normalization & Artist T1-T7 weights (mirrors apps/server/src/db/artistWeights.ts)
# ─────────────────────────────────────────────────────────────────────────────

TIER_WEIGHTS = {
    "T1": 2.6,
    "T2": 2.0,
    "T3": 1.55,
    "T4": 1.2,
    "T5": 0.9,
    "T6": 0.65,
    "T7": 0.4,
}

TIER_SETS = [
    ("T1", {"florin salam", "nicolae guta", "tzanca uraganu", "tzanca", "tanca uraganu"}),
    (
        "T2",
        {
            "adrian minune",
            "adrian copilul minune",
            "copilul minune",
            "bogdan dlp",
            "bogdan de la ploiesti",
            "vali vijelie",
            "costel biju",
            "denisa",
            "iuly neamtu",
        },
    ),
    (
        "T3",
        {
            "dani mocanu",
            "leo de la rosiori",
            "adi de la valcea",
            "liviu guta",
            "babasha",
            "mr juve",
            "mrjuve",
            "juvel",
            "susanu",
            "play aj",
            "play a j",
            "asu",
            "costi",
            "costi ionita",
            "bodo",
        },
    ),
    (
        "T4",
        {
            "luis gabriel",
            "jador",
            "georgiana lobont",
            "sorin copilul de aur",
            "copilul de aur",
            "ionut cercel",
            "carmen de la salciua",
            "nikolas sax",
            "culita sterp",
            "jean de la craiova",
            "florinel",
            "ioana",
            "florinel si ioana",
            "florin peste",
            "cocos de la calarasi",
            "blondu de la timisoara",
            "laura vass",
            "florin cercel",
            "ticy",
            "claudia",
            "babi minune",
            "lele",
            "nek",
            "alex botea",
            "theo rose",
            "alex velea",
            "don genove",
            "desanto",
            "de santo",
            "dani printul banatului",
        },
    ),
    (
        "T5",
        {
            "nicu paleru",
            "printesa de aur",
            "cristi dules",
            "petrica cercel",
            "stana izbasa",
            "alex pustiu",
            "boby",
            "bobby",
            "sorinel pustiu",
            "alex de la orastie",
            "edy talent",
            "nikolas",
            "mihaita piticu",
            "romeo fantastik",
            "miraj tzunami",
            "miraj tsunami",
            "gheboasa",
            "denis nuca",
            "rares",
            "dan ciotoi",
            "generic",
            "formatia generic",
            "nicoleta guta",
            "sorina",
            "vladuta lupau",
            "johny romano",
            "andrei banuta",
            "connect r",
            "connectr",
            "gya",
        },
    ),
    (
        "T6",
        {
            "cristian rizescu",
            "liviu pustiu",
            "carmen serban",
            "dan armeanca",
            "puiu codreanu",
            "armin nicoara",
            "denis ramniceanu",
            "marius olandezu",
            "marius de la focsani",
            "narcisa",
            "letty",
            "betty salam",
            "lino golden",
            "azur",
            "demarco",
            "de marco",
        },
    ),
]

COLIND_RE = re.compile(
    r"\b(colind|colinde|colindam|craciun|lerui|domn\s+domn|mos\s+craciun|steaua\s+sus|"
    r"florile\s+dalbe|betleem|iesle|iisus|isus|hristos|plugusor|sorcova)\b",
    re.IGNORECASE,
)
REMIX_LIVE_RE = re.compile(
    r"\b(remix|live|instrumental|karaoke|acoustic|acustic|cover|slowed|sped up)\b",
    re.IGNORECASE,
)
WHISPER_HALLUCINATION_RE = re.compile(
    r"(mulțumim\s+pentru\s+vizionare|multumim\s+pentru\s+vizionare|subtitrare|"
    r"muzica\s+de\s+intro|muzică\s+de\s+intro|abonați-vă|abonati-va|amara\.org|"
    r"următoarea\s+mea\s+rețetă|urmatoarea\s+mea\s+reteta|va\s+multumesc\s+pentru)",
    re.IGNORECASE,
)

DEEZER_MIN_BYTES = 340_000
ITUNES_MIN_BYTES = 200_000
GEMINI_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
    "gemini-3.1-flash-lite-preview",
]
GEMINI_MODEL = GEMINI_MODELS[0]


def normalize_ro(text: str) -> str:
    if not text:
        return ""
    s = unicodedata.normalize("NFD", text.lower())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = re.sub(r"[^a-z0-9\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def clean_words(text: str) -> list[str]:
    return [w for w in normalize_ro(text).split() if w]


def word_overlap_ratio(a: str, b: str) -> float:
    wa, wb = set(clean_words(a)), set(clean_words(b))
    if not wa or not wb:
        return 0.0
    return len(wa & wb) / min(len(wa), len(wb))


def word_f1_ratio(a: str, b: str) -> float:
    wa, wb = set(clean_words(a)), set(clean_words(b))
    if not wa or not wb:
        return 0.0
    inter = len(wa & wb)
    return (2.0 * inter) / (len(wa) + len(wb))


def has_shared_ngram(a: str, b: str, n: int = 3) -> bool:
    wa, wb = clean_words(a), clean_words(b)
    if len(wa) < n or len(wb) < n:
        return False
    ngrams_a = {tuple(wa[i : i + n]) for i in range(len(wa) - n + 1)}
    for i in range(len(wb) - n + 1):
        if tuple(wb[i : i + n]) in ngrams_a:
            return True
    return False


def title_similarity(a: str, b: str) -> float:
    na, nb = normalize_ro(a), normalize_ro(b)
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    if na in nb or nb in na:
        return min(len(na), len(nb)) / max(len(na), len(nb)) * 0.95 + 0.05
    return word_f1_ratio(na, nb)


def score_single_artist(raw_name: str) -> float:
    norm = normalize_ro(raw_name)
    if not norm:
        return TIER_WEIGHTS["T7"]
    for tier, names in TIER_SETS:
        if norm in names:
            return TIER_WEIGHTS[tier]
    return TIER_WEIGHTS["T7"]


def get_artist_weight(artists: list[str], artist_display: str, title: str) -> float:
    if COLIND_RE.search(normalize_ro(title)):
        return TIER_WEIGHTS["T6"]
    best = TIER_WEIGHTS["T7"]
    for a in artists:
        best = max(best, score_single_artist(a))
    if best == TIER_WEIGHTS["T7"] and artist_display:
        for part in re.split(r"\s*(?:&|,|\bfeat\.?|\bft\.?|\bcu\b|\bx\b)\s*", artist_display, flags=re.I):
            best = max(best, score_single_artist(part))
    return best


def load_env(repo_root: Path) -> None:
    env_path = repo_root / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k = k.strip()
        v = v.strip().strip('"').strip("'")
        if k and k not in os.environ:
            os.environ[k] = v


def http_get_bytes(url: str, timeout: float = 15.0) -> bytes | None:
    req = urllib.request.Request(url, headers={"User-Agent": "RegeleManelelor/1.0 (https://regelemanelelor.ro)"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            if resp.status != 200:
                return None
            return resp.read()
    except Exception:
        return None


def http_get_json_retry(url: str, timeout: float = 10.0, retries: int = 3) -> Any | None:
    req = urllib.request.Request(url, headers={"User-Agent": "RegeleManelelor/1.0 (https://regelemanelelor.ro)"})
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode("utf-8"))
                return None
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
                continue
            return None
        except Exception:
            if attempt < retries - 1:
                time.sleep(1.0)
                continue
            return None
    return None


# ─────────────────────────────────────────────────────────────────────────────
# Audio Resolution + Polite Coordinator-side LRCLIB Lookup
# ─────────────────────────────────────────────────────────────────────────────


def get_primary_artist(song: dict[str, Any]) -> str:
    artists = song.get("artists") or []
    if artists:
        return artists[0]
    return re.split(r"[,&]|feat\.?", song["artist_display"], flags=re.I)[0].strip()


def resolve_deezer_preview(song: dict[str, Any]) -> dict[str, Any] | None:
    track_id = (
        song["external_id"]
        if song["audio_provider"] == "deezer"
        else song["fallback_external_id"] if song["fallback_provider"] == "deezer" else None
    )
    if not track_id:
        return None
    data = http_get_json_retry(f"https://api.deezer.com/track/{urllib.parse.quote(str(track_id))}", 10.0, 2)
    if not isinstance(data, dict) or not data.get("preview"):
        return None
    raw = http_get_bytes(data["preview"], 15.0)
    if not raw or len(raw) < DEEZER_MIN_BYTES:
        return None
    return {
        "provider": "deezer",
        "preview_url": data["preview"],
        "itunes_track_id": None,
        "bytes": raw,
    }


def resolve_itunes_preview(song: dict[str, Any]) -> dict[str, Any] | None:
    stored_url = song.get("itunes_preview_url")
    if stored_url:
        raw = http_get_bytes(stored_url, 15.0)
        if raw and len(raw) >= ITUNES_MIN_BYTES:
            tid = (
                song["external_id"]
                if song["audio_provider"] == "itunes"
                else song["fallback_external_id"] if song["fallback_provider"] == "itunes" else None
            )
            return {
                "provider": "itunes",
                "preview_url": stored_url,
                "itunes_track_id": str(tid) if tid else None,
                "bytes": raw,
            }

    primary_artist = get_primary_artist(song)
    q = urllib.parse.quote(f"{song['title']} {primary_artist}")
    data = http_get_json_retry(
        f"https://itunes.apple.com/search?term={q}&country=ro&media=music&entity=song&limit=6", 10.0, 2
    )
    results = (data or {}).get("results") if isinstance(data, dict) else None
    if not results:
        return None

    target_title = song["title"]
    target_artist = normalize_ro(primary_artist)
    target_is_special = bool(REMIX_LIVE_RE.search(target_title))

    best = None
    best_score = 0.0
    for r in results:
        purl = r.get("previewUrl")
        tname = r.get("trackName") or ""
        if not purl or not tname:
            continue
        if not target_is_special and REMIX_LIVE_RE.search(tname):
            continue
        cleaned = re.sub(r"\s*\((?:feat\.?|ft\.?|cu)[^)]*\)", "", tname, flags=re.I).strip()
        tsim = max(title_similarity(tname, target_title), title_similarity(cleaned, target_title))
        if tsim < 0.72:
            continue
        cand_artist = normalize_ro(r.get("artistName") or "")
        artist_ok = (
            target_artist in cand_artist
            or cand_artist in target_artist
            or word_overlap_ratio(cand_artist, song["artist_display"]) >= 0.5
        )
        if not artist_ok:
            continue
        if tsim > best_score:
            best_score = tsim
            best = {
                "preview_url": purl,
                "itunes_track_id": str(r["trackId"]) if r.get("trackId") else None,
            }

    if not best:
        return None
    raw = http_get_bytes(best["preview_url"], 15.0)
    if not raw or len(raw) < ITUNES_MIN_BYTES:
        return None
    return {
        "provider": "itunes",
        "preview_url": best["preview_url"],
        "itunes_track_id": best["itunes_track_id"],
        "bytes": raw,
    }


class LrclibClient:
    """Polite sequential LRCLIB client (runs in coordinator only => zero burst rate-limiting)."""

    def __init__(self, min_gap_sec: float = 0.20):
        self.min_gap_sec = min_gap_sec
        self.last_req_at = 0.0

    def _pace(self) -> None:
        elapsed = time.time() - self.last_req_at
        if elapsed < self.min_gap_sec:
            time.sleep(self.min_gap_sec - elapsed)
        self.last_req_at = time.time()

    def fetch(self, song: dict[str, Any]) -> str | None:
        primary_artist = get_primary_artist(song)
        clean_title = re.sub(r"\s*\([^)]*\)", "", song["title"]).strip()
        urls = [
            "https://lrclib.net/api/search?track_name="
            + urllib.parse.quote(song["title"])
            + "&artist_name="
            + urllib.parse.quote(primary_artist),
            "https://lrclib.net/api/search?q=" + urllib.parse.quote(f"{clean_title} {primary_artist}"),
        ]
        target_artist = normalize_ro(primary_artist)
        for url in urls:
            self._pace()
            items = http_get_json_retry(url, 8.0, 3)
            if not isinstance(items, list) or not items:
                continue
            best_lyrics = None
            best_score = 0.0
            for item in items:
                plain = (item.get("plainLyrics") or "").strip()
                if len(plain) < 60:
                    continue
                tname = item.get("trackName") or ""
                tsim = max(title_similarity(tname, song["title"]), title_similarity(tname, clean_title))
                if tsim < 0.72:
                    continue
                cand_artist = normalize_ro(item.get("artistName") or "")
                artist_ok = (
                    target_artist in cand_artist
                    or cand_artist in target_artist
                    or word_overlap_ratio(cand_artist, song["artist_display"]) >= 0.5
                )
                if not artist_ok:
                    continue
                if tsim > best_score:
                    best_score = tsim
                    best_lyrics = plain
            if best_lyrics:
                return best_lyrics
        return None


# ─────────────────────────────────────────────────────────────────────────────
# Worker Process: Demucs Vocal Separation + faster-whisper + Vocal-RMS Refinement
# ─────────────────────────────────────────────────────────────────────────────

_WORKER_DEMUCS = None
_WORKER_VOCAL_IDX = 3
_WORKER_WHISPER = None


def _init_audio_worker(threads_per_worker: int) -> None:
    global _WORKER_DEMUCS, _WORKER_VOCAL_IDX, _WORKER_WHISPER
    os.environ["OMP_NUM_THREADS"] = str(threads_per_worker)
    os.environ["MKL_NUM_THREADS"] = str(threads_per_worker)
    import torch
    from demucs.pretrained import get_model
    from faster_whisper import WhisperModel

    torch.set_num_threads(threads_per_worker)
    _WORKER_DEMUCS = get_model("htdemucs").eval()
    _WORKER_VOCAL_IDX = _WORKER_DEMUCS.sources.index("vocals")
    _WORKER_WHISPER = WhisperModel(
        "large-v3-turbo",
        device="cpu",
        compute_type="int8",
        cpu_threads=threads_per_worker,
    )


def _decode_stereo_44k(raw_bytes: bytes) -> np.ndarray:
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", "pipe:0", "-ac", "2", "-ar", "44100", "-f", "f32le", "pipe:1"],
        input=raw_bytes,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=True,
    )
    return np.frombuffer(proc.stdout, dtype=np.float32).reshape(-1, 2).T.copy()


def _separate_vocals_16k(stereo_44k: np.ndarray) -> np.ndarray:
    import torch
    from demucs.apply import apply_model

    wav_t = torch.from_numpy(stereo_44k)
    ref = wav_t.mean(0)
    std = ref.std() + 1e-8
    mean = ref.mean()
    wav_norm = (wav_t - mean) / std
    with torch.no_grad():
        sources = apply_model(
            _WORKER_DEMUCS, wav_norm[None], shifts=0, split=True, overlap=0.1, progress=False
        )[0]
    vocals_44k = (sources[_WORKER_VOCAL_IDX] * std + mean).mean(0).numpy().astype(np.float32)

    proc = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-f",
            "f32le",
            "-ar",
            "44100",
            "-ac",
            "1",
            "-i",
            "pipe:0",
            "-ar",
            "16000",
            "-ac",
            "1",
            "-f",
            "f32le",
            "pipe:1",
        ],
        input=vocals_44k.tobytes(),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=True,
    )
    return np.frombuffer(proc.stdout, dtype=np.float32).copy()


def _compute_rms_25ms(vocals_16k: np.ndarray) -> list[float]:
    hop = 400  # 25ms at 16kHz
    n_frames = len(vocals_16k) // hop
    if n_frames <= 0:
        return []
    frames = vocals_16k[: n_frames * hop].reshape(n_frames, hop)
    rms = np.sqrt(np.mean(frames * frames, axis=1))
    return [round(float(x), 4) for x in rms]


def _refine_word_timestamps_with_rms(
    words: list[dict[str, Any]], rms_25ms: list[float]
) -> list[dict[str, Any]]:
    if not rms_25ms:
        return words
    n = len(rms_25ms)

    def idx_at(sec: float) -> int:
        return max(0, min(n - 1, int(round(sec / 0.025))))

    refined: list[dict[str, Any]] = []
    for i, w in enumerate(words):
        s = float(w["start"])
        e = float(w["end"])
        dur = e - s

        if dur > 0.45:
            i_start = idx_at(s)
            i_end = idx_at(max(s + 0.05, e - 0.12))
            if i_end > i_start + 3:
                seg_rms = rms_25ms[i_start : i_end + 1]
                tail_start = idx_at(max(s, e - 0.25))
                tail_end = idx_at(min(30.0, e + 0.05))
                tail_peak = max(rms_25ms[tail_start : tail_end + 1]) if tail_end >= tail_start else 0.1

                thresh = max(0.042, 0.30 * tail_peak)
                last_valley_rel = None
                for rel in range(len(seg_rms) - 1, -1, -1):
                    if seg_rms[rel] <= thresh:
                        last_valley_rel = rel
                        break

                if last_valley_rel is not None and tail_peak >= 0.065:
                    onset_thresh = max(0.055, 0.38 * tail_peak)
                    onset_rel = last_valley_rel
                    for rel in range(last_valley_rel, len(seg_rms)):
                        if seg_rms[rel] >= onset_thresh:
                            onset_rel = rel
                            break
                    new_s = round((i_start + onset_rel) * 0.025, 2)
                    if s < new_s <= e - 0.10:
                        s = new_s

        if refined and s < refined[-1]["end"]:
            s = max(s, refined[-1]["start"] + 0.05)
        if e <= s + 0.04:
            e = round(min(29.98, s + 0.08), 2)

        refined.append(
            {
                "idx": i,
                "start": round(s, 2),
                "end": round(e, 2),
                "word": w["word"],
                "prob": round(float(w.get("prob", 0.5)), 2),
            }
        )
    return refined


def _analyze_preview_acoustic(preview: dict[str, Any]) -> dict[str, Any]:
    t0 = time.time()
    stereo = _decode_stereo_44k(preview["bytes"])
    vocals_16k = _separate_vocals_16k(stereo)
    t_demucs = time.time() - t0

    rms_25ms = _compute_rms_25ms(vocals_16k)
    n_26 = min(len(rms_25ms), int(26.0 / 0.025))
    active_sec_0_26 = sum(1 for v in rms_25ms[:n_26] if v > 0.025) * 0.025

    first_active_sec = 30.0
    streak = 0
    for idx, v in enumerate(rms_25ms):
        if v > 0.030:
            streak += 1
            if streak >= 14:
                first_active_sec = round((idx - 13) * 0.025, 2)
                break
        else:
            streak = 0

    if active_sec_0_26 < 11.0 or first_active_sec > 11.0:
        return {
            "ok": False,
            "reason": f"instrumental/late_vocals (active={active_sec_0_26:.1f}s, first={first_active_sec:.1f}s)",
            "provider": preview["provider"],
            "t_demucs": round(t_demucs, 1),
            "t_whisper": 0.0,
        }

    t1 = time.time()
    try:
        segs, _ = _WORKER_WHISPER.transcribe(
            vocals_16k,
            language="ro",
            word_timestamps=True,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 200},
            condition_on_previous_text=False,
            beam_size=3,
        )
        segs = list(segs)
    except Exception:
        segs, _ = _WORKER_WHISPER.transcribe(
            vocals_16k,
            language="ro",
            word_timestamps=True,
            vad_filter=False,
            condition_on_previous_text=False,
            beam_size=3,
        )
        segs = list(segs)
    t_whisper = time.time() - t1

    raw_words: list[dict[str, Any]] = []
    for seg in segs:
        seg_text = (seg.text or "").strip()
        if not seg_text or WHISPER_HALLUCINATION_RE.search(seg_text):
            continue
        if seg.no_speech_prob and seg.no_speech_prob > 0.85:
            continue
        for w in seg.words or []:
            wt = (w.word or "").strip()
            if not wt or w.start >= 29.85:
                continue
            raw_words.append(
                {
                    "start": float(w.start),
                    "end": float(min(29.98, max(w.end, w.start + 0.05))),
                    "word": wt,
                    "prob": float(getattr(w, "probability", 0.5)),
                }
            )

    words_before_28 = [w for w in raw_words if w["start"] < 28.0]
    span_sec = (
        (words_before_28[-1]["end"] - words_before_28[0]["start"]) if len(words_before_28) >= 2 else 0.0
    )
    if len(words_before_28) < 22 or span_sec < 12.5:
        return {
            "ok": False,
            "reason": f"too_few_words (words={len(words_before_28)}, span={span_sec:.1f}s)",
            "provider": preview["provider"],
            "t_demucs": round(t_demucs, 1),
            "t_whisper": round(t_whisper, 1),
        }

    refined_words = _refine_word_timestamps_with_rms(raw_words, rms_25ms)
    return {
        "ok": True,
        "provider": preview["provider"],
        "preview_url": preview["preview_url"],
        "itunes_track_id": preview["itunes_track_id"],
        "words": refined_words,
        "rms_25ms": rms_25ms,
        "first_active_sec": first_active_sec,
        "active_sec": round(active_sec_0_26, 1),
        "t_demucs": round(t_demucs, 1),
        "t_whisper": round(t_whisper, 1),
    }


def analyze_song_audio_worker(song: dict[str, Any], lrclib: str | None) -> dict[str, Any]:
    """Runs inside a worker process: resolves primary/fallback audio + Demucs + Whisper + RMS."""
    providers = ["itunes", "deezer"] if song["audio_provider"] == "itunes" else ["deezer", "itunes"]
    candidates: list[dict[str, Any]] = []
    notes: list[str] = []

    for prov in providers:
        preview = resolve_deezer_preview(song) if prov == "deezer" else resolve_itunes_preview(song)
        if not preview:
            notes.append(f"{prov}:no_audio")
            continue
        res = _analyze_preview_acoustic(preview)
        if res["ok"]:
            candidates.append(res)
            if len(res["words"]) >= 38 and res["words"][0]["start"] <= 4.5:
                break
        else:
            notes.append(f"{prov}:{res['reason']}")

    return {
        "song": song,
        "lrclib": lrclib,
        "candidates": candidates,
        "notes": notes,
    }


# ─────────────────────────────────────────────────────────────────────────────
# Coordinator: Batched Gemini Text-Only Structuring + Strict Cut Selector
# ─────────────────────────────────────────────────────────────────────────────


class DailyQuotaExceeded(Exception):
    pass


class GeminiTextStructurer:
    def __init__(self, api_key: str, models: list[str] | None = None, min_gap_sec: float = 5.0):
        self.api_key = api_key
        self.models = list(models or GEMINI_MODELS)
        self.model_idx = 0
        self.min_gap_sec = min_gap_sec
        self.last_call_at = 0.0
        self.api_calls = 0

    @property
    def model(self) -> str:
        return self.models[self.model_idx]

    def _wait_slot(self) -> None:
        elapsed = time.time() - self.last_call_at
        if elapsed < self.min_gap_sec:
            time.sleep(self.min_gap_sec - elapsed)
        self.last_call_at = time.time()

    def _call_gemini(self, prompt: str) -> Any | None:
        payload = json.dumps(
            {
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "temperature": 0.1,
                },
            }
        ).encode("utf-8")

        for attempt in range(6):
            self._wait_slot()
            self.api_calls += 1
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model}:generateContent?key={self.api_key}"
            req = urllib.request.Request(
                url,
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=60.0) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
                raw_text = (
                    body.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                )
                if not raw_text:
                    return None
                cleaned = re.sub(r"^```json\s*|\s*```$", "", raw_text.strip(), flags=re.I)
                return json.loads(cleaned)
            except urllib.error.HTTPError as e:
                err_text = e.read().decode("utf-8", errors="ignore")
                if e.code == 429:
                    is_daily = bool(
                        re.search(
                            r"per day|requests_per_day|GenerateRequestsPerDay",
                            err_text,
                            re.I,
                        )
                    )
                    m_h = re.search(r"Please retry in (\d+)h", err_text)
                    m_m = re.search(r"Please retry in (\d+)m", err_text)
                    m_s = re.search(r'"retryDelay":\s*"(\d+)s"|Please retry in (\d+(?:\.\d+)?)s', err_text)
                    delay = (
                        int(m_h.group(1)) * 3600
                        if m_h
                        else int(m_m.group(1)) * 60
                        if m_m
                        else int(math.ceil(float(m_s.group(1) or m_s.group(2))))
                        if m_s
                        else 25
                    )
                    if is_daily or delay > 120:
                        if self.model_idx + 1 < len(self.models):
                            old = self.model
                            self.model_idx += 1
                            print(f"    🔄 Limita zilnică pe {old} -> trec automat pe {self.model}!", flush=True)
                            continue
                        raise DailyQuotaExceeded(f"Limita zilnică atinsă pe toate modelele (ultimul: {self.model})")
                    wait_s = min(70, delay + 3)
                    print(f"    ⏳ Gemini 429 RPM/TPM ({self.model}), aștept {wait_s}s...", flush=True)
                    time.sleep(wait_s)
                    continue
                if e.code in (500, 502, 503, 504) and attempt < 5:
                    wait_s = 6 * (attempt + 1)
                    print(f"    ⏳ Gemini HTTP {e.code} ({self.model}), reîncerc în {wait_s}s...", flush=True)
                    time.sleep(wait_s)
                    continue
                print(f"    ⚠️ Gemini HTTP {e.code} ({self.model}): {err_text[:140]}", flush=True)
                return None
            except Exception as exc:
                if attempt < 4:
                    time.sleep(2.5)
                    continue
                print(f"    ⚠️ Gemini err: {exc}", flush=True)
                return None
        return None

    def structure_batch(
        self,
        items: list[dict[str, Any]],
    ) -> dict[int, list[dict[str, Any]]]:
        """
        Structures up to N songs in ONE single text-only Gemini call!
        Each item has: { 'key': int, 'song': dict, 'words': list, 'lrclib': str|None }
        Returns mapping: key -> lines[]
        """
        blocks = []
        for it in items:
            s = it["song"]
            indexed_words = " ".join(
                f"{w['idx']}:[{w['start']:.2f}-{w['end']:.2f}]{w['word']}" for w in it["words"]
            )
            lrc = (it["lrclib"] or "")[:2400]
            ref_txt = (
                f'Versuri oficiale LRCLIB:\n"""\n{lrc}\n"""'
                if lrc
                else "Fără versuri LRCLIB."
            )
            blocks.append(
                f'=== ITEM key={it["key"]} | "{s["title"]}" — {s["artist_display"]} ===\n'
                f"Cuvinte Whisper:\n{indexed_words}\n"
                f"{ref_txt}"
            )

        prompt = f"""Ești editor muzical precis pentru jocul românesc „Continuă versul” (manele).
Pentru FIECARE dintre cele {len(items)} piese de mai jos, grupează cuvintele Whisper în versuri naturale cronologice și clasifică secțiunea fiecărui vers.

Reguli STRICTE:
1. Fiecare vers are "startWordIdx" și "endWordIdx" (inclusiv, indecși reali din cuvintele Whisper ale piesei respective, strict crescători și fără suprapuneri).
2. Împarte în versuri scurte și naturale de cântec (3–13 cuvinte, ~1.5–4.5s fiecare, după rimă și pauze). NU lipi două versuri într-unul lung.
3. "text" = textul curat în română cu diacritice corecte pentru EXACT cuvintele [startWordIdx..endWordIdx] — folosește cuvintele exacte din versurile oficiale LRCLIB acolo unde se potrivesc cu ce se aude în interval, reparând erorile fonetice Whisper!
4. "section" trebuie să fie strict:
   - "chorus": refren cântat melodic
   - "verse": strofă principală cântată melodic
   - "intro": dedicații vorbite, doine/vocalize de intro ("Lie ciocârlie", "Uf, uf", "Pentru toți barosanii")
   - "outro": final, fade-out, mulțumiri
   - "filler": ad-lib-uri/exclamații scurte ("eee-aaa", "hai țupai", "of, of", "hopa", "da, da, da", "adevărat", "haide")
5. "isValidLyrics": true DOAR dacă versul are sens clar în română.
6. "hasLeadingAdlib": true dacă versul e precedat imediat (fără pauză) de un ad-lib gen "eee-aaa".

{chr(10).join(blocks)}

Răspunde STRICT JSON valid (un array cu exact {len(items)} obiecte, câte unul pentru fiecare key):
[
  {{
    "key": 0,
    "lines": [
      {{
        "startWordIdx": 0,
        "endWordIdx": 5,
        "text": "Vers curat în română",
        "section": "chorus" | "verse" | "intro" | "outro" | "filler",
        "isValidLyrics": true,
        "hasLeadingAdlib": false
      }}
    ]
  }}
]"""

        parsed = self._call_gemini(prompt)
        out: dict[int, list[dict[str, Any]]] = {}
        if isinstance(parsed, list):
            for entry in parsed:
                if isinstance(entry, dict) and "key" in entry and isinstance(entry.get("lines"), list):
                    try:
                        out[int(entry["key"])] = entry["lines"]
                    except Exception:
                        pass

        # Fallback per-item if batch missed any song
        if len(out) < len(items) and len(items) > 1:
            for it in items:
                if it["key"] not in out:
                    single = self.structure_batch([it])
                    if it["key"] in single:
                        out[it["key"]] = single[it["key"]]
        return out


def _is_meaningful_verse(text: str) -> bool:
    t = (text or "").strip()
    if not t:
        return False
    words = clean_words(t)
    alnum = re.sub(r"[^a-zA-ZăâîșțĂÂÎȘȚ0-9]", "", t)
    if len(words) < 2 or len(words) > 15:
        return False
    if len(words) == 2 and len(alnum) < 12:
        return False
    if len(alnum) < 11:
        return False
    uniq = set(words)
    if len(uniq) <= 1:
        return False
    if len(uniq) == 2 and len(words) >= 4:
        if sum(len(w) for w in uniq) / len(uniq) <= 3.5:
            return False
    return True


def _find_rms_valley(rms_25ms: list[float], t_min: float, t_max: float) -> tuple[float, float]:
    if not rms_25ms or t_max <= t_min:
        return round(t_max, 2), 0.05
    n = len(rms_25ms)
    i0 = max(0, min(n - 1, int(math.floor(t_min / 0.025))))
    i1 = max(i0, min(n - 1, int(math.ceil(t_max / 0.025))))
    best_i = i0
    best_val = rms_25ms[i0]
    for idx in range(i0, i1 + 1):
        val = rms_25ms[idx]
        if val <= best_val + 0.004:
            best_val = min(best_val, val)
            best_i = idx
    return round(best_i * 0.025, 2), round(best_val, 4)


def select_strict_3_cuts(
    raw_structured_lines: list[dict[str, Any]],
    words: list[dict[str, Any]],
    rms_25ms: list[float],
    min_cuts: int = 1,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    n_words = len(words)
    if n_words == 0:
        return [], []

    lines: list[dict[str, Any]] = []
    last_end_idx = -1
    for item in raw_structured_lines:
        try:
            si = int(item.get("startWordIdx"))
            ei = int(item.get("endWordIdx"))
        except Exception:
            continue
        if si < 0 or ei < si or ei >= n_words:
            continue
        if si <= last_end_idx:
            si = last_end_idx + 1
            if si > ei:
                continue
        last_end_idx = ei
        text = re.sub(r"\s+", " ", str(item.get("text") or "").strip()).rstrip(",;").strip()
        if not text:
            continue
        section = str(item.get("section") or "filler").strip().lower()
        if section not in ("chorus", "verse", "intro", "outro", "filler"):
            section = "filler"
        start_sec = round(float(words[si]["start"]), 2)
        end_sec = round(float(words[ei]["end"]), 2)
        if end_sec <= start_sec + 0.25:
            continue
        lines.append(
            {
                "startWordIdx": si,
                "endWordIdx": ei,
                "startSec": start_sec,
                "endSec": end_sec,
                "text": text,
                "section": section,
                "isValidLyrics": bool(item.get("isValidLyrics", True)),
                "hasLeadingAdlib": bool(item.get("hasLeadingAdlib", False)),
            }
        )

    real_lines = [
        l
        for l in lines
        if l["section"] in ("chorus", "verse") and l["isValidLyrics"] and _is_meaningful_verse(l["text"])
    ]
    if len(real_lines) < max(3, min_cuts + 2):
        return lines, []

    first_real_sec = real_lines[0]["startSec"]
    play_from_sec = round(max(0.0, first_real_sec - 1.5), 1) if first_real_sec > 3.5 else 0.0

    candidates: list[dict[str, Any]] = []
    for i, curr in enumerate(lines):
        if curr["section"] not in ("chorus", "verse"):
            continue
        if not curr["isValidLyrics"] or not _is_meaningful_verse(curr["text"]):
            continue
        if curr["endSec"] > 28.8 or (curr["endSec"] - curr["startSec"]) < 1.05:
            continue

        prev_reals = [
            l
            for l in lines[:i]
            if l["section"] in ("chorus", "verse") and l["isValidLyrics"] and _is_meaningful_verse(l["text"])
        ]
        if len(prev_reals) < 2:
            continue

        prev_any = lines[i - 1]
        prev_real = prev_reals[-1]

        if (curr["startSec"] - prev_any["endSec"]) > 2.8:
            continue
        if (curr["startSec"] - prev_real["endSec"]) > 4.2:
            continue

        search_lo = max(play_from_sec + 1.0, prev_any["endSec"] - 0.04, curr["startSec"] - 0.38)
        search_hi = max(search_lo, curr["startSec"] - 0.08)
        cut_at_sec, cut_rms = _find_rms_valley(rms_25ms, search_lo, search_hi)
        cut_at_sec = round(min(curr["startSec"] - 0.08, max(play_from_sec + 1.0, cut_at_sec)), 2)

        if (cut_at_sec - play_from_sec) < 7.5:
            continue
        if (cut_at_sec - first_real_sec) < 6.5:
            continue
        if cut_at_sec > 24.0:
            continue

        if curr["hasLeadingAdlib"] and cut_rms > 0.068:
            continue

        is_repeated = False
        for earlier in lines[:i]:
            if (
                word_overlap_ratio(earlier["text"], curr["text"]) >= 0.60
                or word_f1_ratio(earlier["text"], curr["text"]) >= 0.55
                or has_shared_ngram(earlier["text"], curr["text"], n=3)
            ):
                is_repeated = True
                break
        if is_repeated:
            continue

        next_any = lines[i + 1] if i + 1 < len(lines) else None
        next_real = None
        for nxt in lines[i + 1 :]:
            if nxt["section"] in ("chorus", "verse") and nxt["isValidLyrics"]:
                next_real = nxt["text"]
                break

        rev_lo = min(29.5, curr["endSec"] + 0.06)
        rev_cap = min(29.7, curr["endSec"] + 0.65)
        if next_any is not None and next_any["startSec"] > curr["endSec"] + 0.12:
            rev_cap = min(rev_cap, next_any["startSec"] - 0.06)
        if rev_cap > rev_lo + 0.05:
            reveal_end_sec, _ = _find_rms_valley(rms_25ms, rev_lo, rev_cap)
        else:
            reveal_end_sec = round(min(29.7, curr["endSec"] + 0.30), 2)
        reveal_end_sec = round(max(curr["endSec"] + 0.12, min(29.7, reveal_end_sec)), 2)

        quality = (
            (1.0 - min(1.0, cut_rms * 8.0)) * 2.0
            + (0.5 if curr["section"] == "chorus" else 0.25)
            + (0.0 if curr["hasLeadingAdlib"] else 0.5)
        )

        prompt_line = prev_real["text"]
        if (
            prev_any is not prev_real
            and prev_any["section"] in ("chorus", "verse")
            and prev_any["isValidLyrics"]
        ):
            prompt_line = f"{prev_real['text']} {prev_any['text']}"

        candidates.append(
            {
                "playFromSec": play_from_sec,
                "cutAtSec": cut_at_sec,
                "revealEndSec": reveal_end_sec,
                "lineStartSec": curr["startSec"],
                "lineEndSec": curr["endSec"],
                "promptLine": prompt_line,
                "missingLine": curr["text"],
                "nextLine": next_real,
                "section": curr["section"],
                "cutRms": cut_rms,
                "_quality": quality,
            }
        )

    distinct: list[dict[str, Any]] = []
    for c in candidates:
        dup = False
        for d in distinct:
            if (
                abs(d["cutAtSec"] - c["cutAtSec"]) < 1.8
                or word_overlap_ratio(d["missingLine"], c["missingLine"]) >= 0.48
                or has_shared_ngram(d["missingLine"], c["missingLine"], n=3)
            ):
                dup = True
                break
        if not dup:
            distinct.append(c)

    if len(distinct) < min_cuts:
        return lines, []

    if len(distinct) <= 3:
        chosen = distinct
    else:
        best_combo = None
        best_score = -1e9
        m = len(distinct)
        for a in range(m):
            for b in range(a + 1, m):
                for c_idx in range(b + 1, m):
                    trio = [distinct[a], distinct[b], distinct[c_idx]]
                    spread = (trio[2]["cutAtSec"] - trio[0]["cutAtSec"]) / 15.0
                    min_gap = min(
                        trio[1]["cutAtSec"] - trio[0]["cutAtSec"],
                        trio[2]["cutAtSec"] - trio[1]["cutAtSec"],
                    )
                    q_sum = sum(x["_quality"] for x in trio)
                    combo_score = q_sum + spread * 1.5 + min(min_gap, 4.0) * 0.4
                    if combo_score > best_score:
                        best_score = combo_score
                        best_combo = trio
        chosen = best_combo or distinct[:3]

    final_cuts = []
    for idx, c in enumerate(chosen):
        item = dict(c)
        item.pop("_quality", None)
        item["cutIndex"] = idx
        final_cuts.append(item)

    return lines, final_cuts


# ─────────────────────────────────────────────────────────────────────────────
# SQLite Schema & Persistence
# ─────────────────────────────────────────────────────────────────────────────


def init_lyric_tables(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS lyric_extraction_log (
            song_id INTEGER PRIMARY KEY REFERENCES songs(id) ON DELETE CASCADE,
            status TEXT NOT NULL,
            provider TEXT,
            itunes_preview_url TEXT,
            itunes_track_id TEXT,
            used_lrclib INTEGER NOT NULL DEFAULT 0,
            cuts_count INTEGER NOT NULL DEFAULT 0,
            reason TEXT,
            all_lines_json TEXT,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS song_lyric_cuts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            song_id INTEGER NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
            cut_index INTEGER NOT NULL,
            provider TEXT NOT NULL,
            itunes_preview_url TEXT,
            itunes_track_id TEXT,
            play_from_sec REAL NOT NULL,
            cut_at_sec REAL NOT NULL,
            reveal_end_sec REAL NOT NULL,
            line_start_sec REAL NOT NULL,
            line_end_sec REAL NOT NULL,
            prompt_line TEXT NOT NULL,
            missing_line TEXT NOT NULL,
            next_line TEXT,
            section TEXT NOT NULL,
            used_lrclib INTEGER NOT NULL DEFAULT 0,
            UNIQUE(song_id, cut_index)
        );
        CREATE INDEX IF NOT EXISTS song_lyric_cuts_song_idx ON song_lyric_cuts(song_id);
        """
    )
    log_cols = {r[1] for r in conn.execute("PRAGMA table_info(lyric_extraction_log)").fetchall()}
    if "lyrics_source" not in log_cols:
        conn.execute("ALTER TABLE lyric_extraction_log ADD COLUMN lyrics_source TEXT DEFAULT 'none'")
    if "lyrics_verified" not in log_cols:
        conn.execute("ALTER TABLE lyric_extraction_log ADD COLUMN lyrics_verified INTEGER NOT NULL DEFAULT 0")
    if "lyrics_source_url" not in log_cols:
        conn.execute("ALTER TABLE lyric_extraction_log ADD COLUMN lyrics_source_url TEXT")
    if "lrclib_lyrics" not in log_cols:
        conn.execute("ALTER TABLE lyric_extraction_log ADD COLUMN lrclib_lyrics TEXT")

    cut_cols = {r[1] for r in conn.execute("PRAGMA table_info(song_lyric_cuts)").fetchall()}
    if "lyrics_source" not in cut_cols:
        conn.execute("ALTER TABLE song_lyric_cuts ADD COLUMN lyrics_source TEXT DEFAULT 'none'")
    if "lyrics_verified" not in cut_cols:
        conn.execute("ALTER TABLE song_lyric_cuts ADD COLUMN lyrics_verified INTEGER NOT NULL DEFAULT 0")
    conn.commit()


def save_song_result(
    conn: sqlite3.Connection,
    song_id: int,
    status: str,
    provider: str | None,
    itunes_preview_url: str | None,
    itunes_track_id: str | None,
    used_lrclib: bool,
    reason: str,
    all_lines: list[dict[str, Any]] | None,
    cuts: list[dict[str, Any]],
    lrclib_lyrics: str | None = None,
) -> None:
    now = datetime.now(timezone.utc).isoformat()
    with conn:
        conn.execute(
            """
            INSERT INTO lyric_extraction_log
              (song_id, status, provider, itunes_preview_url, itunes_track_id,
               used_lrclib, cuts_count, reason, all_lines_json, lrclib_lyrics,
               lyrics_source, lyrics_verified, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', 0, ?)
            ON CONFLICT(song_id) DO UPDATE SET
              status=excluded.status,
              provider=excluded.provider,
              itunes_preview_url=excluded.itunes_preview_url,
              itunes_track_id=excluded.itunes_track_id,
              used_lrclib=excluded.used_lrclib,
              cuts_count=excluded.cuts_count,
              reason=excluded.reason,
              all_lines_json=excluded.all_lines_json,
              lrclib_lyrics=COALESCE(excluded.lrclib_lyrics, lyric_extraction_log.lrclib_lyrics),
              lyrics_source='none',
              lyrics_verified=0,
              updated_at=excluded.updated_at
            """,
            (
                song_id,
                status,
                provider,
                itunes_preview_url,
                itunes_track_id,
                1 if used_lrclib else 0,
                len(cuts),
                reason,
                json.dumps(all_lines, ensure_ascii=False) if all_lines is not None else None,
                lrclib_lyrics,
                now,
            ),
        )
        conn.execute("DELETE FROM song_lyric_cuts WHERE song_id = ?", (song_id,))
        for c in cuts:
            conn.execute(
                """
                INSERT INTO song_lyric_cuts
                  (song_id, cut_index, provider, itunes_preview_url, itunes_track_id,
                   play_from_sec, cut_at_sec, reveal_end_sec, line_start_sec, line_end_sec,
                   prompt_line, missing_line, next_line, section, used_lrclib,
                   lyrics_source, lyrics_verified)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', 0)
                """,
                (
                    song_id,
                    c["cutIndex"],
                    provider,
                    itunes_preview_url,
                    itunes_track_id,
                    c["playFromSec"],
                    c["cutAtSec"],
                    c["revealEndSec"],
                    c["lineStartSec"],
                    c["lineEndSec"],
                    c["promptLine"],
                    c["missingLine"],
                    c["nextLine"],
                    c["section"],
                    1 if used_lrclib else 0,
                ),
            )


def load_ranked_songs(conn: sqlite3.Connection, only_ids: list[int] | None = None) -> list[dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT id, title, normalized_title, artist_display, artists_json, release_year,
               popularity_rank, audio_provider, external_id, fallback_provider,
               fallback_external_id, itunes_preview_url, cover_url
        FROM songs
        WHERE is_active = 1
        ORDER BY popularity_rank DESC, id ASC
        """
    ).fetchall()

    songs = []
    for r in rows:
        try:
            artists = json.loads(r[4]) if r[4] else []
        except Exception:
            artists = []
        eff = r[6] * get_artist_weight(artists, r[3], r[1])
        songs.append(
            {
                "id": r[0],
                "title": r[1],
                "normalized_title": r[2],
                "artist_display": r[3],
                "artists": artists,
                "release_year": r[5],
                "popularity_rank": r[6],
                "effective_score": round(eff),
                "audio_provider": r[7],
                "external_id": r[8],
                "fallback_provider": r[9],
                "fallback_external_id": r[10],
                "itunes_preview_url": r[11],
                "cover_url": r[12],
            }
        )

    if only_ids:
        id_map = {s["id"]: s for s in songs}
        return [id_map[i] for i in only_ids if i in id_map]

    songs.sort(key=lambda s: (-s["effective_score"], -s["popularity_rank"], s["id"]))
    return songs


# ─────────────────────────────────────────────────────────────────────────────
# Main Orchestrator
# ─────────────────────────────────────────────────────────────────────────────


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract surgical 3-cut lyric challenges into SQLite")
    parser.add_argument("--target", type=int, default=800, help="Target total OK songs in DB")
    parser.add_argument("--max-scan", type=int, default=2500, help="Max catalog songs to consider in this run")
    parser.add_argument("--max-audio", type=int, default=800, help="Max LRCLIB songs to run through Demucs+Whisper")
    parser.add_argument("--require-lrclib", action="store_true", help="Skip songs without LRCLIB lyrics BEFORE audio download/Demucs")
    parser.add_argument("--gemini-batch", type=int, default=5, help="Songs per batched Gemini structuring call")
    parser.add_argument("--min-cuts", type=int, default=1, help="Minimum distinct valid cuts per song (1..3)")
    parser.add_argument("--workers", type=int, default=3, help="Parallel audio workers")
    parser.add_argument("--threads", type=int, default=8, help="CPU threads per worker")
    parser.add_argument("--db", type=str, default="", help="Path to SQLite DB (default: data/regele.db)")
    parser.add_argument("--only-ids", type=str, default="", help="Comma-separated song IDs for targeted test")
    parser.add_argument("--force", action="store_true", help="Re-process even if already in lyric_extraction_log")
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parents[3]
    load_env(repo_root)
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("ERROR: GEMINI_API_KEY missing in .env", file=sys.stderr)
        sys.exit(1)

    db_path = Path(args.db) if args.db else (repo_root / "data" / "regele.db")
    conn = sqlite3.connect(str(db_path), timeout=30.0)
    conn.execute("PRAGMA journal_mode = WAL")
    init_lyric_tables(conn)

    only_ids = [int(x.strip()) for x in args.only_ids.split(",") if x.strip()] if args.only_ids else None
    all_songs = load_ranked_songs(conn, only_ids=only_ids)

    existing_ok = conn.execute(
        "SELECT COUNT(*) FROM lyric_extraction_log WHERE status = 'ok'"
    ).fetchone()[0]
    already_done_ids = {
        r[0] for r in conn.execute("SELECT song_id FROM lyric_extraction_log").fetchall()
    }
    already_ok_norm_titles = {
        r[0]
        for r in conn.execute(
            """
            SELECT s.normalized_title FROM songs s
            JOIN lyric_extraction_log l ON l.song_id = s.id
            WHERE l.status = 'ok'
            """
        ).fetchall()
    }

    if not only_ids and existing_ok >= args.target and not args.force:
        print(f"✅ Avem deja {existing_ok} piese valide în DB (ținta={args.target}). Nimic de făcut.")
        return

    queue: list[dict[str, Any]] = []
    seen_norms = set(already_ok_norm_titles)
    for s in all_songs:
        if not args.force and s["id"] in already_done_ids:
            continue
        if not only_ids and s["normalized_title"] in seen_norms:
            continue
        seen_norms.add(s["normalized_title"])
        queue.append(s)
        if len(queue) >= args.max_scan:
            break

    print(
        f"🎙️  Lyric Pipeline v3 (LRCLIB-first={args.require_lrclib} | Gemini batch={args.gemini_batch} | "
        f"Workers={args.workers}x{args.threads})\n"
        f"    DB: {db_path} | Deja OK: {existing_ok}/{args.target} | Max audio: {args.max_audio} | "
        f"Candidati max: {len(queue)}",
        flush=True,
    )

    lrclib_client = LrclibClient(min_gap_sec=0.22)
    structurer = GeminiTextStructurer(api_key=api_key, models=GEMINI_MODELS, min_gap_sec=5.0)
    started_at = time.time()

    ok_total = existing_ok
    ok_now = 0
    scanned_catalog = 0
    skipped_no_lrclib = 0
    audio_submitted = 0
    audio_completed = 0
    skipped_audio = 0
    skipped_cuts = 0
    quota_hit = False

    pending_gemini: list[dict[str, Any]] = []

    def flush_gemini_batch() -> None:
        nonlocal ok_total, ok_now, skipped_cuts, quota_hit
        if not pending_gemini or quota_hit:
            return
        batch = pending_gemini[:]
        pending_gemini.clear()

        # First pass: try primary candidate for each song in the batch
        req_items = []
        for idx, entry in enumerate(batch):
            cand = entry["candidates"][0]
            req_items.append(
                {
                    "key": idx,
                    "song": entry["song"],
                    "words": cand["words"],
                    "lrclib": entry["lrclib"],
                }
            )

        try:
            structured_map = structurer.structure_batch(req_items)
        except DailyQuotaExceeded as dq:
            print(f"\n🛑 {dq}", flush=True)
            quota_hit = True
            return

        retry_fallback: list[dict[str, Any]] = []
        for idx, entry in enumerate(batch):
            song = entry["song"]
            lrclib = entry["lrclib"]
            cand = entry["candidates"][0]
            structured = structured_map.get(idx)

            if structured:
                all_lines, cuts = select_strict_3_cuts(structured, cand["words"], cand["rms_25ms"], min_cuts=args.min_cuts)
                if len(cuts) >= args.min_cuts:
                    ok_now += 1
                    ok_total += 1
                    cut_times = ", ".join(f"{c['cutAtSec']:.2f}s" for c in cuts)
                    print(
                        f"  ✅ #{song['id']} \"{song['title']}\" — {song['artist_display']} "
                        f"[{cand['provider']}{'+LRCLIB' if lrclib else ''}] cuts=({cut_times}) "
                        f"[OK: {ok_total}/{args.target} | audio:{audio_completed}/{args.max_audio} | api:{structurer.api_calls}]",
                        flush=True,
                    )
                    save_song_result(
                        conn,
                        song["id"],
                        "ok",
                        cand["provider"],
                        cand["preview_url"] if cand["provider"] == "itunes" else song["itunes_preview_url"],
                        cand["itunes_track_id"],
                        bool(lrclib),
                        "ok",
                        all_lines,
                        cuts,
                        lrclib_lyrics=lrclib,
                    )
                    continue
                else:
                    entry["_last_lines"] = all_lines
                    entry["_last_prov"] = cand["provider"]
                    entry["_last_reason"] = f"{cand['provider']}:only_{len(cuts)}_strict_cuts (lines={len(all_lines)})"
            else:
                entry["_last_lines"] = None
                entry["_last_prov"] = cand["provider"]
                entry["_last_reason"] = f"{cand['provider']}:gemini_empty"

            # If a 2nd fallback audio candidate exists, try it too
            if len(entry["candidates"]) > 1:
                retry_fallback.append(entry)
            else:
                skipped_cuts += 1
                save_song_result(
                    conn,
                    song["id"],
                    "skipped_insufficient_cuts",
                    entry.get("_last_prov"),
                    None,
                    None,
                    bool(lrclib),
                    entry.get("_last_reason", "insufficient_cuts"),
                    entry.get("_last_lines"),
                    [],
                    lrclib_lyrics=lrclib,
                )

        if retry_fallback and not quota_hit:
            fb_items = [
                {
                    "key": idx,
                    "song": e["song"],
                    "words": e["candidates"][1]["words"],
                    "lrclib": e["lrclib"],
                }
                for idx, e in enumerate(retry_fallback)
            ]
            try:
                fb_map = structurer.structure_batch(fb_items)
            except DailyQuotaExceeded as dq:
                print(f"\n🛑 {dq}", flush=True)
                quota_hit = True
                return

            for idx, entry in enumerate(retry_fallback):
                song = entry["song"]
                lrclib = entry["lrclib"]
                cand = entry["candidates"][1]
                structured = fb_map.get(idx)
                accepted = False
                if structured:
                    all_lines, cuts = select_strict_3_cuts(structured, cand["words"], cand["rms_25ms"], min_cuts=args.min_cuts)
                    if len(cuts) >= args.min_cuts:
                        accepted = True
                        ok_now += 1
                        ok_total += 1
                        cut_times = ", ".join(f"{c['cutAtSec']:.2f}s" for c in cuts)
                        print(
                            f"  ✅ #{song['id']} \"{song['title']}\" — {song['artist_display']} "
                            f"[{cand['provider']}+LRCLIB fallback] cuts=({cut_times}) "
                            f"[OK: {ok_total}/{args.target} | audio:{audio_completed}/{args.max_audio}]",
                            flush=True,
                        )
                        save_song_result(
                            conn,
                            song["id"],
                            "ok",
                            cand["provider"],
                            cand["preview_url"] if cand["provider"] == "itunes" else song["itunes_preview_url"],
                            cand["itunes_track_id"],
                            bool(lrclib),
                            "ok",
                            all_lines,
                            cuts,
                            lrclib_lyrics=lrclib,
                        )
                    else:
                        entry["_last_lines"] = all_lines
                        entry["_last_prov"] = cand["provider"]
                        entry["_last_reason"] = f"{cand['provider']}:only_{len(cuts)}_strict_cuts"
                if not accepted:
                    skipped_cuts += 1
                    save_song_result(
                        conn,
                        song["id"],
                        "skipped_insufficient_cuts",
                        entry.get("_last_prov"),
                        None,
                        None,
                        bool(lrclib),
                        entry.get("_last_reason", "insufficient_cuts"),
                        entry.get("_last_lines"),
                        [],
                        lrclib_lyrics=lrclib,
                    )

    ctx = mp.get_context("spawn")
    max_in_flight = args.workers * 2

    with concurrent.futures.ProcessPoolExecutor(
        max_workers=args.workers,
        mp_context=ctx,
        initializer=_init_audio_worker,
        initargs=(args.threads,),
    ) as pool:
        q_iter = iter(queue)
        in_flight: dict[concurrent.futures.Future, dict[str, Any]] = {}

        def submit_next_eligible() -> bool:
            nonlocal scanned_catalog, skipped_no_lrclib, audio_submitted
            while audio_submitted < args.max_audio:
                try:
                    nxt = next(q_iter)
                except StopIteration:
                    return False
                scanned_catalog += 1
                lrc = lrclib_client.fetch(nxt)
                if args.require_lrclib and not lrc:
                    skipped_no_lrclib += 1
                    save_song_result(
                        conn,
                        nxt["id"],
                        "skipped_no_lrclib",
                        None,
                        None,
                        None,
                        False,
                        "no_lrclib",
                        None,
                        [],
                    )
                    if skipped_no_lrclib % 50 == 0:
                        print(
                            f"  ... [catalog:{scanned_catalog} | no_lrclib:{skipped_no_lrclib} | audio_sent:{audio_submitted}/{args.max_audio} | OK:{ok_total}]",
                            flush=True,
                        )
                    continue
                audio_submitted += 1
                fut = pool.submit(analyze_song_audio_worker, nxt, lrc)
                in_flight[fut] = nxt
                return True
            return False

        # Prime the worker pool
        for _ in range(max_in_flight):
            if not submit_next_eligible():
                break

        while in_flight:
            done_set, _ = concurrent.futures.wait(
                in_flight.keys(), return_when=concurrent.futures.FIRST_COMPLETED
            )
            for fut in done_set:
                song_meta = in_flight.pop(fut)
                audio_completed += 1
                try:
                    audio_res = fut.result()
                except Exception as exc:
                    skipped_audio += 1
                    print(f"  ❌ #{song_meta['id']} {song_meta['title']}: worker err: {exc}", flush=True)
                    save_song_result(conn, song_meta["id"], "error", None, None, None, False, str(exc), None, [])
                    continue

                song = audio_res["song"]
                lrclib = audio_res["lrclib"]
                candidates = audio_res["candidates"]
                notes = audio_res["notes"]

                if not candidates:
                    skipped_audio += 1
                    reason = "; ".join(notes) or "no_audio"
                    status = (
                        "skipped_no_audio"
                        if "no_audio" in reason and "instrumental" not in reason
                        else "skipped_instrumental"
                    )
                    save_song_result(
                        conn,
                        song["id"],
                        status,
                        None,
                        None,
                        None,
                        bool(lrclib),
                        reason,
                        None,
                        [],
                        lrclib_lyrics=lrclib,
                    )
                else:
                    pending_gemini.append(audio_res)
                    if len(pending_gemini) >= args.gemini_batch:
                        flush_gemini_batch()

                if audio_completed % 25 == 0:
                    elapsed_min = (time.time() - started_at) / 60.0
                    print(
                        f"📊 Progres ({elapsed_min:.1f}m): catalog={scanned_catalog} | no_lrclib={skipped_no_lrclib} | "
                        f"audio={audio_completed}/{args.max_audio} | noi_OK={ok_now} | total_OK={ok_total}/{args.target} | api_calls={structurer.api_calls}",
                        flush=True,
                    )

                if quota_hit or (not only_ids and ok_total >= args.target):
                    for f in list(in_flight.keys()):
                        f.cancel()
                    in_flight.clear()
                    break

                # Refill worker pool
                while len(in_flight) < max_in_flight and not quota_hit:
                    if not submit_next_eligible():
                        break

            if quota_hit or (not only_ids and ok_total >= args.target):
                break

        # Flush any remaining songs buffered for Gemini
        if pending_gemini and not quota_hit:
            flush_gemini_batch()

    elapsed = int(time.time() - started_at)
    print(
        f"\n🏁 Gata în {elapsed}s ({elapsed/60:.1f} min)!\n"
        f"   Catalog parcurs: {scanned_catalog} (fără LRCLIB: {skipped_no_lrclib})\n"
        f"   Audio procesate (Demucs+Whisper): {audio_completed} (sărite audio/instr: {skipped_audio}, insuficiente cut-uri: {skipped_cuts})\n"
        f"   Noi OK: {ok_now} | TOTAL OK în DB: {ok_total}/{args.target} | Apeluri Gemini: {structurer.api_calls}",
        flush=True,
    )
    conn.close()


if __name__ == "__main__":
    main()
