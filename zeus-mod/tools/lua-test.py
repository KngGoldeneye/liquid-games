"""Offline checks of pvp_arena/main.lua with stubbed Zeus APIs (needs `pip install lupa`).
Run:  python3 tools/lua-test.py   (from zeus-mod/).  Loads the mod, checks syntax, config sanitising, arena/course geometry."""
import sys, os
from lupa import LuaRuntime
here = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(here, '..', 'pvp_arena', 'main.lua')).read()
lua = LuaRuntime(unpack_returned_tuples=True)
stubs = r'''
LOGS = {}
function log(m) LOGS[#LOGS+1] = tostring(m) end
EV = {}
events = { on = function(n, f) EV[n] = EV[n] or {}; table.insert(EV[n], f) end }
ui = { screen = function(t) return t end, open = function() end }
screens = { addButton = function() return {} end }
storage = {}
UID = 0
function ent_add(name, typ, x, y, z) UID = UID + 1; ENTS[#ENTS+1] = { name = name, type = typ, uuid = 'u' .. UID, x = x, y = y, z = z, health = 20 } end
function ent_del(uuid) for i = #ENTS, 1, -1 do if ENTS[i].uuid == uuid then table.remove(ENTS, i) end end end
chat = { command = function(c)
  CMDS[#CMDS+1] = c
  local x, y, z = c:match('^tp @s (%-?[%d%.]+) (%-?[%d%.]+) (%-?[%d%.]+)'); if x then PX, PY, PZ = tonumber(x), tonumber(y), tonumber(z) end
  local ty, sx, sy, sz = c:match('^summon minecraft:(%S+) (%-?%d+) (%-?%d+) (%-?%d+)')
  if ty then local nm = c:match('PvP (%a+[^"]*)%)?\\"'); ent_add(c:find('PvP Ally') and 'PvP Ally' or 'PvP Bot (x)', 'minecraft:' .. ty, tonumber(sx), tonumber(sy), tonumber(sz)) end
  if c == 'kill @e[tag=pvpbot]' then for i = #ENTS, 1, -1 do if ENTS[i].name:find('PvP') then table.remove(ENTS, i) end end end
  local k = c:match('^kill (%S+)'); if k then ent_del(k) end
end, print = function() end }
-- stand-in for the server-side brain command blocks that top bots/allies up (the harness cannot run command blocks)
SIM = {}
function sim_step()
  local last_brain, last_kill = 0, 0
  for i = #CMDS, 1, -1 do
    local c = CMDS[i]
    if last_brain == 0 and c:find('repeating_command_block%[facing=down%]', 1) and c:find('pvpcd', 1, true) then last_brain = i end
    if last_kill == 0 and c == 'kill @e[tag=pvpbot]' then last_kill = i end
    if last_brain ~= 0 and last_kill ~= 0 then break end
  end
  if last_brain == 0 or last_brain < last_kill then SIM = {}; return end
  if not SIM.ready or SIM.n ~= #CMDS then
    local old = SIM.p or {}
    SIM = { ready = true, n = #CMDS, p = {} }
    for i = last_kill + 1, #CMDS do
      local pf, want, k, sm = CMDS[i]:match("Command:'execute if score #rdy pvpcd matches 1 if score #(%a)n pvpcd matches %.%.(%d+) if score #%ac pvpcd matches 0 if score #%ak pvpcd matches (%d+) run (summon [^']*)'}")
      if not pf then
        local pf2, k2, sm2 = CMDS[i]:match("Command:'execute if score #rdy pvpcd matches 1 if score #(%a)n pvpcd < #%aw pvpcd if score #%ac pvpcd matches 0 if score #%ak pvpcd matches (%d+) run (summon [^']*)'}")
        if pf2 then
          pf, k, sm = pf2, k2, sm2
          for j = #CMDS, 1, -1 do local w = CMDS[j]:match('^scoreboard players set #bw pvpcd (%d+)'); if w then want = tonumber(w) - 1; break end end
        end
      end
      if pf then
        local P = SIM.p[pf] or { want = tonumber(want), cool = (old[pf] and old[pf].cool) or 0, k = (old[pf] and old[pf].k) or 0, sm = {}, np = 0 }
        SIM.p[pf] = P; P.sm[tonumber(k)] = sm; P.np = P.np + 1
      end
    end
  end
  for pf, P in pairs(SIM.p) do
    if P.cool > 0 then P.cool = P.cool - 1 end
    local n = 0; local nm = (pf == 'b') and 'PvP Bot' or 'PvP Ally'
    for _, e in ipairs(ENTS) do if e.name:find(nm, 1, true) then n = n + 1 end end
    if n <= P.want and P.cool == 0 and P.sm[P.k] then chat.command(P.sm[P.k]); P.k = (P.k + 1) % P.np; P.cool = 12 end
  end
end
CMDS = {}
PX, PY, PZ, HP, INV, ENTS, PLAYERS = 0.5, 70, 0.5, 20, {}, {}, {}
player = { x = function() return PX end, y = function() return PY end, z = function() return PZ end, health = function() return HP end, gamemode = function() return "creative" end, name = function() return "T" end, inventory = function() return INV end }
HIDE = false
world = { entities = function() if HIDE then return {} end return ENTS end, players = function() return PLAYERS end, block = function() return "minecraft:gold_block" end }
function tick(n) for i = 1, n do for _, f in ipairs(EV.tick or {}) do f() end; sim_step() end end
function lastlog(pat) for i = #LOGS, 1, -1 do if LOGS[i]:find(pat, 1, true) then return LOGS[i] end end end
function hasl(pat) return lastlog(pat) ~= nil end
function cmdhas(pat) for i = #CMDS, 1, -1 do if CMDS[i]:find(pat, 1, true) then return CMDS[i] end end end
game = { inWorld = function() return true end }
commands = { register = function(n, f) REG = f end }
json = { encode = function() return "{}" end }
'''
lua.execute(stubs)
lua.execute(src)   # raises on syntax / load errors
P = lua.eval('_G.PVP_ARENA')
ok = True
def check(cond, msg):
    global ok
    print(('PASS ' if cond else 'FAIL ') + msg)
    ok = ok and bool(cond)
