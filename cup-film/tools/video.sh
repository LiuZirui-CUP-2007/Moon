#!/bin/sh
# Offline render to video.mp4 (needs Playwright + ffmpeg). usage: npm run video -- [WxH] [FPS]
set -e; cd "$(dirname "$0")/.."; SIZE=${1:-1920x1080}; FPS=${2:-60}; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
node tools/render.mjs "$T/v.mp4" "$SIZE" "$FPS" 0 30.7 1
[ -f assets/bgm.mp3 ] || { cp "$T/v.mp4" video.mp4; echo "video.mp4 (no music)"; exit; }
ffmpeg -y -loglevel error -i "$T/v.mp4" -i assets/bgm.mp3 -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -t 30.7 -movflags +faststart video.mp4; echo video.mp4
