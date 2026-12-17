#!/usr/bin/env python3
"""Independent second implementation of the PvP model rules (see models/models.js). Used to cross-check the JS validator.
usage: python3 -I training/validate_model.py FILE   -> prints OK or REJECT:<reason>, exit 0/1"""
import json, math, sys
N_OBS, N_ACT, OBS, ACT = 27, 20, "obs-v1-27", "act-v1-20"
MAX_BYTES, MAX_LAYERS, MAX_DIM, MAX_PARAMS, MAX_W, MAX_MACS, ENGINE = 262144, 4, 64, 20000, 100, 20000, 1
META = {"trainer": 40, "seed": 0, "generations": 0, "baseline": 40, "winRate": 0, "games": 0, "scenarios": 40, "engine": 0, "trainedAt": 0, "note": 80}

def num(v): return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
def integer(v): return isinstance(v, int) and not isinstance(v, bool) or (isinstance(v, float) and v.is_integer())

def validate_text(text):
    if len(text) > MAX_BYTES: return "too large"
    try: o = json.loads(text, parse_constant=lambda c: (_ for _ in ()).throw(ValueError(c)))
    except Exception: return "not json"
    return validate(o)

def validate(o):
    if not isinstance(o, dict): return "not a model"
    if set(o) - {"pvpModel", "format", "name", "engine", "obsSpec", "actSpec", "layers", "meta"}: return "unknown field"
    if o.get("pvpModel") != 1 or o.get("format") != "mlp-v1" or o.get("engine") != ENGINE: return "version"
    if o.get("obsSpec") != OBS or o.get("actSpec") != ACT: return "spec"
    name = o.get("name")
    if not isinstance(name, str) or not (1 <= len(name.strip()) <= 40): return "name"
    L = o.get("layers")
    if not isinstance(L, list) or not (1 <= len(L) <= MAX_LAYERS): return "layers"
    prev, params, macs = N_OBS, 0, 0
    for l in L:
        if not isinstance(l, dict) or set(l) - {"in", "out", "act", "w", "b"}: return "layer shape"
        i, out = l.get("in"), l.get("out")
        if not (integer(i) and integer(out)) or not (1 <= i <= MAX_DIM and 1 <= out <= MAX_DIM): return "dims"
        i, out = int(i), int(out)
        if i != prev: return "chain"
        if l.get("act") not in ("tanh", "relu", "linear"): return "activation"
        w, b = l.get("w"), l.get("b")
        if not isinstance(w, list) or len(w) != i * out or not isinstance(b, list) or len(b) != out: return "lengths"
        params += len(w) + len(b); macs += len(w)
        if params > MAX_PARAMS: return "params"
        for x in w + b:
            if not num(x) or abs(x) > MAX_W: return "number"
        prev = out
    if prev != N_ACT: return "output"
    if macs > MAX_MACS: return "macs"
    m = o.get("meta")
    if m is not None:
        if not isinstance(m, dict): return "meta"
        for k, v in m.items():
            if k not in META: return "meta key"
            if META[k] == 0:
                if not num(v): return "meta number"
            elif not isinstance(v, str) or len(v) > META[k]: return "meta text"
    return None

if __name__ == "__main__":
    r = validate_text(open(sys.argv[1], encoding="utf-8").read())
    print("OK" if r is None else "REJECT:" + r); sys.exit(0 if r is None else 1)