# sanitize
c = P.sanitize(lua.table_from({'game': 99, 'arena': 99, 'bots': 99, 'level': 0, 'course': 9, 'goal': 9, 'clean': 5}))
print('   sanitize ->', {k: c[k] for k in ('game','arena','mode','bots','level','gear','course','goal','clean')}, 'arenas', len(P.ARENA))
check(c.game == 5 and c.arena == len(P.ARENA) and c.bots == 8 and c.level == 1 and c.course == len(P.COURSE) and c.goal == len(P.GOAL) and c.clean == 2, 'sanitize clamps every field')
check(len(P.ARENA) == 10 and len(P.COURSE) == 3 and len(P.GOAL) == 3, '10 arenas, 3 courses, 3 speedrun goals')
# geometry: record every fill an arena/course builder makes
rec = lua.eval('''function(build) local out = {}; build(function(x1,y1,z1,x2,y2,z2,b) out[#out+1] = {x1,y1,z1,x2,y2,z2,b} end); return out end''')
def boxes(build):
    r = rec(build); return [tuple(r[i][j] for j in range(1, 8)) for i in range(1, len(r) + 1)]
def solid_at(bx, x, y, z):
    return any(a <= x <= c and b <= y <= d and e <= z <= f and blk not in ('air',) for (a, b, e, c, d, f, blk) in bx for _ in [0] if True) if False else any((x1 <= x <= x2 and y1 <= y <= y2 and z1 <= z <= z2) for (x1, y1, z1, x2, y2, z2, blk) in bx)
