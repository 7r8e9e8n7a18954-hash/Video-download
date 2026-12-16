#!/usr/bin/env python3
"""YouTube fallback used when yt-dlp is challenged by YouTube.

The Node server calls this script only after yt-dlp fails. It uses pytubefix,
tries several YouTube clients, and merges adaptive streams with ffmpeg.

Modes:
  info      Print a yt-dlp-shaped metadata object as JSON.
  video     Download one video quality and print the resulting file as JSON.
  audio     Download the best audio track, convert it to MP3, print JSON.

Progress is written to stderr as "PROGRESS <percent> <stage>" so the Node job
poller can keep the UI moving. The final JSON is the only thing on stdout.
"""

import contextlib
import json
import os
import re
import shutil
import subprocess
import sys

CLIENTS = ["VISION_OS", "ANDROID", "WEB", "MWEB", "IOS", "TV"]
REAL_STDOUT = sys.stdout


def report(percent, stage="downloading"):
    try:
        value = max(0, min(100, int(percent)))
    except (TypeError, ValueError):
        value = 0
    print(f"PROGRESS {value} {stage}", file=sys.stderr, flush=True)


def fail(message, details=""):
    print(
        json.dumps({"ok": False, "error": str(message), "details": str(details)[-2000:]}),
        file=REAL_STDOUT,
        flush=True,
    )
    raise SystemExit(2)


def emit(payload):
    print(json.dumps(payload), file=REAL_STDOUT, flush=True)


def load_youtube(url):
    try:
        from pytubefix import YouTube
    except Exception as exc:  # pragma: no cover - environment dependent
        raise RuntimeError(
            "pytubefix is not installed. Run: python3 -m pip install --user pytubefix"
        ) from exc

    last_error = None
    for client in CLIENTS:
        try:
            with contextlib.redirect_stdout(sys.stderr):
                yt = YouTube(url, client=client)
                streams = list(yt.streams)
                title = yt.title
            if title and streams:
                return yt
        except Exception as exc:
            last_error = exc
    if last_error is not None:
        raise last_error
    raise RuntimeError("YouTube did not return any streams for this link.")


def height_of(stream):
    try:
        height = int(getattr(stream, "height", 0) or 0)
    except (TypeError, ValueError):
        height = 0
    if height:
        return height
    match = re.match(r"(\d+)p", str(getattr(stream, "resolution", "") or ""))
    return int(match.group(1)) if match else 0


def audio_bitrate(stream):
    match = re.search(r"(\d+)", str(getattr(stream, "abr", "") or ""))
    return int(match.group(1)) if match else 0


def extension_of(stream, fallback="mp4"):
    subtype = str(getattr(stream, "subtype", "") or "").lower()
    if subtype in {"mp4", "webm", "3gp", "m4a"}:
        return "m4a" if subtype == "m4a" else subtype
    mime = str(getattr(stream, "mime_type", "") or "").lower()
    for ext in ("mp4", "webm", "3gp"):
        if ext in mime:
            return ext
    return fallback


def format_entry(stream):
    kind = str(getattr(stream, "type", "") or "")
    video = kind == "video"
    audio = kind == "audio"
    height = height_of(stream) if video else 0
    width = int(getattr(stream, "width", 0) or 0) if video else 0
    if video and not width and height:
        width = round(height * 16 / 9)
    abr = audio_bitrate(stream) if audio else 0
    bitrate = int(getattr(stream, "bitrate", 0) or 0)
    return {
        "format_id": f"py-{stream.itag}",
        "url": stream.url,
        "ext": "m4a" if (audio and "mp4" in str(stream.mime_type).lower()) else extension_of(stream),
        "protocol": "https",
        "vcodec": str(getattr(stream, "video_codec", "") or ("none" if audio else "h264")),
        "acodec": str(getattr(stream, "audio_codec", "") or ("none" if video else "mp4a.40.2")),
        "width": width or None,
        "height": height or None,
        "fps": getattr(stream, "fps", None),
        "abr": abr or None,
        "tbr": round(bitrate / 1000) if bitrate else None,
        "filesize": int(getattr(stream, "filesize", 0) or 0) or None,
        "format_note": (
            getattr(stream, "resolution", None)
            if video
            else (f"{abr} kbps" if abr else "audio")
        ),
    }


