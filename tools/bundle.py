#!/usr/bin/env python3
"""kobalab majiang-core / majiang-ai (MIT) CommonJS 파일을 브라우저용 단일 파일로 묶는다."""
import os, json
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "vendor-src")
mods = {}
for pkg in ["majiang-core", "majiang-ai"]:
    d = os.path.join(SRC, pkg)
    for f in sorted(os.listdir(d)):
        if f.endswith(".js"):
            mods[f"{pkg}/{f[:-3]}"] = open(os.path.join(d, f), encoding="utf-8").read()
out = ["/* bundled: @kobalab/majiang-core, @kobalab/majiang-ai (MIT, Satoshi Kobayashi) - see vendor-src LICENSE files */",
       "(function(){const defs={},cache={};",
       "function req(from,name){let id;if(name==='@kobalab/majiang-core')id='majiang-core/index';else{const base=from.split('/')[0];id=base+'/'+name.replace(/^\\.\\//,'').replace(/\\.js$/,'');}",
       "if(cache[id])return cache[id].exports;const m={exports:{}};cache[id]=m;defs[id](m,m.exports,n=>req(id,n));return m.exports;}"]
for k, v in mods.items():
    out.append(f"defs[{json.dumps(k)}]=function(module,exports,require){{\n{v}\n}};")
out.append("window.Majiang=req('x/x','@kobalab/majiang-core');window.MajiangAI=req('majiang-ai/x','./index');})();")
open(os.path.join(ROOT, "public", "vendor", "majiang.js"), "w", encoding="utf-8").write("\n".join(out))
print("modules", len(mods))
