#!/usr/bin/env python3
"""Cross-check: the JS validator and this independent Python validator must agree on every file. Run: python3 -I training/test_validate.py"""
import copy, json, os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import validate_model as V
ROOT = os.path.join(HERE, "..")
JS = "const M=require(process.argv[1]+'/models/models.js'),fs=require('fs');const out={};for(const f of process.argv.slice(2)){out[f]=M.validateText(fs.readFileSync(f,'utf8')).ok;}console.log(JSON.stringify(out));"
def base():
    r = subprocess.run(["node", "-e", "const M=require(process.argv[1]+'/models/models.js'),E=require(process.argv[1]+'/engine/engine.js');const s={s:7};console.log(M.toJSON(M.validate(M.randomModel([M.N_OBS,24,24,M.N_ACT],()=>E.rngNext(s),'x')).model))", ROOT], capture_output=True, text=True, check=True)
    return json.loads(r.stdout)
def variants(m):
    out = {"good": m}
    def mut(name, f): c = copy.deepcopy(m); f(c); out[name] = c
    mut("version", lambda c: c.update(pvpModel=2)); mut("format", lambda c: c.update(format="x")); mut("engine", lambda c: c.update(engine=9)); mut("obs", lambda c: c.update(obsSpec="a"))
    mut("name0", lambda c: c.update(name="")); mut("name41", lambda c: c.update(name="x" * 41)); mut("nolayers", lambda c: c.update(layers=[]))
    mut("in", lambda c: c["layers"][0].update({"in": 26})); mut("chain", lambda c: c["layers"][1].update({"in": 5})); mut("outsz", lambda c: c["layers"][2].update({"out": 21}))
    mut("act", lambda c: c["layers"][0].update(act="sigmoid")); mut("wlen", lambda c: c["layers"][0]["w"].pop()); mut("blen", lambda c: c["layers"][0]["b"].append(0))
    mut("wbig", lambda c: c["layers"][0]["w"].__setitem__(3, 101)); mut("wneg", lambda c: c["layers"][0]["w"].__setitem__(3, -1e9)); mut("wstr", lambda c: c["layers"][0]["w"].__setitem__(0, "a")); mut("wnull", lambda c: c["layers"][0]["w"].__setitem__(0, None))
    mut("extra", lambda c: c.update(extra=1)); mut("layerextra", lambda c: c["layers"][0].update(code="x")); mut("metalist", lambda c: c.update(meta=[])); mut("metaunk", lambda c: c.update(meta={"script": "x"}))
    mut("metaok", lambda c: c.update(meta={"seed": 5, "note": "fine"})); mut("metabad", lambda c: c.update(meta={"seed": "x"})); mut("dim65", lambda c: c["layers"][0].update({"out": 65}))
    mut("deep", lambda c: c.update(layers=c["layers"] + c["layers"][1:2] * 3))
    mut("float_dims", lambda c: c["layers"][0].update({"in": 27.0}))
    return out
def main():
    d = tempfile.mkdtemp(prefix="pvpmodels-"); files = {}
    for k, v in variants(base()).items():
        p = os.path.join(d, k + ".json"); open(p, "w").write(json.dumps(v)); files[k] = p
    raw = {"badjson": "{nope", "nan": '{"pvpModel":1,"x":NaN}', "huge": " " * 300000, "array": "[]", "null": "null"}
    for k, t in raw.items(): p = os.path.join(d, k + ".json"); open(p, "w").write(t); files[k] = p
    for f in os.listdir(os.path.join(ROOT, "training", "out")) if os.path.isdir(os.path.join(ROOT, "training", "out")) else []:
        if f.endswith(".model.json"): files["trained:" + f] = os.path.join(ROOT, "training", "out", f)
    js = json.loads(subprocess.run(["node", "-e", JS, ROOT] + list(files.values()), capture_output=True, text=True, check=True).stdout)
    bad = 0
    for k, p in files.items():
        py = V.validate_text(open(p, encoding="utf-8").read()) is None
        if py != js[p]: bad += 1; print("DISAGREE", k, "js", js[p], "py", py)
    print(f"{len(files)} files compared, {bad} disagreements"); return 1 if bad else 0
if __name__ == "__main__": sys.exit(main())