def info_payload(yt, url):
    streams = list(yt.streams)
    formats = [format_entry(stream) for stream in streams]
    if not formats:
        raise RuntimeError("YouTube did not return any downloadable formats.")
    return {
        "_type": "video",
        "_pythonFallback": True,
        "id": getattr(yt, "video_id", ""),
        "title": yt.title or "YouTube video",
        "description": yt.description or "",
        "thumbnail": getattr(yt, "thumbnail_url", None),
        "duration": int(getattr(yt, "length", 0) or 0),
        "uploader": getattr(yt, "author", "") or "",
        "webpage_url": getattr(yt, "watch_url", url) or url,
        "formats": formats,
    }


def pick_video(yt, quality):
    videos = [
        stream
        for stream in yt.streams
        if str(getattr(stream, "type", "")) == "video" and height_of(stream) > 0
    ]
    if not videos:
        return None

    wanted = 0
    try:
        wanted = int(quality or 0)
    except (TypeError, ValueError):
        wanted = 0

    if wanted > 0:
        exact = [stream for stream in videos if height_of(stream) == wanted]
        if exact:
            candidates = exact
        else:
            lower = [stream for stream in videos if height_of(stream) <= wanted]
            candidates = lower or videos

        def exact_score(stream):
            mime = str(getattr(stream, "mime_type", "") or "").lower()
            codec = str(getattr(stream, "video_codec", "") or "").lower()
            return (
                1 if mime.startswith("video/mp4") else 0,
                1 if ("avc" in codec or "h264" in codec) else 0,
                height_of(stream),
                1 if getattr(stream, "audio_codec", None) else 0,
                getattr(stream, "fps", 0) or 0,
                getattr(stream, "bitrate", 0) or 0,
            )

        return max(candidates, key=exact_score)

    h264 = [
        stream
        for stream in videos
        if "avc" in str(getattr(stream, "video_codec", "") or "").lower()
        or "h264" in str(getattr(stream, "video_codec", "") or "").lower()
    ]
    mp4 = [
        stream
        for stream in videos
        if str(getattr(stream, "mime_type", "") or "").lower().startswith("video/mp4")
    ]
    pool = h264 or mp4 or videos
    return max(pool, key=lambda stream: (height_of(stream), getattr(stream, "fps", 0) or 0))


def pick_audio(yt):
    audios = [stream for stream in yt.streams if str(getattr(stream, "type", "")) == "audio"]
    if not audios:
        return None
    m4a = [
        stream
        for stream in audios
        if "mp4" in str(getattr(stream, "mime_type", "") or "").lower()
    ]
    pool = m4a or audios
    return max(pool, key=audio_bitrate)


def download_stream(yt, stream, output_dir, filename, start_percent, end_percent):
    total = int(getattr(stream, "filesize", 0) or 0)

    def callback(_stream, _chunk, bytes_remaining):
        if total <= 0:
            return
        done = max(0, total - int(bytes_remaining or 0))
        percent = start_percent + (done / total) * (end_percent - start_percent)
        report(percent)

    yt.register_on_progress_callback(callback)
    path = stream.download(output_path=output_dir, filename=filename, skip_existing=False)
    if not path or not os.path.exists(path):
        raise RuntimeError("YouTube did not finish writing the media file.")
    return path


def run_ffmpeg(args):
    process = subprocess.run(
        ["ffmpeg", "-y", "-v", "error", *args],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
    )
    if process.returncode != 0:
        raise RuntimeError(process.stderr.decode("utf-8", "replace")[-1500:])


def remove_files(*paths):
    for path in paths:
        try:
            if path and os.path.exists(path):
                os.remove(path)
        except OSError:
            pass


