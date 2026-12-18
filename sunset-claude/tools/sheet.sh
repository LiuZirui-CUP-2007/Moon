#!/bin/bash
# 用法：tools/sheet.sh 名字 t1,t2,...（最多 9 个）→ 生成 tools/名字.jpg 的 3×3 联系表（需要 ffmpeg）
D=$(cd "$(dirname "$0")" && pwd); rm -rf $D/shots; node $D/shot.js "$2" | tail -2
cd $D/shots && ls t*.png | python3 -c "
import sys,subprocess
fs=sorted(sys.stdin.read().split(),key=lambda f:float(f[1:-4]))
for i,f in enumerate(fs): subprocess.run(['ffmpeg','-loglevel','error','-y','-i',f,'-vf','scale=640:-1,drawtext=text=%s:x=8:y=8:fontsize=22:fontcolor=red'%f[1:-4],'f%02d.png'%i])
"
ffmpeg -loglevel error -y -i f%02d.png -vf tile=3x3 -frames:v 1 $D/$1.jpg && echo "$D/$1.jpg"