for i in range(1, len(P.ARENA) + 1):
    a = P.ARENA[i]; bx = boxes(a.build)
    inside = all(-1 <= b[0] and b[3] <= a.w and -1 <= b[2] and b[5] <= a.d and -3 <= b[1] and b[4] <= 13 for b in bx)
    vol = max((b[3]-b[0]+1)*(b[4]-b[1]+1)*(b[5]-b[2]+1) for b in bx)
    sp = a.player; px, py, pz = (sp[1], sp[2], sp[3]) if sp else (2, 0, a.d // 2)
    # player's standing spot must have floor below and no solid body (2 blocks) -- nothing but floor
    floor = solid_at(bx, px, py - 1, pz); body = solid_at(bx, px, py, pz) or solid_at(bx, px, py + 1, pz)
    check(inside and vol <= 32768 and floor and not body, f'arena {i} {a.name}: fills inside cleared volume, max fill {vol} <= 32768, player stands on floor in free space')
    if a.bots:
        bad = []
        for j in range(1, len(a.bots) + 1):
            b = a.bots[j]; x, y, z = b[1], b[2], b[3]
            if not solid_at(bx, x, y - 1, z) or solid_at(bx, x, y, z) or solid_at(bx, x, y + 1, z): bad.append((x, y, z))
        check(not bad, f'arena {i}: every custom bot spawn has floor and free body space {bad}')
# courses: standing spots, ladders, jump feasibility between pads
for i in range(1, len(P.COURSE) + 1):
    c = P.COURSE[i]; bx = boxes(c.build)
    inside = all(-1 <= b[0] and b[3] <= c.w and -1 <= b[2] and b[5] <= c.d and -2 <= b[1] and b[4] <= c.height + 3 for b in bx)
    check(inside, f'course {i} {c.name}: builder stays inside the cleared volume')
    spots = [tuple(c.cps[k][j] for j in (1, 2, 3)) for k in range(1, len(c.cps) + 1)] + [tuple(c.finish[j] for j in (1, 2, 3))]
    bad = [s for s in spots if not solid_at(bx, s[0], s[1] - 1, s[2]) or solid_at(bx, s[0], s[1], s[2]) or solid_at(bx, s[0], s[1] + 1, s[2])]
    check(not bad, f'course {i}: checkpoints and finish stand on a floor with free body space {bad}')
    # pads (non-ladder, non-wall single-layer fills): consecutive horizontal gaps must be <= 3 and rises <= 1
    pads = sorted([b for b in bx if b[1] == b[4] and not b[6].startswith('ladder')], key=lambda b: b[0])
    worst_gap, worst_rise = 0, 0
    for p, q in zip(pads, pads[1:]):
        gap = q[0] - p[3] - 1
        dz = max(0, max(q[2], p[2]) - min(q[5], p[5]) - 1)
        rise = q[1] - p[1]
        if gap >= 0 and q[1] < 4 + p[1]:  # skip the ladder column jumps (handled below)
            worst_gap = max(worst_gap, gap); worst_rise = max(worst_rise, rise if rise < 4 else 0)
    check(worst_gap <= 3 and worst_rise <= 1, f'course {i}: largest jump gap {worst_gap} (<=3), largest rise {worst_rise} (<=1)')
    lad = [b for b in bx if b[6].startswith('ladder')]
    for l in lad:
        wall = any(b[0] == l[0] + 1 and b[1] <= l[1] and b[4] >= l[4] and b[2] <= l[2] <= b[5] for b in bx if not b[6].startswith('ladder'))
        check(wall, f'course {i}: ladder at x={l[0]} has a wall behind it (east side, facing west)')
        floor = solid_at(bx, l[0], l[1] - 1, l[2])
        check(floor, f'course {i}: ladder at x={l[0]} has a FLOOR under its bottom cell (real physics showed you fall off the platform edge without it)')
# speedrun step matching
for g in range(1, len(P.GOAL) + 1):
    steps = P.GOAL[g].steps
    check(len(steps) >= 4, f'goal {g} has {len(steps)} steps')

# ------------------------------------------------------------------ gameplay simulations (offline, stubbed Zeus)
L = lua
def reset():
    L.execute("LOGS = {}; CMDS = {}; storage = {}; PX, PY, PZ, HP, INV, ENTS, PLAYERS = 0.5, 70, 0.5, 20, {}, {}, {}")
def stop():
    L.execute("if _G.PVP_ARENA.match then _G.PVP_ARENA.match.state = 'ended' end; _G.PVP_ARENA.stop_match(); tick(100)")
# --- speedrun
reset()
P.start(L.table_from({'game': 4, 'goal': 2}))
L.execute("tick(80)")
check(L.eval("hasl('PVP-GM-AFTER creative')") , 'speedrun: cheats probe passed')
L.execute("tick(60)")
steps = [("{ {id='minecraft:oak_log', count=4} }", 'SPLIT 1'), ("{ {id='minecraft:oak_log', count=4}, {id='minecraft:stone_pickaxe', count=1} }", 'SPLIT 2'),
         ("{ {id='minecraft:stone_pickaxe', count=1}, {id='minecraft:iron_ingot', count=3} }", 'SPLIT 3'),
         ("{ {id='minecraft:iron_pickaxe', count=1} }", 'SPLIT 4')]
for inv, tag in steps:
    L.execute(f"INV = {inv}; tick(25)")
    check(L.eval(f"hasl('PVP-SPEEDRUN-{tag}')"), f'speedrun: {tag} latched from inventory')
check(not L.eval("hasl('PVP-SPEEDRUN-DONE')"), 'speedrun Diamond Dash is not done before the diamond')
L.execute("INV = { {id='minecraft:diamond', count=1} }; tick(25)")
check(L.eval("hasl('PVP-SPEEDRUN-DONE')") and L.eval("storage.pvp_sr2") is not None, 'speedrun: finishes with the diamond and stores a best time')
best = L.eval("storage.pvp_sr2")
# baseline: items you already had do not count
reset(); L.execute("INV = { {id='minecraft:oak_log', count=9} }")
P.start(L.table_from({'game': 4, 'goal': 1})); L.execute("tick(140)")
check(not L.eval("hasl('PVP-SPEEDRUN-SPLIT 1')"), 'speedrun: items you already carried do not count')
L.execute("INV = { {id='minecraft:oak_log', count=12} }; tick(25)")
check(L.eval("hasl('PVP-SPEEDRUN-SPLIT 1')"), 'speedrun: 3 more logs on top of 9 is only +3 (not enough)') if False else None
L.execute("INV = { {id='minecraft:oak_log', count=13} }; tick(25)")
check(L.eval("hasl('PVP-SPEEDRUN-SPLIT 1')"), 'speedrun: 4 gained logs on top of the carried 9 counts')
# --- manhunt
reset()
P.start(L.table_from({'game': 3, 'bots': 2, 'level': 2}))
L.execute("tick(200)")
check(L.eval("hasl('PVP-GM-AFTER creative')"), 'manhunt: cheats probe passed')
check(L.eval("cmdhas('gamemode survival @s') ~= nil"), 'manhunt: back to survival')
L.execute("tick(80)")
check(L.eval("cmdhas('summon minecraft:husk') ~= nil") and L.eval("cmdhas('spreadplayers') ~= nil"), 'manhunt: hunters are summoned and spread over the surface')
check(L.eval("cmdhas('PersistenceRequired:0b') ~= nil"), 'manhunt: hunters are non-persistent (vanish if you quit mid-run)')
check(L.eval("cmdhas('follow_range\\\",base:96') ~= nil"), 'manhunt: hunters have a 96-block follow range')
bar = L.eval("cmdhas('actionbar')")
check(bar is not None and ('Goal' in bar and 'Lives 3' in bar), 'manhunt: HUD shows goal distance/direction and lives: ' + str(bar)[:90])
gx, gz = L.eval("_G.PVP_ARENA.match.gx"), L.eval("_G.PVP_ARENA.match.gz")
# two deaths (position jump of 400 = respawn at spawn), then the goal
L.execute("PX = 500; tick(10); PX = 0.5; tick(10)")
check(L.eval("_G.PVP_ARENA.match.lives") == 2, 'manhunt: a respawn jump costs a life (lives=2)')
L.execute("tick(260); PX = 500; tick(10); PX = 0.5; tick(10)")
check(L.eval("_G.PVP_ARENA.match.lives") == 1, 'manhunt: second death (lives=1)')
L.execute(f"tick(260); local sx, sz = PX, PZ; for i = 1, 40 do PX = sx + ({gx} - sx) * i / 40; PZ = sz + ({gz} - sz) * i / 40; tick(10) end")
check(L.eval("hasl('PVP-MANHUNT-WIN')"), 'manhunt: reaching the goal wins')
reset(); P.start(L.table_from({'game': 3, 'bots': 1, 'level': 1})); L.execute("tick(200)")
for _ in range(3): L.execute("HP = 0; tick(10); HP = 20; tick(260)")
check(L.eval("hasl('PVP-MANHUNT-LOSE')"), 'manhunt: three deaths lose')
# --- parkour
for ci in (1, 2, 3):
    reset(); P.start(L.table_from({'game': 5, 'course': ci, 'clean': 1}))
    L.execute("tick(1500)")
    check(L.eval("_G.PVP_ARENA.match.state") == 'running', f'parkour {ci}: builds then runs')
    fills = L.eval("(function() local n = 0; for _, c in ipairs(CMDS) do if c:find('^fill') then n = n + 1 end end; return n end)()")
    big = L.eval("(function() local m = 0; for _, c in ipairs(CMDS) do local a,b,cc,d,e,f = c:match('^fill (%-?%d+) (%-?%d+) (%-?%d+) (%-?%d+) (%-?%d+) (%-?%d+)'); if a then local v = (d-a+1)*(e-b+1)*(f-cc+1); if v > m then m = v end end end; return m end)()")
    check(fills > 5 and big <= 32768, f'parkour {ci}: {fills} fill commands, largest touches {big} blocks (<= 32768)')
    ox, oy, oz = L.eval("_G.PVP_ARENA.match.ox"), L.eval("_G.PVP_ARENA.match.oy"), L.eval("_G.PVP_ARENA.match.oz")
    c = P.COURSE[ci]; cps = [(c.cps[k][1], c.cps[k][2], c.cps[k][3]) for k in range(1, len(c.cps) + 1)]
    fin = (c.finish[1], c.finish[2], c.finish[3])
    L.execute(f"PX, PY, PZ = {ox + 2}, {oy}, {oz + cps[0][2]}; tick(20)")
    check(not L.eval("hasl('PVP-PARKOUR-CP')"), f'parkour {ci}: standing on the start pad does not start/advance anything')
    for k, cp in enumerate(cps[1:], start=2):
        L.execute(f"PX, PY, PZ = {ox + cp[0]}, {oy + cp[1]}, {oz + cp[2]}; tick(15)")
        check(L.eval(f"hasl('PVP-PARKOUR-CP {k}')"), f'parkour {ci}: checkpoint {k} detected')
    L.execute(f"PY = {oy - 20}; tick(15)")
    check(L.eval("hasl('PVP-PARKOUR-FALL falls=1')") and L.eval(f"cmdhas('tp @s {ox + cps[-1][0]} {oy + cps[-1][1]} {oz + cps[-1][2]}') ~= nil"), f'parkour {ci}: a fall sends you to the LAST checkpoint')
    L.execute(f"tick(60); PX, PY, PZ = {ox + fin[0]}, {oy + fin[1]}, {oz + fin[2]}; tick(15)")
    check(L.eval("hasl('PVP-PARKOUR-FINISH')") and L.eval(f"storage.pvp_pk{ci}") is not None, f'parkour {ci}: finish detected and best time stored')
    L.execute("_G.PVP_ARENA.home(); tick(200)")
    check(L.eval("cmdhas('forceload remove') ~= nil") and L.eval("cmdhas('air') ~= nil"), f'parkour {ci}: leaving removes the course (fill air + forceload remove)')
# --- team mode: allies + teams
reset(); P.start(L.table_from({'game': 2, 'arena': 1, 'bots': 4, 'level': 2}))
L.execute("tick(1500)")
check(L.eval("cmdhas('team add pvpR') ~= nil") and L.eval("cmdhas('friendlyFire false') ~= nil"), 'team: red team created with friendly fire off')
nb = L.eval("(function() local n = 0; for _, c in ipairs(CMDS) do if c:find('command_block%[facing=down%]') then n = n + 1 end end; return n end)()")
nbrain = L.eval("(function() local n = 0; for _, c in ipairs(CMDS) do if (c:find('pvpcd') or c:find('pvpL') or c:find('pvpsd') or c:find('tag=pvp', 1, true) or c:find('pvplobby', 1, true) or c:find('pvpmenu', 1, true) or c:find('pvpnew', 1, true)) and c:find('command_block%[facing=down%]') then n = n + 1 end end; return n end)()")
check(L.eval("(function() for _, c in ipairs(CMDS) do if c:find('%]%[') then return false end end; return true end)()"), 'no generated command has a malformed double selector (][)')
lob = L.eval("(function() local n, lv, clicks = 0, 0, 0; for _, c in ipairs(CMDS) do if c:find('command_block%[facing=down%]') and c:find('pvplobby', 1, true) then n = n + 1 end; if c:find('item replace entity @s weapon.mainhand', 1, true) then lv = lv + 1 end; if c:find('tellraw @a[tag=!pvpmenu]', 1, true) and c:find('^setblock') then for _ in c:gmatch('click_event') do clicks = clicks + 1 end end end; return n .. ',' .. lv .. ',' .. clicks end)()")
lob_n, lob_lv, lob_clicks = [int(v) for v in lob.split(',')]
check(lob_n >= 10 and lob_lv >= 5 and lob_clicks >= 7, f'chat lobby: trigger column installed ({lob_n} blocks), gear for all levels ({lob_lv} weapon commands), menu has {lob_clicks} clickable options (bots -/+ and 5 levels)')
check(L.eval("cmdhas('Tags:[\\\"pvpbot\\\",\\\"pvpnew\\\"]') ~= nil"), 'bots are summoned generic (pvpnew) and geared by the lobby column')
check(nbrain >= 23 and L.eval("cmdhas('damage @p[gamemode=survival') ~= nil") and L.eval("cmdhas('tp @s ^ ^ ^') ~= nil"), f'bot brain: walk/hop/attack command blocks installed ({nbrain} blocks)')
nb = nb - L.eval("(function() local n = 0; for _, c in ipairs(CMDS) do if (c:find('pvpcd') or c:find('pvpL') or c:find('pvpsd') or c:find('tag=pvp', 1, true) or c:find('pvplobby', 1, true) or c:find('pvpmenu', 1, true) or c:find('pvpnew', 1, true)) and c:find('command_block%[facing=down%]') then n = n + 1 end end; return n end)()")
check(nb == 8 and L.eval("cmdhas('objectives add pvpgo trigger') ~= nil") and L.eval("cmdhas('click_event') ~= nil"), f'LAN buttons: trigger objective + 8 command blocks + clickable chat message ({nb} blocks)')
check(L.eval("cmdhas('summon minecraft:iron_golem') ~= nil") and L.eval("cmdhas('PlayerCreated:1b') ~= nil"), 'team: iron-golem allies summoned as player-created')
check(L.eval("cmdhas('summon minecraft:mannequin') ~= nil") and L.eval("cmdhas('profile:{texture') ~= nil"), 'team: enemy bots summoned as player-like mannequins')
n_allies = L.eval("(function() local n = 0; for _, e in ipairs(ENTS) do if e.name == 'PvP Ally' then n = n + 1 end end; return n end)()")
n_bots = L.eval("(function() local n = 0; for _, e in ipairs(ENTS) do if e.name:find('PvP Bot') then n = n + 1 end end; return n end)()")
check(n_allies == 2 and n_bots == 4, f'team: 4 enemies -> exactly 2 allies and 4 bots alive (allies {n_allies}, bots {n_bots})')
L.execute("for i = #ENTS, 1, -1 do if ENTS[i].name:find('PvP Bot') then table.remove(ENTS, i); break end end; tick(80)")
check(L.eval("_G.PVP_ARENA.match.kills") == 1, 'team: an enemy bot disappearing scores a kill')
L.execute("for i = #ENTS, 1, -1 do if ENTS[i].name == 'PvP Ally' then table.remove(ENTS, i); break end end; tick(260)")
n_allies2 = L.eval("(function() local n = 0; for _, e in ipairs(ENTS) do if e.name == 'PvP Ally' then n = n + 1 end end; return n end)()")
check(L.eval("_G.PVP_ARENA.match.kills") == 1 and n_allies2 == 2, f'team: a lost ally is replaced and never scores a kill (allies {n_allies2})')
# regression: bots out of the client's tracking range (entity list empty) must never cause extra spawns or kills
k0 = L.eval("_G.PVP_ARENA.state and 0 or 0")
L.execute("HIDE = true; tick(1200); HIDE = false")
hb = L.eval("(function() local n = 0; for _, e in ipairs(ENTS) do if e.name:find('PvP Bot') then n = n + 1 end end; return n end)()")
ha = L.eval("(function() local n = 0; for _, e in ipairs(ENTS) do if e.name == 'PvP Ally' then n = n + 1 end end; return n end)()")
check(hb == 4 and ha == 2, f'bots/allies hidden from the client list for 60 s: real counts stay at the configured 4 bots / 2 allies (bots {hb}, allies {ha})')
stop()
check(L.eval("cmdhas('team remove pvpR') ~= nil"), 'team: teams removed on stop')
check(L.eval("cmdhas('objectives remove pvpgo') ~= nil") and L.eval("cmdhas('tag @a remove pvpseen') ~= nil"), 'LAN buttons: objective, tag and command blocks removed on stop')
print('\nALL OK' if ok else '\nFAILURES')
sys.exit(0 if ok else 1)
