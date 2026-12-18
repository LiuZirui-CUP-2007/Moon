#!/bin/bash
# 把 src/ 拼成 main.js（整个文件包在一个块里），并更新 index.html 里的缓存版本号
set -e; cd "$(dirname "$0")"; S=src
{ awk -v G=$S/gl.js -v X=$S/lfx.js -v A=$S/assets.js '/^\/\/@GL$/{while((getline l<G)>0)print l;next}/^\/\/@LFX$/{while((getline l<X)>0)print l;next}/^\/\/@ASSETS$/{while((getline l<A)>0)print l;next}{print}' $S/engine.js; echo; echo "// ---------- 诗句 ----------"; cat $S/poems.js; echo; sed '$d' $S/player.js; echo; cat $S/text.js; echo "}"; } > main.js
node --check main.js && echo built
V=$(sha256sum main.js | cut -c1-8); sed -i.bak -E "s#main\.js\?v=[0-9a-f]+#main.js?v=$V#" index.html && rm -f index.html.bak