def download_video(yt, quality, output_dir):
    video = pick_video(yt, quality)
    if video is None:
        raise RuntimeError("This YouTube video has no downloadable video stream.")

    video_ext = extension_of(video)
    if getattr(video, "audio_codec", None):
        target = os.path.join(output_dir, f"media.{video_ext}")
        path = download_stream(yt, video, output_dir, os.path.basename(target), 0, 96)
        report(100, "done")
        return path, extension_of(video)

    audio = pick_audio(yt)
    if audio is None:
        raise RuntimeError("This YouTube video has no downloadable audio stream.")

    video_ext = "mp4" if "mp4" in str(video.mime_type).lower() else "webm"
    audio_ext = "m4a" if "mp4" in str(audio.mime_type).lower() else "webm"
    video_path = download_stream(yt, video, output_dir, f"video.{video_ext}", 0, 78)
    audio_path = download_stream(yt, audio, output_dir, f"audio.{audio_ext}", 78, 90)

    report(93, "processing")
    final_path = os.path.join(output_dir, "media.mp4")
    try:
        run_ffmpeg(
            ["-i", video_path, "-i", audio_path, "-c", "copy", "-movflags", "+faststart", final_path]
        )
    except RuntimeError:
        # VP9/Opus or AV1 sources cannot always be copied into MP4. Re-encode
        # once so the result plays on ordinary Android phones.
        run_ffmpeg(
            [
                "-i",
                video_path,
                "-i",
                audio_path,
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "22",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-movflags",
                "+faststart",
                final_path,
            ]
        )
    remove_files(video_path, audio_path)
    report(100, "done")
    return final_path, "mp4"


def download_audio(yt, output_dir):
    audio = pick_audio(yt)
    if audio is None:
        raise RuntimeError("This YouTube video has no downloadable audio stream.")

    audio_ext = "m4a" if "mp4" in str(audio.mime_type).lower() else "webm"
    source = download_stream(yt, audio, output_dir, f"source.{audio_ext}", 0, 80)
    report(88, "processing")
    final_path = os.path.join(output_dir, "media.mp3")
    run_ffmpeg(["-i", source, "-vn", "-acodec", "libmp3lame", "-q:a", "0", final_path])
    remove_files(source)
    report(100, "done")
    return final_path, "mp3"


def main():
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--url", required=True)
    parser.add_argument("--mode", choices=["info", "video", "audio"], required=True)
    parser.add_argument("--quality", type=int, default=0)
    parser.add_argument("--output-dir", default="")
    args = parser.parse_args()

    try:
        yt = load_youtube(args.url)
    except Exception as exc:
        fail("YouTube could not read this link. Make sure the video is public and try again.", exc)

    if args.mode == "info":
        try:
            emit({"ok": True, "info": info_payload(yt, args.url)})
        except Exception as exc:
            fail("YouTube could not read this link. Make sure the video is public and try again.", exc)
        return

    output_dir = args.output_dir
    if not output_dir:
        fail("No output directory was provided.")
    os.makedirs(output_dir, exist_ok=True)

    last_error = None
    for attempt in range(3):
        try:
            if attempt:
                report(0, "starting")
                yt = load_youtube(args.url)
            if args.mode == "audio":
                path, ext = download_audio(yt, output_dir)
            else:
                path, ext = download_video(yt, args.quality, output_dir)
            mime = "audio/mpeg" if ext == "mp3" else "video/mp4"
            emit(
                {
                    "ok": True,
                    "path": path,
                    "ext": ext,
                    "mime": mime,
                    "size": os.path.getsize(path),
                }
            )
            return
        except Exception as exc:
            last_error = exc
            # YouTube's CDN occasionally answers the first request with a 403.
            # Re-extract fresh URLs and retry before giving up.
            remove_files(
                os.path.join(output_dir, "media.mp4"),
                os.path.join(output_dir, "media.webm"),
                os.path.join(output_dir, "media.mp3"),
                os.path.join(output_dir, "video.mp4"),
                os.path.join(output_dir, "video.webm"),
                os.path.join(output_dir, "audio.m4a"),
                os.path.join(output_dir, "audio.webm"),
                os.path.join(output_dir, "source.m4a"),
                os.path.join(output_dir, "source.webm"),
            )

    fail("The YouTube download failed. Please try again.", last_error)


if __name__ == "__main__":
    main()
