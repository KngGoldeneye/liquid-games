-- name: PvP Arena
-- id: pvp_arena
-- version: 0.4.0
-- author: Liquid Home
-- Adds a "PvP Arena..." button to the Create New World screen. It opens a lobby (arena, mode, bots, level, gear).
-- Client-side mod: arenas/bots are built with commands in YOUR world (cheats must be ON). It is not a server.

local PVP = { screen = "", opened = 0, state = "idle", cfg = nil, pending = nil }


-- Arenas: size, altitude (oy) and a builder. Builders use f(x1,y1,z1,x2,y2,z2,block) in arena-relative coordinates
-- (x/z from the arena corner, y relative to the standing level; the floor's top block is y=-1).
local function walls(f, w, d, h, b)
  f(-1, 0, -1, w, h - 1, -1, b); f(-1, 0, d, w, h - 1, d, b); f(-1, 0, -1, -1, h - 1, d, b); f(w, 0, -1, w, h - 1, d, b)
end
local function pillars(f, list, h, b) for _, c in ipairs(list) do f(c[1], 0, c[2], c[1], h - 1, c[2], b or "chiseled_stone_bricks") end end
local ARENA = {
  { name = "Dojo 22x14 (y160)", w = 22, d = 14, oy = 160, build = function(f)
      f(-1, -1, -1, 22, -1, 14, "stone_bricks"); f(0, -1, 0, 21, -1, 13, "polished_andesite"); walls(f, 22, 14, 4, "stone_bricks")
      pillars(f, { {5,3},{5,10},{16,3},{16,10},{10,6},{11,7} }, 3) end },
  { name = "Open Pit 24x24 (y150)", w = 24, d = 24, oy = 150, build = function(f)
      f(-1, -1, -1, 24, -1, 24, "stone_bricks"); f(0, -1, 0, 23, -1, 23, "polished_andesite"); walls(f, 24, 24, 1, "stone_bricks")
      pillars(f, { {6,6},{17,6},{6,17},{17,17},{11,11},{12,12},{11,12},{12,11} }, 3) end },
  { name = "Sky Platform 16x16 (y230)", w = 16, d = 16, oy = 230, fall = true, build = function(f)
      f(0, -1, 0, 15, -1, 15, "polished_andesite"); f(0, -1, 0, 15, -1, 0, "gold_block"); f(0, -1, 15, 15, -1, 15, "gold_block")
      f(0, -1, 0, 0, -1, 15, "gold_block"); f(15, -1, 0, 15, -1, 15, "gold_block")
      pillars(f, { {4,4},{11,4},{4,11},{11,11} }, 2) end },
  { name = "Colosseum 42x42 (y140)", w = 42, d = 42, oy = 140, build = function(f)
      f(-1, -1, -1, 42, -1, 42, "smooth_sandstone"); walls(f, 42, 42, 5, "smooth_sandstone")
      for _, c in ipairs({ {0,0},{37,0},{0,37},{37,37} }) do f(c[1], 0, c[2], c[1] + 4, 9, c[2] + 4, "sandstone") end   -- corner towers
      f(14, 0, 14, 27, 0, 27, "cut_sandstone"); f(16, 1, 16, 25, 1, 25, "cut_sandstone"); f(18, 2, 18, 23, 2, 23, "cut_sandstone")   -- stepped dais
      pillars(f, { {8,8},{8,33},{33,8},{33,33},{21,6},{21,35},{6,21},{35,21} }, 4, "chiseled_sandstone") end },
  { name = "Tower 16x16 (y100)", w = 16, d = 16, oy = 100, build = function(f)
      f(-1, -1, -1, 16, -1, 16, "stone_bricks"); walls(f, 16, 16, 12, "stone_bricks")
      f(0, 4, 0, 15, 4, 3, "dark_oak_planks"); f(0, 4, 12, 15, 4, 15, "dark_oak_planks"); f(0, 4, 4, 3, 4, 11, "dark_oak_planks"); f(12, 4, 4, 15, 4, 11, "dark_oak_planks")  -- upper ring floor (+5)
      for i = 0, 4 do f(7 + i, 0, 4, 7 + i, i, 6, "stone_bricks") end    -- east ramp up to the ring
      for i = 0, 4 do f(8 - i, 0, 9, 8 - i, i, 11, "stone_bricks") end    -- west ramp (second way up/down)
    end,
    bots = { {5,0,5},{10,0,10},{2,5,8},{13,5,8},{8,5,2},{8,5,13},{2,5,2},{13,5,13} } },
  { name = "Bridge 40x9 (y180)", w = 40, d = 9, oy = 180, fall = true, build = function(f)
      f(0, -1, 0, 7, -1, 8, "polished_andesite"); f(32, -1, 0, 39, -1, 8, "polished_andesite"); f(8, -1, 2, 31, -1, 6, "stone_bricks")
      pillars(f, { {16,3},{24,5},{20,4} }, 2) end,
    player = { 3, 0, 4 }, bots = { {35,0,2},{35,0,6},{37,0,4},{33,0,4},{36,0,1},{36,0,7},{34,0,3},{34,0,5} } },
  { name = "Maze 28x28 (y120)", w = 28, d = 28, oy = 120, build = function(f)
      f(-1, -1, -1, 28, -1, 28, "stone_bricks"); f(0, -1, 0, 27, -1, 27, "mossy_stone_bricks"); walls(f, 28, 28, 4, "stone_bricks")
      f(0, 0, 6, 23, 3, 6, "stone_bricks"); f(27, 0, 6, 27, 3, 6, "stone_bricks")           -- row z=6, gap x=24..26
      f(4, 0, 12, 27, 3, 12, "stone_bricks")                                              -- row z=12, gap x=0..3
      f(0, 0, 18, 23, 3, 18, "stone_bricks"); f(27, 0, 18, 27, 3, 18, "stone_bricks")      -- row z=18, gap x=24..26
      f(4, 0, 24, 27, 3, 24, "stone_bricks") end,                                         -- row z=24, gap x=0..3
    player = { 2, 0, 2 }, bots = { {14,0,9},{14,0,15},{14,0,21},{14,0,26},{4,0,9},{24,0,15},{4,0,21},{24,0,26} } },
  { name = "Sky Islands 50x50 (y200)", w = 50, d = 50, oy = 200, fall = true, build = function(f)
      local isl = { {2,2},{39,2},{2,39},{39,39} }
      for _, c in ipairs(isl) do f(c[1], -1, c[2], c[1] + 8, -1, c[2] + 8, "grass_block"); f(c[1] + 1, -2, c[2] + 1, c[1] + 7, -3, c[2] + 7, "dirt") end
      f(19, -1, 19, 30, -1, 30, "grass_block"); f(20, -2, 20, 29, -3, 29, "dirt")                       -- centre island
      f(11, -1, 5, 38, -1, 7, "oak_planks"); f(11, -1, 42, 38, -1, 44, "oak_planks")                    -- north / south bridges
      f(5, -1, 11, 7, -1, 38, "oak_planks"); f(42, -1, 11, 44, -1, 38, "oak_planks")                    -- west / east bridges
      f(24, -1, 8, 26, -1, 18, "oak_planks"); f(24, -1, 31, 26, -1, 41, "oak_planks")                   -- spokes to the centre
      f(11, -1, 24, 18, -1, 26, "oak_planks"); f(31, -1, 24, 38, -1, 26, "oak_planks")
      pillars(f, { {5,5},{43,5},{5,43},{43,43},{21,21},{28,28} }, 3, "oak_log") end,
    player = { 22, 0, 22 }, bots = { {6,0,6},{43,0,6},{6,0,43},{44,0,44},{26,0,26},{20,0,28},{28,0,20},{24,0,24} } },
  { name = "Hill Fort 30x30 (y130)", w = 30, d = 30, oy = 130, build = function(f)
      f(-1, -1, -1, 30, -1, 30, "stone_bricks"); f(0, -1, 0, 29, -1, 29, "grass_block"); walls(f, 30, 30, 3, "mossy_stone_bricks")
      for _, c in ipairs({ {0,0},{27,0},{0,27},{27,27} }) do f(c[1], 0, c[2], c[1] + 2, 4, c[2] + 2, "stone_bricks") end    -- corner towers
      f(10, 0, 10, 19, 0, 19, "stone_bricks"); f(11, 1, 11, 18, 1, 18, "stone_bricks"); f(12, 2, 12, 17, 2, 17, "stone_bricks"); f(13, 3, 13, 16, 3, 16, "gold_block")   -- king's hill
      pillars(f, { {6,15},{23,15},{15,6},{15,23} }, 3, "mossy_cobblestone") end },
  { name = "Cornucopia 40x40 (y110)", w = 40, d = 40, oy = 110, build = function(f)
      local pl, pr
      for z = 0, 39 do
        local dz = z - 19.5; local hw = math.floor(math.sqrt(400 - dz * dz)); local x1, x2 = 20 - hw, 19 + hw
        f(x1, -1, z, x2, -1, z, "stone_bricks")
        if z == 0 or z == 39 then f(x1, 0, z, x2, 2, z, "stone_bricks")
        else
          f(math.min(x1, pl or x1), 0, z, math.max(x1, pl or x1), 2, z, "stone_bricks")
          f(math.min(x2, pr or x2), 0, z, math.max(x2, pr or x2), 2, z, "stone_bricks")
        end
        pl, pr = x1, x2
      end
      f(16, 0, 16, 23, 0, 23, "polished_andesite"); f(18, 1, 18, 21, 1, 21, "gold_block")                -- the cornucopia
      pillars(f, { {20,6},{20,33},{6,20},{33,20},{10,10},{29,10},{10,29},{29,29} }, 3, "stripped_oak_log") end },
}
local ARENAS = {}
for i, a in ipairs(ARENA) do ARENAS[i] = a.name end
PVP.ARENA = ARENA
local MODES  = { "Duel (1 bot)", "Free for all", "Practice (no score)" }
local LEVELS = { "Easy", "Normal", "Hard", "Expert", "Nightmare" }
local GEARS  = { "Starter (stone)", "Iron", "Diamond", "Archer (bow)" }
local GAMES  = { "PvP Arena", "Team Deathmatch", "Manhunt", "Speedrun", "Parkour" }
local CLEANS = { "On", "Off" }

-- Parkour courses (built only when chosen, at the shared remote site, removed afterwards). Coordinates are course-relative:
-- x runs along the course, z across, y 0 = standing level of the start pad. Jumps are kept within what a normal sprint jump
-- clears: easy gaps 2, medium gaps 3 (ice), hard gaps 2-3 on 1x1 pads with height changes. cps/finish are STANDING positions.
local function pad(f, x, z, w, d, y, b) f(x, y, z, x + w - 1, y, z + d - 1, b) end
local COURSE = {
  { name = "Stepping Stones (Easy)", w = 64, d = 7, oy = 120, height = 10,
    cps = { {2,0,3}, {24,0,3}, {46,9,3} }, finish = { 60, 9, 3 },
    build = function(f)
      pad(f, 0, 1, 5, 5, -1, "stone_bricks")
      for _, x in ipairs({ 7, 11, 15, 19 }) do pad(f, x, 3, 2, 2, -1, "stone_bricks") end
      pad(f, 23, 2, 4, 3, -1, "emerald_block")
      pad(f, 29, 3, 2, 2, 0, "stone_bricks"); pad(f, 33, 3, 2, 2, 1, "stone_bricks"); pad(f, 37, 3, 2, 2, 2, "stone_bricks")
      pad(f, 40, 2, 4, 3, 2, "stone_bricks")   -- 4 wide: the floor must continue UNDER the ladder cell (x=43), or you fall before you can grab it
      f(44, 3, 3, 44, 8, 3, "stone_bricks"); f(43, 3, 3, 43, 8, 3, "ladder[facing=west]")
      pad(f, 44, 2, 5, 3, 8, "emerald_block")
      pad(f, 51, 3, 2, 2, 8, "stone_bricks"); pad(f, 55, 3, 2, 2, 8, "stone_bricks")
      pad(f, 58, 1, 5, 5, 8, "diamond_block")
    end },
  { name = "Ice Run (Medium)", w = 70, d = 7, oy = 150, height = 4,
    cps = { {2,0,3}, {28,0,3}, {42,0,3} }, finish = { 66, 0, 3 },
    build = function(f)
      pad(f, 0, 1, 5, 5, -1, "stone_bricks")
      for _, x in ipairs({ 8, 13, 18, 23 }) do pad(f, x, 3, 2, 2, -1, "blue_ice") end
      pad(f, 27, 2, 4, 3, -1, "emerald_block")
      pad(f, 31, 3, 10, 1, -1, "oak_planks")
      pad(f, 41, 2, 4, 3, -1, "emerald_block")
      pad(f, 48, 1, 2, 2, -1, "stone_bricks"); pad(f, 52, 5, 2, 2, -1, "stone_bricks"); pad(f, 56, 1, 2, 2, -1, "stone_bricks"); pad(f, 60, 5, 2, 2, -1, "stone_bricks")
      pad(f, 64, 1, 5, 5, -1, "diamond_block")
    end },
  { name = "Skyline (Hard)", w = 61, d = 9, oy = 200, height = 12,
    cps = { {2,0,4}, {23,2,4}, {40,2,4}, {44,10,4} }, finish = { 57, 10, 4 },
    build = function(f)
      -- 1x1 pads with 2-block gaps (a 3-gap onto a 1x1 pad was borderline impossible even for a perfect sprint-jump in the real-physics test)
      pad(f, 0, 2, 5, 5, -1, "stone_bricks")
      pad(f, 7, 4, 1, 1, -1, "stone_bricks"); pad(f, 10, 4, 1, 1, -1, "stone_bricks"); pad(f, 13, 4, 1, 1, 0, "stone_bricks")
      pad(f, 16, 4, 1, 1, 0, "stone_bricks"); pad(f, 19, 4, 1, 1, 1, "stone_bricks")
      pad(f, 22, 3, 3, 3, 1, "emerald_block")
      pad(f, 27, 3, 2, 1, 1, "stone_bricks"); pad(f, 31, 5, 2, 1, 1, "stone_bricks"); pad(f, 35, 3, 2, 1, 1, "stone_bricks")   -- zig-zag: 2-long pads (diagonal 1x1 pads overshot in the real-physics test)
      pad(f, 39, 3, 4, 3, 1, "emerald_block")                  -- 4 wide: floor under the ladder cell (x=42)
      f(43, 2, 4, 43, 9, 4, "stone_bricks"); f(42, 2, 4, 42, 9, 4, "ladder[facing=west]")
      pad(f, 43, 3, 4, 3, 9, "emerald_block")
      pad(f, 49, 4, 1, 1, 9, "stone_bricks"); pad(f, 52, 4, 1, 1, 9, "stone_bricks")
      pad(f, 55, 2, 5, 5, 9, "diamond_block")
    end },
}
local COURSE_NAMES = {}
for i, c in ipairs(COURSE) do COURSE_NAMES[i] = c.name end
PVP.COURSE = COURSE

-- Speedrun goals: steps are latched when you have GAINED that many items since the run started (crafting later does not undo them).
local function is_log(id) return id:find("_log$") ~= nil or id:find("_stem$") ~= nil end
local S_LOGS = { text = "4 logs", n = 4, test = is_log }
local S_STONEPICK = { text = "stone pickaxe", n = 1, id = "minecraft:stone_pickaxe" }
local S_INGOTS3 = { text = "3 iron ingots", n = 3, id = "minecraft:iron_ingot" }
local S_IRONPICK = { text = "iron pickaxe", n = 1, id = "minecraft:iron_pickaxe" }
local GOAL = {
  { name = "Quick Iron Pickaxe", steps = { S_LOGS, S_STONEPICK, S_INGOTS3, S_IRONPICK } },
  { name = "Diamond Dash", steps = { S_LOGS, S_STONEPICK, S_INGOTS3, S_IRONPICK, { text = "a diamond", n = 1, id = "minecraft:diamond" } } },
  { name = "Bucket and Fire", steps = { S_LOGS, S_STONEPICK, { text = "4 iron ingots", n = 4, id = "minecraft:iron_ingot" }, { text = "bucket", n = 1, id = "minecraft:bucket" }, { text = "flint and steel", n = 1, id = "minecraft:flint_and_steel" } } },
}
local GOAL_NAMES = {}
for i, g in ipairs(GOAL) do GOAL_NAMES[i] = g.name end
PVP.GOAL = GOAL

local DEFAULT = { game = 1, arena = 1, mode = 2, bots = 2, level = 2, gear = 2, course = 1, goal = 1, clean = 1 }

local function clamp(v, lo, hi) v = tonumber(v) or lo; if v < lo then return lo end; if v > hi then return hi end; return math.floor(v) end
function PVP.sanitize(c)
  c = type(c) == "table" and c or {}
  return { game = clamp(c.game or DEFAULT.game, 1, #GAMES), arena = clamp(c.arena or DEFAULT.arena, 1, #ARENAS), mode = clamp(c.mode or DEFAULT.mode, 1, #MODES),
           bots = clamp(c.bots or DEFAULT.bots, 1, 4), level = clamp(c.level or DEFAULT.level, 1, #LEVELS), gear = clamp(c.gear or DEFAULT.gear, 1, #GEARS),
           course = clamp(c.course or DEFAULT.course, 1, #COURSE), goal = clamp(c.goal or DEFAULT.goal, 1, #GOAL), clean = clamp(c.clean or DEFAULT.clean, 1, 2) }
end

local KEYS = { "game", "arena", "mode", "bots", "level", "gear", "course", "goal", "clean" }
local function load_cfg()
  local c = {}
  for _, k in ipairs(KEYS) do local ok, v = pcall(function() return storage["pvp_" .. k] end); c[k] = ok and tonumber(v) or nil end
  log("PVP-CFG-LOAD game=" .. tostring(c.game) .. " arena=" .. tostring(c.arena) .. " mode=" .. tostring(c.mode))
  PVP.cfg = PVP.sanitize(c)
end
local function write_cfg()
  local c = PVP.dirty; PVP.dirty = nil
  if not c then return end
  local ok, err = pcall(function() for _, k in ipairs(KEYS) do storage["pvp_" .. k] = c[k] end end)
  log("PVP-CFG-WRITTEN ok=" .. tostring(ok) .. " " .. tostring(err or ""))
end
local function save_cfg()
  -- The callback only marks the config dirty; the tick handler writes it. Zeus flushes mod `storage` to disk about 10-15 s
  -- after a write (verified), so closing the game within that window loses the last change.
  log("PVP-CFG-SAVE " .. PVP.summary(PVP.cfg))
  local d = {}; for _, k in ipairs(KEYS) do d[k] = PVP.cfg[k] end; PVP.dirty = d
end

function PVP.summary(c)
  local g = c.game
  if g == 1 then return "PvP / " .. ARENAS[c.arena] .. " / " .. MODES[c.mode] .. " / " .. c.bots .. " bots / " .. LEVELS[c.level] .. " / " .. GEARS[c.gear]
  elseif g == 2 then return "Team / " .. ARENAS[c.arena] .. " / " .. c.bots .. " enemies / " .. LEVELS[c.level] .. " / " .. GEARS[c.gear]
  elseif g == 3 then return "Manhunt / " .. c.bots .. " hunters / " .. LEVELS[c.level]
  elseif g == 4 then return "Speedrun / " .. GOAL[c.goal].name
  else return "Parkour / " .. COURSE[c.course].name end
end

function PVP.open_lobby()
  load_cfg()
  local c = PVP.cfg
  local scr = ui.screen({ title = "PvP Arena", init = function(s)
    local function build()
      s:clear()
      local g = c.game
      local function cycle(label, list, key, x, y, w, rebuild)
        s:button({ text = label .. ": " .. list[c[key]], x = x, y = y, width = w, height = 20, onClick = function(wd)
          c[key] = (c[key] % #list) + 1; wd.text = label .. ": " .. list[c[key]]
          if rebuild then PVP.lobby_rebuild = build end      -- rebuilt on the next tick (never destroy a widget inside its own callback)
        end })
      end
      cycle("Game", GAMES, "game", 10, 18, 190, true)
      if g == 1 or g == 2 then cycle("Arena", ARENAS, "arena", 210, 18, 200) end
      if g == 4 then cycle("Goal", GOAL_NAMES, "goal", 210, 18, 200) end
      if g == 5 then cycle("Course", COURSE_NAMES, "course", 210, 18, 200) end
      if g == 1 then cycle("Mode", MODES, "mode", 10, 42, 190) end
      if g <= 2 then cycle("Gear", GEARS, "gear", 210, 42, 200) end
      if g <= 3 then
        s:slider({ label = (g == 3) and "Hunters" or (g == 2 and "Enemies" or "Bots"), min = 1, max = 4, value = c.bots, step = 1, x = 10, y = 66, width = 190, height = 20,
                   onChange = function(v) c.bots = clamp(v, 1, 4) end })
        s:slider({ label = "Level (1 Easy .. 5 Nightmare)", min = 1, max = 5, value = c.level, step = 1, x = 210, y = 66, width = 200, height = 20,
                   onChange = function(v) c.level = clamp(v, 1, 5) end })
      end
      if g == 1 or g == 2 or g == 5 then cycle("Remove arena afterwards", CLEANS, "clean", 10, 90, 190) end
      local help = {
        { "PvP: you vs bots in an arena built far away.", "Friends: start first, then Open to LAN (Allow Cheats ON)." },
        { "Team: you + golem allies (red) vs bots (blue). First", "to 15 kills. Friends: start first, then Open to LAN." },
        { "Manhunt: reach the goal (200-450 blocks away) in your", "own world. Hunters track you. 3 lives. Needs cheats." },
        { "Speedrun: a timer and a short item checklist, in your", "own world (random seed = new world). Needs cheats." },
        { "Parkour: a built course with checkpoints and a timer.", "Fall = back to your last checkpoint. Best time saved." },
      }
      s:label({ text = help[g][1], x = 10, y = 118 }); s:label({ text = help[g][2], x = 10, y = 130 })
      s:label({ text = "New world: Allow Cheats ON. Existing: Edit > Make Backup first.", x = 10, y = 146 })
      s:label({ text = "/pvp home returns you, /pvp clear removes the arena.", x = 10, y = 158 })
      s:button({ text = "Start", x = 10, y = 190, width = 190, height = 20, onClick = function()
        PVP.cfg = PVP.sanitize(c); save_cfg(); PVP.pending = PVP.cfg; PVP.state = "pending"
        log("PVP-LOBBY-START " .. PVP.summary(PVP.cfg))
        s:close()
      end })
      s:button({ text = "Back", x = 210, y = 190, width = 200, height = 20, onClick = function() s:close() end })
    end
    build()
  end })
  ui.open(scr)
end

local function on_create_world(s)
  local w = screens.addButton(s, { onClick = function()
    PVP.opened = PVP.opened + 1
    log("PVP-BUTTON-CLICKED")
    PVP.open_lobby()
  end })
  w.x = 109 w.y = 158 w.width = 208 w.height = 20 w.text = "PvP Arena..."
  PVP.button = w
end

local function on_select_world(s)
  local w = screens.addButton(s, { onClick = function() log("PVP-SELECT-BUTTON-CLICKED"); PVP.open_lobby() end })
  w.x = 330 w.y = 3 w.width = 90 w.height = 16 w.text = "PvP Arena..."
end
events.on("screen_open", function(e) PVP.screen = tostring(e.title or ""); log("PVP-SCREEN " .. PVP.screen) end)
events.on("screen_init", function(s)
  if PVP.screen == "Create New World" then on_create_world(s) elseif PVP.screen == "Select World" then on_select_world(s) end
end)


---------------------------------------------------------------------------------------------------
-- Match runtime: command queue (one command per N ticks), arena build, gear, bots, scoring.
---------------------------------------------------------------------------------------------------
local Q = {}            -- queue of { wait = ticks, fn = function }
local function qpush(wait, fn) Q[#Q + 1] = { wait = wait or 1, fn = fn } end
local function qwait(cond, maxticks, label) Q[#Q + 1] = { wait = 1, fn = function() end, cond = cond, left = maxticks or 600, label = label } end
local function block_loaded(x, y, z) local ok, b = pcall(world.block, x, y, z); return ok and b ~= nil end
local function cmd(c) return function() local ok, err = pcall(chat.command, c); if not ok then log("PVP-CMD-FAIL " .. c .. " :: " .. tostring(err)) end end end
local function qcmd(c, wait) qpush(wait or 1, cmd(c)) end

-- Level table: bots are vanilla husks (do not burn in daylight) scaled by data, like the standalone game.
local LEVEL = {
  { name = "Easy",      hp = 12, speed = 0.20, dmg = 2, weapon = "wooden_sword",    armor = nil },
  { name = "Normal",    hp = 20, speed = 0.24, dmg = 3, weapon = "stone_sword",     armor = "leather" },
  { name = "Hard",      hp = 26, speed = 0.27, dmg = 4, weapon = "iron_sword",      armor = "iron" },
  { name = "Expert",    hp = 32, speed = 0.30, dmg = 5, weapon = "diamond_sword",   armor = "diamond" },
  { name = "Nightmare", hp = 44, speed = 0.33, dmg = 6, weapon = "netherite_sword", armor = "netherite" },
}
PVP.LEVEL = LEVEL
for i, L in ipairs(LEVEL) do L.lv = i end
local SKINS = { "steve", "alex", "ari", "efe", "kai", "makena", "noor", "sunny", "zuri" }   -- vanilla player skins (asset ids: no network lookup)
local skin_n = 0
local KILL_LIMIT = { 3, 10, 0 }          -- per mode: duel, ffa, practice(0 = endless)

-- ONE fixed remote site for every arena and course in a world (never relative to where you stand): Minecraft keeps every chunk it
-- generates saved even after the arena is cleared to air, so reusing the same chunks means the storage cost is paid once per world,
-- not once per match. 30000 blocks is far beyond anything normally built.
local SITE_X, SITE_Z = 30000, 30000

local function fillbox(x1, y1, z1, x2, y2, z2, b, wait)   -- a fill may touch at most 32768 blocks: split along z
  local area = (x2 - x1 + 1) * (y2 - y1 + 1)
  local slab = math.max(1, math.floor(30000 / area))
  local z = z1
  while z <= z2 do
    local ze = math.min(z2, z + slab - 1)
    qcmd(("fill %d %d %d %d %d %d minecraft:%s"):format(x1, y1, z, x2, y2, ze, b), wait or 1)
    z = ze + 1
  end
end
function PVP.build_arena(a, ox, oy, oz)
  local function f(x1, y1, z1, x2, y2, z2, b) fillbox(ox + x1, oy + y1, oz + z1, ox + x2, oy + y2, oz + z2, b, 1) end
  -- clear the volume first (natural terrain/trees at a remote spot would suffocate players). glass-then-air so both fills always
  -- change something (a fill that changes nothing prints "No blocks were filled").
  f(-1, -1, -1, a.w, 13, a.d, "glass"); f(-1, -1, -1, a.w, 13, a.d, "air")
  a.build(f)
end

local function give_player_gear(g, who)
  who = who or "@s"
  local sets = {
    { weapon = "stone_sword",   armor = nil },
    { weapon = "iron_sword",    armor = "iron" },
    { weapon = "diamond_sword", armor = "diamond" },
    { weapon = "bow",           armor = "leather" },
  }
  local k = sets[g]
  qcmd("give " .. who .. " minecraft:" .. k.weapon, 1)
  if k.weapon == "bow" then qcmd("give " .. who .. " minecraft:arrow 48", 1); qcmd("give " .. who .. " minecraft:stone_sword", 1) end
  qcmd("give " .. who .. " minecraft:cooked_beef 16", 1)
  qcmd("give " .. who .. " minecraft:shield", 1)
  if k.armor then
    for slot, piece in pairs({ head = "helmet", chest = "chestplate", legs = "leggings", feet = "boots" }) do
      qcmd(("item replace entity %s armor.%s with minecraft:%s_%s"):format(who, slot, k.armor, piece), 1)
    end
  end
end

local function bot_command(L, x, y, z, follow, persist)
  if L == nil then   -- generic arena bot: gear, health, level tag and name are applied right after the summon by PVP.install_lobby
    skin_n = skin_n + 1
    return ("summon minecraft:mannequin %d %d %d {Tags:[\"pvpbot\",\"pvpnew\"],CustomName:\"PvP Bot\",CustomNameVisible:1b,hide_description:1b,profile:{texture:\"minecraft:entity/player/wide/%s\"}}")
      :format(x, y, z, SKINS[(skin_n - 1) % #SKINS + 1])
  end
  local eq = ("mainhand:{id:\"minecraft:%s\",count:1}"):format(L.weapon)
  if L.armor then
    eq = eq .. (",head:{id:\"minecraft:%s_helmet\",count:1},chest:{id:\"minecraft:%s_chestplate\",count:1},legs:{id:\"minecraft:%s_leggings\",count:1},feet:{id:\"minecraft:%s_boots\",count:1}"):format(L.armor, L.armor, L.armor, L.armor)
  end
  if follow then   -- manhunt hunters chase across real terrain: they need vanilla pathfinding, so they stay husks
    return ("summon minecraft:husk %d %d %d {Tags:[\"pvpbot\"],CustomName:\"PvP Bot (%s)\",PersistenceRequired:%db,CanPickUpLoot:0b,equipment:{%s},attributes:[{id:\"minecraft:max_health\",base:%d},{id:\"minecraft:movement_speed\",base:%.2f},{id:\"minecraft:attack_damage\",base:%d},{id:\"minecraft:follow_range\",base:%d}],Health:%df}")
      :format(x, y, z, L.name, (persist == false) and 0 or 1, eq, L.hp, L.speed, L.dmg, follow, L.hp)
  end
  -- arena bots look like players (mannequins); the server-side "brain" command blocks (PVP.install_brain) walk and fight for them
  skin_n = skin_n + 1
  return ("summon minecraft:mannequin %d %d %d {Tags:[\"pvpbot\",\"pvpL%d\"],CustomName:\"PvP Bot (%s)\",CustomNameVisible:1b,hide_description:1b,profile:{texture:\"minecraft:entity/player/wide/%s\"},equipment:{%s},attributes:[{id:\"minecraft:max_health\",base:%d}],Health:%df}")
    :format(x, y, z, L.lv, L.name, SKINS[(skin_n - 1) % #SKINS + 1], eq, L.hp, L.hp)
end

local function spawn_points(a, ox, oy, oz, n)
  local pts = {}
  for i = 1, n do
    if a.bots then local r = a.bots[(i - 1) % #a.bots + 1]; pts[i] = { x = ox + r[1], y = oy + r[2], z = oz + r[3] }
    else
      local ang = (i - 1) * (2 * math.pi / math.max(n, 1))
      pts[i] = { x = math.floor(ox + a.w * 0.5 + math.cos(ang) * (a.w * 0.35)), y = oy, z = math.floor(oz + a.d * 0.5 + math.sin(ang) * (a.d * 0.35)) }
    end
  end
  return pts
end

local function pv(k) local v = player[k]; if type(v) == "function" then local ok, r = pcall(v); return ok and r or nil end; return v end
-- Match state
local M = nil
local function say(msg) pcall(chat.print, "[PvP] " .. msg) end
local function actionbar(msg)
  local ok = pcall(chat.command, 'title @s actionbar {"text":"' .. msg .. '"}')
  return ok
end

local function list_bots()
  local out = {}
  local ok, ents = pcall(world.entities)
  if not ok or type(ents) ~= "table" then return out end
  for _, e in ipairs(ents) do
    local nm = tostring(e.name or "")
    if nm:find("PvP Bot", 1, true) then out[#out + 1] = e end
  end
  return out
end

local function ally_command(x, y, z)
  return ("summon minecraft:iron_golem %d %d %d {Tags:[\"pvpbot\",\"pvpally\"],CustomName:\"PvP Ally\",PlayerCreated:1b,PersistenceRequired:1b,attributes:[{id:\"minecraft:max_health\",base:60},{id:\"minecraft:attack_damage\",base:8},{id:\"minecraft:movement_speed\",base:0.25}],Health:60f}"):format(x, y, z)
end
local function list_named(prefix)
  local out = {}
  local ok, ents = pcall(world.entities)
  if not ok or type(ents) ~= "table" then return out end
  for _, e in ipairs(ents) do if tostring(e.name or ""):find(prefix, 1, true) then out[#out + 1] = e end end
  return out
end
local function atan2(y, x)
  if x > 0 then return math.atan(y / x) elseif x < 0 then return math.atan(y / x) + (y >= 0 and math.pi or -math.pi)
  elseif y > 0 then return math.pi / 2 elseif y < 0 then return -math.pi / 2 else return 0 end
end
local DIRS = { "E", "SE", "S", "SW", "W", "NW", "N", "NE" }     -- +x is east, +z is south
local function dir_name(dx, dz)
  local a = atan2(dz, dx); if a < 0 then a = a + 2 * math.pi end
  return DIRS[math.floor((a + math.pi / 8) / (math.pi / 4)) % 8 + 1]
end
local function fmt_time(ticks) local sec = ticks / 20; return ("%02d:%04.1f"):format(math.floor(sec / 60), sec % 60) end

local function player_spawn(a, ox, oy, oz)
  local p = a.player or { 2, 0, math.floor(a.d / 2) }
  return ox + p[1], oy + p[2], oz + p[3]
end

function PVP.start_match(cfg)
  cfg = PVP.sanitize(cfg)
  if not game.inWorld() then say("Join a world first."); return false end
  local a = ARENA[cfg.arena]
  local L = LEVEL[cfg.level]
  local team = (cfg.game == 2)
  local nbots = team and cfg.bots or ((cfg.mode == 1) and 1 or cfg.bots)
  local hx, hy, hz = pv('x'), pv('y'), pv('z')
  local px, pz = math.floor(hx), math.floor(hz)
  -- The arena is built at the fixed remote site (x=30000), never near the player, so nothing in an existing world is overwritten.
  local ox, oy, oz = SITE_X, a.oy, SITE_Z
  local gm = tostring(pv('gamemode') or "")
  M = { kind = team and "team" or "pvp", team = team, na = team and math.max(1, math.floor(cfg.bots / 2)) or 0, tid = os.time() % 100000,
        limit = team and 15 or KILL_LIMIT[cfg.mode], noscore = (not team and cfg.mode == 3),
        cfg = cfg, a = a, L = L, ox = ox, oy = oy, oz = oz, n = nbots, state = "building", kills = 0, deaths = 0, seen = {}, t = 0, respawn = {}, pending = 0,
        home = { x = hx, y = hy, z = hz, gm = gm }, friends = {}, sbk = "pvpk" .. (os.time() % 100000), sbd = "pvpd" .. (os.time() % 100000) }
  PVP.match = M
  say("Building " .. PVP.summary(cfg) .. " - far away (x=30000), your world is untouched. /pvp home returns you.")
  qcmd("gamemode creative @s", 1)                                                   -- no falling/dying while we build (also the cheats probe)
  do  -- cheats check: without cheats the gamemode command is silently refused; give the client up to 5 s to see the change
    local n = 0
    Q[#Q + 1] = { wait = 1, fn = function() end, left = 160, label = "cheats check", cond = function()
      n = n + 1
      local g = tostring(pv('gamemode') or ""):lower()
      if g:find("creat") then log("PVP-GM-AFTER " .. g .. " n=" .. n); return true end
      if n >= 100 and (g:find("surv") or g:find("adven")) then
        log("PVP-GM-AFTER " .. g .. " n=" .. n .. " -> no cheats")
        M.state = "ended"; Q = {}
        say("Commands are not allowed in this world. Create it with Allow Cheats ON, or use Open to LAN > Allow Cheats.")
        return true
      end
      return false
    end }
  end
  qcmd("gamerule send_command_feedback false", 1); qcmd("gamerule command_block_output false", 1); qcmd("gamerule show_advancement_messages false", 1); qcmd("gamerule show_death_messages false", 1); qcmd("gamerule keep_inventory true", 1); qcmd("gamerule immediate_respawn true", 1); PVP.quiet = true
  qcmd("time set noon", 1); qcmd("weather clear", 1)
  qcmd(("forceload add %d %d %d %d"):format(ox - 2, oz - 2, ox + a.w + 2, oz + a.d + 2), 2)   -- server loads the arena chunks
  do  -- teleport there (retry until we really arrive: far chunks need time to generate)
    local tx, tz = ox + 2, oz + math.floor(a.d / 2)
    local tries = 0
    Q[#Q + 1] = { wait = 1, fn = function() end, left = 1200, label = "arrive at arena", cond = function()
      if M.state == "ended" then return true end
      tries = tries + 1
      if tries % 40 == 1 then pcall(chat.command, ("tp @s %d %d %d"):format(tx, oy + 8, tz)) end
      local x, z = pv('x'), pv('z')
      return type(x) == "number" and math.abs(x - tx) < 6 and math.abs(z - tz) < 6
    end }
    -- chunk-ready probe: set a marker block and read it back (the client is near now, so it can see it)
    local pt = 0
    Q[#Q + 1] = { wait = 1, fn = function() end, left = 160, label = "arena chunk ready", cond = function()
      if M.state == "ended" then return true end
      pt = pt + 1
      if pt == 1 then pcall(chat.command, ("setblock %d %d %d minecraft:gold_block"):format(ox, oy - 1, oz)) end   -- once only: repeating it prints "Could not set the block"
      local ok, b = pcall(world.block, ox, oy - 1, oz)
      return ok and tostring(b):find("gold_block", 1, true) ~= nil
    end }
  end
  qpush(10, function() log("PVP-CHUNKS-LOADED") end)
  qcmd("kill @e[tag=pvpbot]", 1)   -- leftovers of an earlier match (persistent entities the client cannot see from afar)
  PVP.build_arena(a, ox, oy, oz)
  local sx, sy, sz = player_spawn(a, ox, oy, oz)
  M.spawn = { x = sx, y = sy, z = sz }
  qcmd(("tp @s %d %d %d -90 0"):format(sx, sy, sz), 4)
  qcmd("gamemode survival @s", 2)
  qcmd("effect give @s minecraft:saturation 1000000 0 true", 1)
  give_player_gear(cfg.gear)
  -- server-side scoreboard: kills of the arena bots and deaths per player; shows for every player (friends need no mod)
  qcmd(('scoreboard objectives add %s minecraft.killed:minecraft.mannequin {"text":"Bot kills"}'):format(M.sbk), 1)
  qcmd(('scoreboard objectives add %s deathCount {"text":"Deaths"}'):format(M.sbd), 1)
  qcmd(("scoreboard objectives setdisplay sidebar %s"):format(M.sbk), 1)
  qcmd(("scoreboard objectives setdisplay list %s"):format(M.sbd), 1)
  PVP.install_buttons(M)
  M.pts = spawn_points(a, ox, oy, oz, nbots)
  if team then   -- red = you + allies (friendly fire off), blue = enemy bots
    qcmd(("team add pvpR%d"):format(M.tid), 1); qcmd(("team modify pvpR%d color red"):format(M.tid), 1); qcmd(("team modify pvpR%d friendlyFire false"):format(M.tid), 1)
    qcmd(("team add pvpB%d"):format(M.tid), 1); qcmd(("team modify pvpB%d color blue"):format(M.tid), 1)
    qcmd(("team join pvpR%d @s"):format(M.tid), 1)
    M.apts = {}
    for i = 1, M.na do M.apts[i] = { x = sx + 1 + (i % 3), y = sy, z = sz + ((i - 1) % 5) - 2 } end
  end
  PVP.install_brain(M)
  PVP.install_lobby(M)
  PVP.install_tactics(M)
  qpush(10, function() if M.state ~= "ended" then M.state = "running"; M.t = 0; M.grace = 100; M.live = 0; say("Fight! " .. ((M.limit > 0) and ("First to " .. M.limit .. " kills.") or "Practice: no score."))
    say(("Friends: Zeus pauses mods while a world is open to LAN. Open LAN with Allow Cheats ON, then run /tp @a %d %d %d"):format(M.spawn.x, M.spawn.y, M.spawn.z)) end end)
  return true
end

local function unquiet()
  if PVP.quiet then   -- restore the quiet rules first (silently), the feedback rule last: only that one line is printed
    PVP.quiet = false
    pcall(chat.command, "gamerule command_block_output true"); pcall(chat.command, "gamerule show_advancement_messages true"); pcall(chat.command, "gamerule show_death_messages true"); pcall(chat.command, "gamerule keep_inventory false"); pcall(chat.command, "gamerule immediate_respawn false")
    pcall(chat.command, "gamerule send_command_feedback true")
  end
end
local function go_home(m)
  if not m or not m.home then return false end
  local hx, hy, hz = m.home.x, m.home.y, m.home.z
  -- the server unloads your original area while you are far away, and tp into an unloaded chunk is refused:
  -- load that chunk first, then retry the teleport until we really arrive.
  qcmd(("forceload add %d %d"):format(math.floor(hx), math.floor(hz)), 2)
  local tries = 0
  Q[#Q + 1] = { wait = 1, fn = function() end, left = 1200, label = "arrive home", cond = function()
    tries = tries + 1
    if tries % 40 == 1 then pcall(chat.command, ("tp @s %.1f %.1f %.1f"):format(hx, hy + 0.5, hz)) end
    local x, z = pv('x'), pv('z')
    return type(x) == "number" and type(z) == "number" and math.abs(x - hx) < 6 and math.abs(z - hz) < 6
  end }
  qcmd(("forceload remove %d %d"):format(math.floor(hx), math.floor(hz)), 20)
  local g = (m.home.gm or ""):lower()
  local mode = g:find("creat") and "creative" or g:find("adven") and "adventure" or g:find("spect") and "spectator" or "survival"
  qcmd("gamemode " .. mode .. " @s", 2)
  return true
end
function PVP.home()
  if not M or not M.home then say("No match to return from."); return end
  if M.state == "running" or M.state == "building" then PVP.stop_match(); return end   -- leaving ends the match (otherwise "left the arena" counts as a death)
  go_home(M)
  if M.a and M.cfg and M.cfg.clean == 1 then PVP.clear_arena(true) end
  say("Returning to where you were.")
end

local function cleanup_scoreboard(m)
  if not m or m.sb_cleaned then return end
  m.sb_cleaned = true
  qcmd("scoreboard objectives setdisplay sidebar", 1); qcmd("scoreboard objectives setdisplay list", 1)
  qcmd("scoreboard objectives remove " .. m.sbk, 1); qcmd("scoreboard objectives remove " .. m.sbd, 1)
  if m.team then qcmd(("team remove pvpR%d"):format(m.tid), 1); qcmd(("team remove pvpB%d"):format(m.tid), 1) end
end

function PVP.stop_match()
  if not M then return end
  PVP.remove_buttons(M)
  if M.kind == "manhunt" or M.kind == "speedrun" then   -- nothing was built: just end the run
    for _, b in ipairs(list_bots()) do qcmd("kill " .. tostring(b.uuid), 1) end
    M.state = "ended"; qpush(1, unquiet); say("Run stopped."); return
  end
  qcmd("kill @e[tag=pvpbot]", 1)
  for _, b in ipairs(list_bots()) do qcmd("kill " .. tostring(b.uuid), 1) end
  for _, b in ipairs(list_named("PvP Ally")) do qcmd("kill " .. tostring(b.uuid), 1) end
  M.state = "ended"
  cleanup_scoreboard(M)
  go_home(M)
  if M.a and M.cfg and M.cfg.clean == 1 then PVP.clear_arena(true) end
  qpush(1, unquiet)
  say("Match stopped, returning you to where you were." .. ((M.a and M.cfg and M.cfg.clean ~= 1) and " /pvp clear removes the arena." or ""))
end

function PVP.clear_arena(force)
  if not M or not M.a then say("No arena to clear."); return end
  if M.cleared then return end
  if not force and (M.state == "running" or M.state == "building") then say("Stop the match first (/pvp stop)."); return end
  local a, ox, oy, oz = M.a, M.ox, M.oy, M.oz
  M.cleared = true
  qcmd("kill @e[tag=pvpbot]", 1)
  PVP.remove_buttons(M)
  fillbox(ox - 1, oy - 1, oz - 1, ox + a.w, oy + 16, oz + a.d, "air", 2)
  qcmd(("forceload remove %d %d %d %d"):format(ox - 2, oz - 2, ox + a.w + 2, oz + a.d + 2), 2)
  say("Arena removed.")
end

-- LAN "buttons": Zeus pauses mods during LAN and guests have no mod, so the buttons are server-side. A `trigger` objective can be used by ANY
-- player without cheats (/trigger pvpgo set 1|2); a column of command blocks under the spawn floor reacts to it, and a clickable chat message
-- (shown once to everyone, including late joiners) runs the same trigger.  1 = back to the arena spawn (survival), 2 = watch from above.
function PVP.install_buttons(m)
  local sx, sy, sz = m.spawn.x, m.spawn.y, m.spawn.z
  local wx = m.ox + math.floor(m.a.w / 2)
  local wy = m.oy + math.floor(math.max(m.a.w, m.a.d) * 0.95) + 6
  local wz = m.oz + math.floor(m.a.d / 2)
  m.btn = { x = sx, y = sy - 2, z = sz, n = 8 }
  qcmd("scoreboard objectives add pvpgo trigger", 1)
  local msg = '["",{"text":"[PvP] ","color":"gold"},{"text":"[Go to the arena]","color":"green","click_event":{"action":"run_command","command":"/trigger pvpgo set 1"}},{"text":" "},{"text":"[Watch]","color":"aqua","click_event":{"action":"run_command","command":"/trigger pvpgo set 2"}}]'
  local cmds = {
    "scoreboard players enable @a pvpgo",
    "gamemode survival @a[scores={pvpgo=1}]",
    ("tp @a[scores={pvpgo=1}] %d %d %d -90 0"):format(sx, sy, sz),
    "gamemode spectator @a[scores={pvpgo=2}]",
    ("tp @a[scores={pvpgo=2}] %d %d %d 0 90"):format(wx, wy, wz),
    "scoreboard players set @a[scores={pvpgo=1..}] pvpgo 0",
    "tellraw @a[tag=!pvpseen] " .. msg,
    "tag @a[tag=!pvpseen] add pvpseen",
  }
  for i = #cmds, 1, -1 do
    local blk = (i == 1) and "repeating_command_block" or "chain_command_block"
    qcmd(("setblock %d %d %d minecraft:%s[facing=down]{auto:1b,Command:'%s'}"):format(sx, sy - 2 - (i - 1), sz, blk, cmds[i]), 1)
  end
  qpush(1, function() log("PVP-BUTTONS-INSTALLED") end)
end
-- BOT BRAIN (server side): Zeus pauses mods during LAN, so the bots' movement and attacks are plain command blocks. Every tick each
-- mannequin walks toward the nearest survival player (stops at melee range, will not walk into walls, hops one-block steps) and hits
-- on a cooldown with level-scaled damage. Works in LAN and for guests without the mod.
-- LOW-END MODE: when the score #lo is 1 the expensive per-bot movement commands run only every second tick (#h alternates 0/1).
local function G(c)
  if c:sub(1, 8) == "execute " then return "execute if score #h pvpcd matches 0 " .. c:sub(9) end
  return "execute if score #h pvpcd matches 0 run " .. c
end
function PVP.install_brain(m)
  local x, y, z = m.spawn.x + 1, m.spawn.y - 2, m.spawn.z
  local T = "@p[gamemode=survival]"
  local cmds = { "scoreboard players add @e[tag=pvpbot,type=minecraft:mannequin] pvpcd 0", "scoreboard players add @e[tag=pvpbot,type=minecraft:mannequin] pvpsd 0" }
  -- SERVER-SIDE respawn: the real bots are counted on the server (not through the client's entity list, which only holds entities in
  -- tracking range) and topped up to the configured number, so a bot that is merely far away can never cause extra spawns.
  local function topup(prefix, count_sel, want, pts, mk, dyn)
    local np = math.min(#pts, 4)
    if want < 1 or np < 1 then return end
    local n, k, c = "#" .. prefix .. "n", "#" .. prefix .. "k", "#" .. prefix .. "c"
    cmds[#cmds + 1] = ("scoreboard players add %s pvpcd 0"):format(k)
    cmds[#cmds + 1] = ("scoreboard players add %s pvpcd 0"):format(c)
    cmds[#cmds + 1] = ("execute if score %s pvpcd matches 1.. run scoreboard players remove %s pvpcd 1"):format(c, c)
    cmds[#cmds + 1] = ("execute store result score %s pvpcd if entity %s"):format(n, count_sel)
    local cond = dyn and ("if score #rdy pvpcd matches 1 if score %s pvpcd < #%sw pvpcd if score %s pvpcd matches 0"):format(n, prefix, c)
      or ("if score #rdy pvpcd matches 1 if score %s pvpcd matches ..%d if score %s pvpcd matches 0"):format(n, want - 1, c)
    for i = 1, np do
      local q = pts[math.floor((i - 1) * #pts / np) + 1]
      cmds[#cmds + 1] = ("execute %s if score %s pvpcd matches %d run %s"):format(cond, k, i - 1, mk(q))
    end
    cmds[#cmds + 1] = ("execute %s run scoreboard players add %s pvpcd 1"):format(cond, k)
    cmds[#cmds + 1] = ("execute if score %s pvpcd matches %d.. run scoreboard players set %s pvpcd 0"):format(k, np, k)
    cmds[#cmds + 1] = ("execute %s run scoreboard players set %s pvpcd 12"):format(cond, c)
  end
  -- READINESS PROBE: entities summoned into a freshly forceloaded chunk are invisible to @e for several seconds (longer on slow devices),
  -- so counting them right away reads 0 and would spawn a crowd. Summon one invisible marker and only start spawning once it is visible.
  if m.pts and m.pts[1] then
    local q = m.pts[1]
    cmds[#cmds + 1] = "scoreboard players add #rdy pvpcd 0"
    cmds[#cmds + 1] = "scoreboard players add #pb pvpcd 0"
    cmds[#cmds + 1] = ("execute if score #rdy pvpcd matches 0 if score #pb pvpcd matches 0 run summon minecraft:marker %d %d %d {Tags:[\"pvpprobe\"]}"):format(q.x, q.y, q.z)
    cmds[#cmds + 1] = "execute if score #rdy pvpcd matches 0 if score #pb pvpcd matches 0 run scoreboard players set #pb pvpcd 1"
    cmds[#cmds + 1] = "execute if score #rdy pvpcd matches 0 if entity @e[tag=pvpprobe] run scoreboard players set #rdy pvpcd 1"
    cmds[#cmds + 1] = "execute if score #rdy pvpcd matches 1 run kill @e[tag=pvpprobe]"
  end
  if m.pts and m.n then topup("b", "@e[tag=pvpbot,type=minecraft:mannequin]", m.n, m.pts, function(q) return bot_command(nil, q.x, q.y, q.z) end, true) end
  if m.team and m.apts and m.na then topup("a", "@e[tag=pvpally,type=minecraft:iron_golem]", m.na, m.apts, function(q) return ally_command(q.x, q.y, q.z) end) end
  if m.team then
    cmds[#cmds + 1] = ("team join pvpB%d @e[tag=pvpbot,type=minecraft:mannequin,team=]"):format(m.tid)
    cmds[#cmds + 1] = ("team join pvpR%d @e[tag=pvpally,type=minecraft:iron_golem,team=]"):format(m.tid)
  end
  for _, L in ipairs(LEVEL) do
    local tg = ("@e[tag=pvpL%d,scores={pvpst=..4}]"):format(L.lv)
    local step = L.speed * 0.85
    cmds[#cmds + 1] = ("execute as %s at @s facing entity %s feet rotated ~ 0 if entity @p[gamemode=survival,distance=1.6..70] if block ^ ^ ^0.7 minecraft:air if block ^ ^1 ^0.7 minecraft:air run tp @s ^ ^ ^%.2f facing entity %s eyes"):format(tg, T, step, T)
    cmds[#cmds + 1] = ("execute as %s at @s facing entity %s feet rotated ~ 0 if entity @p[gamemode=survival,distance=1.6..70] unless block ^ ^ ^0.7 minecraft:air if block ^ ^1 ^0.7 minecraft:air if block ^ ^2 ^0.7 minecraft:air run tp @s ^ ^1.1 ^0.6 facing entity %s eyes"):format(tg, T, T)
    cmds[#cmds + 1] = ("execute as %s at @s if entity @p[gamemode=survival,distance=..2.7] run damage @p[gamemode=survival,distance=..2.7] %d minecraft:mob_attack by @s"):format(("@e[tag=pvpL%d,scores={pvpcd=0}]"):format(L.lv), L.dmg)
  end
  -- blocked by a wall/pillar (not a one-block step): sidestep left or right; when that side is blocked too, switch side
  local base = "execute as @e[tag=pvpbot,type=minecraft:mannequin,scores={pvpsd=%d}] at @s facing entity " .. T .. " feet rotated ~ 0 if entity @p[gamemode=survival,distance=1.6..70] unless block ^ ^1 ^0.7 minecraft:air "
  cmds[#cmds + 1] = base:format(0) .. "if block ^0.7 ^ ^0.2 minecraft:air if block ^0.7 ^1 ^0.2 minecraft:air run tp @s ^0.2 ^ ^0.02 facing entity " .. T .. " eyes"
  cmds[#cmds + 1] = base:format(1) .. "if block ^-0.7 ^ ^0.2 minecraft:air if block ^-0.7 ^1 ^0.2 minecraft:air run tp @s ^-0.2 ^ ^0.02 facing entity " .. T .. " eyes"
  cmds[#cmds + 1] = base:format(0) .. "unless block ^0.7 ^1 ^0.2 minecraft:air run scoreboard players set @s pvpsd 1"
  cmds[#cmds + 1] = base:format(1) .. "unless block ^-0.7 ^1 ^0.2 minecraft:air run scoreboard players set @s pvpsd 0"
  cmds[#cmds + 1] = "execute as @e[tag=pvpbot,type=minecraft:mannequin,scores={pvpcd=0}] at @s if entity @p[gamemode=survival,distance=..2.7] run scoreboard players set @s pvpcd 20"
  cmds[#cmds + 1] = "scoreboard players remove @e[tag=pvpbot,type=minecraft:mannequin,scores={pvpcd=1..}] pvpcd 1"
  for i, c in ipairs(cmds) do   -- gate the movement / hop / sidestep commands (they all end in "tp @s ^...")
    if c:find("run tp @s ^", 1, true) then cmds[i] = G(c) end
  end
  table.insert(cmds, 1, "execute if score #h pvpcd matches 2.. run scoreboard players set #h pvpcd 0")
  table.insert(cmds, 1, "execute if score #lo pvpcd matches 1 run scoreboard players add #h pvpcd 1")
  PVP.lists = PVP.lists or {}; PVP.lists.brain = cmds
  m.brain = { x = x, y = y, z = z, n = #cmds }
  qcmd("scoreboard objectives add pvpcd dummy", 1); qcmd("scoreboard objectives add pvpsd dummy", 1); qcmd("scoreboard players set #rdy pvpcd 0", 1); qcmd("scoreboard players set #pb pvpcd 0", 1); qcmd(("scoreboard players set #bw pvpcd %d"):format(m.n or 1), 1); qcmd(("scoreboard players set #lvl pvpcd %d"):format(m.cfg and m.cfg.level or 2), 1); qcmd("scoreboard players set #sty pvpcd 1", 1); qcmd(("scoreboard players set #lo pvpcd %d"):format((m.cfg and m.cfg.lowend == 0) and 0 or 1), 1); qcmd("scoreboard players set #h pvpcd 0", 1); for _, o in ipairs({ "pvprn", "pvpst", "pvpeat", "pvpph", "pvppt", "pvphp", "pvplp" }) do qcmd("scoreboard objectives add " .. o .. " dummy", 1) end
  -- place the chain from the BOTTOM up and the repeating block last: a half-built chain (no cooldown block yet) would otherwise run
  -- every tick and spawn dozens of bots while it is still being installed
  for i = #cmds, 1, -1 do
    local blk = (i == 1) and "repeating_command_block" or "chain_command_block"
    qcmd(("setblock %d %d %d minecraft:%s[facing=down]{auto:1b,Command:'%s'}"):format(x, y - (i - 1), z, blk, cmds[i]), 1)
  end
  qpush(1, function() log("PVP-BRAIN-INSTALLED n=" .. #cmds) end)
end

-- CHAT LOBBY (server side, works for guests with no mod and no cheats; Zeus pauses mods in LAN, so the lobby is command blocks):
-- `/trigger pvplobby set N` (clickable): 1/2 = fewer/more bots, 3-7 = level Easy..Nightmare, 10 = show the menu again.
-- Level, health, gear and name of every new bot are applied right after it is summoned (generic spawn + this column).
function PVP.install_lobby(m)
  local x, y, z = m.spawn.x + 2, m.spawn.y - 2, m.spawn.z
  local names = {}
  for _, L in ipairs(LEVEL) do names[#names + 1] = L.name end
  local function click(v) return ('"click_event":{"action":"run_command","command":"/trigger pvplobby set %d"}'):format(v) end
  local menu = '["",{"text":"[PvP Lobby] ","color":"gold"},{"text":"Bots ","color":"white"},{"text":"[-]","color":"red",' .. click(1) .. '},{"text":" "},{"text":"[+]","color":"green",' .. click(2) .. '},'
    .. '{"text":"  Level ","color":"white"}'
  local cols = { "green", "yellow", "gold", "red", "dark_red" }
  for i, nm in ipairs(names) do menu = menu .. (',{"text":" [%s]","color":"%s",%s}'):format(nm, cols[i] or "white", click(i + 2)) end
  menu = menu .. ']'
  local cmds = {
    "scoreboard players enable @a pvplobby",
    "execute if entity @a[scores={pvplobby=1}] run scoreboard players remove #bw pvpcd 1",
    "execute if entity @a[scores={pvplobby=2}] run scoreboard players add #bw pvpcd 1",
    "execute if score #bw pvpcd matches ..0 run scoreboard players set #bw pvpcd 1",
    "execute if score #bw pvpcd matches 5.. run scoreboard players set #bw pvpcd 4",
    "execute as @a[scores={pvplobby=3..7},limit=1] store result score #lvl pvpcd run scoreboard players get @s pvplobby",
    "execute if entity @a[scores={pvplobby=3..7}] run scoreboard players remove #lvl pvpcd 2",
    "execute if entity @a[scores={pvplobby=3..7}] run kill @e[tag=pvpbot,type=minecraft:mannequin]",
    "execute if entity @a[scores={pvplobby=20}] run scoreboard players set #lo pvpcd 1",
    "execute if entity @a[scores={pvplobby=21}] run scoreboard players set #lo pvpcd 0",
    "execute if entity @a[scores={pvplobby=21}] run scoreboard players set #h pvpcd 0",
    'execute if entity @a[scores={pvplobby=20}] run tellraw @a {"text":"[PvP] Low-end mode ON: bots think every 2nd tick (slower, lighter)","color":"gold"}',
    'execute if entity @a[scores={pvplobby=21}] run tellraw @a {"text":"[PvP] Low-end mode OFF","color":"gold"}',
    "execute as @a[scores={pvplobby=11..18},limit=1] store result score #sty pvpcd run scoreboard players get @s pvplobby",
    "execute if entity @a[scores={pvplobby=11..18}] run scoreboard players remove #sty pvpcd 10",
    "execute if entity @a[scores={pvplobby=11..18}] run kill @e[tag=pvpbot,type=minecraft:mannequin]",
    "execute if score #bn pvpcd > #bw pvpcd run kill @e[tag=pvpbot,type=minecraft:mannequin,limit=1]",
  }
  for _, L in ipairs(LEVEL) do   -- gear a freshly summoned bot for the selected level
    local sel = ("execute if score #lvl pvpcd matches %d as @e[tag=pvpnew,type=minecraft:mannequin] run "):format(L.lv)
    cmds[#cmds + 1] = sel .. ("tag @s add pvpL%d"):format(L.lv)
    cmds[#cmds + 1] = sel .. ("attribute @s minecraft:max_health base set %d"):format(L.hp)
    cmds[#cmds + 1] = sel .. ("data modify entity @s Health set value %df"):format(L.hp)
    cmds[#cmds + 1] = sel .. ('data modify entity @s CustomName set value "PvP Bot (%s)"'):format(L.name)
    cmds[#cmds + 1] = sel .. ("item replace entity @s weapon.mainhand with minecraft:%s"):format(L.weapon)
    if L.armor then
      for _, pc in ipairs({ { "head", "helmet" }, { "chest", "chestplate" }, { "legs", "leggings" }, { "feet", "boots" } }) do
        cmds[#cmds + 1] = sel .. ("item replace entity @s armor.%s with minecraft:%s_%s"):format(pc[1], L.armor, pc[2])
      end
    end
  end
  -- combat STYLE of each new bot (1 Sword, 2 Axe, 3 Mace, 4 Elytra mace, 5 Pot, 6 Crystal, 7 Cart; lobby 8 = mixed: random per bot)
  local P = "execute as @e[tag=pvpnew,type=minecraft:mannequin] "
  cmds[#cmds + 1] = P .. "run scoreboard players operation @s pvpst = #sty pvpcd"
  -- Mixed (8): a random style per bot among the offered ones (Sword, Axe, Pot); only the bots marked here are remapped
  cmds[#cmds + 1] = P .. "if score @s pvpst matches 8 run tag @s add pvpmix"
  cmds[#cmds + 1] = P .. "if entity @s[tag=pvpmix] store result score @s pvpst run random value 1..3"
  cmds[#cmds + 1] = P .. "if entity @s[tag=pvpmix] if score @s pvpst matches 3 run scoreboard players set @s pvpst 5"
  cmds[#cmds + 1] = P .. "run tag @s remove pvpmix"
  for _, o in ipairs({ "pvpeat", "pvpph", "pvppt", "pvpsd", "pvplp" }) do cmds[#cmds + 1] = P .. ("run scoreboard players set @s %s 0"):format(o) end
  for _, L in ipairs(LEVEL) do
    cmds[#cmds + 1] = P .. ("if score @s pvpst matches 2 if score #lvl pvpcd matches %d run item replace entity @s weapon.mainhand with minecraft:%s_axe"):format(L.lv, (L.weapon:gsub("_sword", "")))
  end
  cmds[#cmds + 1] = P .. "if score @s pvpst matches 3..4 run item replace entity @s weapon.mainhand with minecraft:mace"
  cmds[#cmds + 1] = P .. "if score @s pvpst matches 4 run item replace entity @s armor.chest with minecraft:elytra"
  cmds[#cmds + 1] = P .. "if score @s pvpst matches 5 run item replace entity @s weapon.mainhand with minecraft:splash_potion"
  cmds[#cmds + 1] = P .. "if score @s pvpst matches 6 run item replace entity @s weapon.mainhand with minecraft:end_crystal"
  cmds[#cmds + 1] = P .. "if score @s pvpst matches 7 run item replace entity @s weapon.mainhand with minecraft:tnt_minecart"
  cmds[#cmds + 1] = "tag @e[tag=pvpnew,type=minecraft:mannequin] remove pvpnew"
  for i, nm in ipairs(names) do
    cmds[#cmds + 1] = ('execute if entity @a[scores={pvplobby=1..7}] if score #lvl pvpcd matches %d run tellraw @a ["",{"text":"[PvP] Level %s, bots ","color":"gold"},{"score":{"name":"#bw","objective":"pvpcd"}}]'):format(i, nm)
  end
  local stynames = { "Sword", "Axe", "Mace", "Elytra mace", "Pot", "Crystal", "Cart", "Mixed" }
  local menu2 = '["",{"text":"[PvP Style] ","color":"gold"}'
  for i, nm in ipairs(stynames) do if i == 1 or i == 2 or i == 5 or i == 8 then menu2 = menu2 .. (',{"text":" [%s]","color":"aqua",%s}'):format(nm, click(i + 10)) end end   -- Android limits: only Sword, Axe, Pot and Mixed are offered (Crystal and Cart cost the most server time; Mace / Elytra mace do not work)
  menu2 = menu2 .. (',{"text":"  [Low-end ON]","color":"gray",%s},{"text":" [OFF]","color":"gray",%s}'):format(click(20), click(21)) .. ']'
  for i, nm in ipairs(stynames) do
    cmds[#cmds + 1] = ('execute if entity @a[scores={pvplobby=11..18}] if score #sty pvpcd matches %d run tellraw @a {"text":"[PvP] Style: %s","color":"gold"}'):format(i, nm)
  end
  cmds[#cmds + 1] = "tellraw @a[scores={pvplobby=10}] " .. menu2
  cmds[#cmds + 1] = "tellraw @a[tag=!pvpmenu] " .. menu2
  cmds[#cmds + 1] = "tellraw @a[scores={pvplobby=10}] " .. menu
  cmds[#cmds + 1] = "tellraw @a[tag=!pvpmenu] " .. menu
  cmds[#cmds + 1] = "tag @a[tag=!pvpmenu] add pvpmenu"
  cmds[#cmds + 1] = "scoreboard players set @a[scores={pvplobby=1..}] pvplobby 0"
  PVP.lists = PVP.lists or {}; PVP.lists.lobby = cmds
  m.lobby = { x = x, y = y, z = z, n = #cmds }
  qcmd("scoreboard objectives add pvplobby trigger", 1)
  for i = #cmds, 1, -1 do   -- bottom-up, repeating block last (see install_brain)
    local blk = (i == 1) and "repeating_command_block" or "chain_command_block"
    qcmd(("setblock %d %d %d minecraft:%s[facing=down]{auto:1b,Command:'%s'}"):format(x, y - (i - 1), z, blk, cmds[i]), 1)
  end
  qpush(1, function() log("PVP-LOBBY-INSTALLED n=" .. #cmds) end)
end

-- COMBAT TACTICS (server side). Honest labels: sprint = a faster step when far; strafe = lateral steps with a random side switch;
-- S-tap = a short step back right after a hit and W-tap = the re-engage step (an imitation of the input tricks, not real key input);
-- eating = golden-apple effects when low (Hard and up); axe = a heavier second hit; mace / elytra mace = leap then a slam on landing;
-- pot = REAL thrown harming splash potions; crystal / cart = a real end crystal / minecart is placed on you as a telegraph and the
-- explosion is simulated (damage + particles, no block damage, so the arena survives).
function PVP.install_tactics(m)
  local x, y, z = m.spawn.x + 3, m.spawn.y - 2, m.spawn.z
  local T = "@p[gamemode=survival]"
  local B = "@e[tag=pvpbot,type=minecraft:mannequin"
  local function bt(sel, cond, run)   -- run `run` as each matching bot, standing at it, facing the nearest survival player (pitch 0)
    return ("execute as %s%s] at @s facing entity %s feet rotated ~ 0 %s run %s"):format(B, sel ~= "" and ("," .. sel) or "", T, cond, run)
  end
  local face = " facing entity " .. T .. " eyes"
  local fwd = function(d) return ("if block ^ ^ ^0.7 minecraft:air if block ^ ^1 ^0.7 minecraft:air") end
  local cmds = {
    ("execute as %s] store result score @s pvprn run random value 0..29"):format(B),
    ("execute as %s,scores={pvprn=0,pvpsd=1}] run scoreboard players set @s pvpsd 2"):format(B),
    ("execute as %s,scores={pvprn=0,pvpsd=0}] run scoreboard players set @s pvpsd 1"):format(B),
    ("execute as %s,scores={pvpsd=2}] run scoreboard players set @s pvpsd 0"):format(B),
    -- sprint: extra forward step when the player is far (melee styles)
    bt("scores={pvpst=..4,pvpcd=0}", "if entity " .. T:gsub("%]", ",distance=5..70]") .. " " .. fwd(), "tp @s ^ ^ ^0.07" .. face),
    -- strafe (sword / axe) while circling in range
    bt("scores={pvpst=1..2,pvpsd=0}", "if entity " .. T:gsub("%]", ",distance=1.8..4.5]") .. " if block ^0.7 ^ ^ minecraft:air", "tp @s ^0.11 ^ ^" .. face),
    bt("scores={pvpst=1..2,pvpsd=1}", "if entity " .. T:gsub("%]", ",distance=1.8..4.5]") .. " if block ^-0.7 ^ ^ minecraft:air", "tp @s ^-0.11 ^ ^" .. face),
    -- S-tap right after a hit, W-tap (re-engage with a burst) a few ticks later
    bt("scores={pvpst=1..2,pvpcd=17..19}", "if entity " .. T:gsub("%]", ",distance=..3.4]") .. " if block ^ ^ ^-0.7 minecraft:air", "tp @s ^ ^ ^-0.2" .. face),
    bt("scores={pvpst=1..2,pvpcd=11..15}", "if entity " .. T:gsub("%]", ",distance=1.6..5]") .. " " .. fwd(), "tp @s ^ ^ ^0.22" .. face),
    -- axe: heavier follow-up hit
    ("execute as %s,scores={pvpst=2,pvpcd=19}] at @s if entity @p[gamemode=survival,distance=..3] run damage @p[gamemode=survival,distance=..3] 2 minecraft:mob_attack by @s"):format(B),
    -- eating (Hard and up): when low on health, golden-apple effects, a pause and the eating sound
    ("execute as %s,tag=!pvpL1,tag=!pvpL2,scores={pvprn=0,pvpeat=0}] store result score @s pvphp run data get entity @s Health"):format(B),
    ("execute as %s,scores={pvphp=..7,pvpeat=0}] at @s run particle minecraft:item minecraft:golden_apple ~ ~1.4 ~ 0.2 0.2 0.2 0.05 12"):format(B),
    ("execute as %s,scores={pvphp=..7,pvpeat=0}] at @s run playsound minecraft:entity.generic.eat hostile @a ~ ~ ~ 1 1"):format(B),
    ("execute as %s,scores={pvphp=..7,pvpeat=0}] run effect give @s minecraft:regeneration 5 1 true"):format(B),
    ("execute as %s,scores={pvphp=..7,pvpeat=0}] run effect give @s minecraft:absorption 60 1 true"):format(B),
    ("execute as %s,scores={pvphp=..7,pvpeat=0}] run scoreboard players set @s pvpcd 30"):format(B),
    ("execute as %s,scores={pvphp=..7,pvpeat=0}] run scoreboard players set @s pvpeat 300"):format(B),
    ("execute as %s,scores={pvphp=..7}] run scoreboard players set @s pvphp 99"):format(B),
    ("scoreboard players remove %s,scores={pvpeat=1..}] pvpeat 1"):format(B),
    -- mace (3) / elytra mace (4): leap when the player is 3.5..10 away, glide toward them, slam on landing
    bt("scores={pvpst=3..4,pvppt=0,pvpcd=0,pvpph=0}", "if entity " .. T:gsub("%]", ",distance=3.5..10]") .. " if block ~ ~9 ~ minecraft:air if block ~ ~13 ~ minecraft:air", "scoreboard players set @s pvplp 1"),
    bt("scores={pvpst=3..4,pvplp=1}", "", "scoreboard players set @s pvppt 90"),
    bt("scores={pvpst=3,pvplp=1}", "", "tp @s ^ ^7 ^1.5" .. face),
    bt("scores={pvpst=4,pvplp=1}", "", "tp @s ^ ^11 ^3" .. face),
    bt("scores={pvpst=3,pvplp=1}", "", "scoreboard players set @s pvpph 16"),
    bt("scores={pvpst=4,pvplp=1}", "", "scoreboard players set @s pvpph 22"),
    ("execute as %s,scores={pvplp=1}] run scoreboard players set @s pvplp 0"):format(B),
    bt("scores={pvpst=3..4,pvpph=2..22}", "if entity " .. T:gsub("%]", ",distance=1.2..14]") .. "", "tp @s ^ ^ ^0.3" .. face),
    ("execute as %s,scores={pvpst=3..4,pvpph=1}] at @s if entity @p[gamemode=survival,distance=..4] run damage @p[gamemode=survival,distance=..4] 10 minecraft:mob_attack by @s"):format(B),
    ("execute as %s,scores={pvpst=3..4,pvpph=1}] at @s run particle minecraft:explosion ~ ~0.2 ~ 0.6 0.1 0.6 0 8"):format(B),
    ("execute as %s,scores={pvpst=3..4,pvpph=1}] at @s run playsound minecraft:item.mace.smash_ground hostile @a ~ ~ ~ 1 1"):format(B),
    ("scoreboard players remove %s,scores={pvpph=1..}] pvpph 1"):format(B),
    -- ranged styles keep their distance: approach beyond 9, back off inside 4, strafe in between
    bt("scores={pvpst=5..7}", "if entity " .. T:gsub("%]", ",distance=9..70]") .. " " .. fwd(), "tp @s ^ ^ ^0.2" .. face),
    bt("scores={pvpst=5..7}", "if entity " .. T:gsub("%]", ",distance=..4]") .. " if block ^ ^ ^-0.7 minecraft:air", "tp @s ^ ^ ^-0.2" .. face),
    bt("scores={pvpst=5..7,pvpsd=0}", "if entity " .. T:gsub("%]", ",distance=4..9]") .. " if block ^0.7 ^ ^ minecraft:air", "tp @s ^0.1 ^ ^" .. face),
    bt("scores={pvpst=5..7,pvpsd=1}", "if entity " .. T:gsub("%]", ",distance=4..9]") .. " if block ^-0.7 ^ ^ minecraft:air", "tp @s ^-0.1 ^ ^" .. face),
    -- pot: a REAL harming splash potion dropped on the player (cooldown 2.5 s)
    ("execute as %s,scores={pvpst=5,pvppt=0}] at @s if entity %s at %s run summon minecraft:splash_potion ~ ~2.5 ~ {Item:{id:\"minecraft:splash_potion\",count:1,components:{\"minecraft:potion_contents\":{potion:\"minecraft:harming\"}}}}"):format(B, T:gsub("%]", ",distance=3..14]"), T),
    ("execute as %s,scores={pvpst=5,pvppt=0}] at @s if entity %s run scoreboard players set @s pvppt 50"):format(B, T:gsub("%]", ",distance=3..14]")),
    -- crystal (6) / cart (7): place the telegraph on the player, detonate (simulated) 0.8 s later
    ("execute as %s,scores={pvpst=6,pvppt=0}] at @s if entity %s at %s run summon minecraft:end_crystal ~ ~ ~ {Tags:[\"pvpbomb\"],ShowBottom:0b}"):format(B, T:gsub("%]", ",distance=2..9]"), T),
    ("execute as %s,scores={pvpst=7,pvppt=0}] at @s if entity %s at %s run summon minecraft:minecart ~ ~ ~ {Tags:[\"pvpbomb\"]}"):format(B, T:gsub("%]", ",distance=2..9]"), T),
    ("execute as %s,scores={pvpst=6..7,pvppt=0}] at @s if entity %s run scoreboard players set @s pvppt 70"):format(B, T:gsub("%]", ",distance=2..9]")),
    "scoreboard players add @e[tag=pvpbomb] pvpph 1",
    "execute as @e[tag=pvpbomb,scores={pvpph=1}] at @s run playsound minecraft:entity.tnt.primed hostile @a ~ ~ ~ 1 1",
    "execute as @e[tag=pvpbomb,scores={pvpph=16..}] at @s run damage @a[gamemode=survival,distance=..4.5] 9 minecraft:explosion",
    "execute as @e[tag=pvpbomb,scores={pvpph=16..}] at @s run particle minecraft:explosion ~ ~0.5 ~ 1 0.6 1 0 14",
    "execute as @e[tag=pvpbomb,scores={pvpph=16..}] at @s run playsound minecraft:entity.generic.explode hostile @a ~ ~ ~ 1 1",
    "kill @e[tag=pvpbomb,scores={pvpph=16..}]",
    ("scoreboard players remove %s,scores={pvppt=1..}] pvppt 1"):format(B),
  }
  for i, c in ipairs(cmds) do if c:find("run tp @s ^", 1, true) then cmds[i] = G(c) end end
  PVP.lists = PVP.lists or {}; PVP.lists.tact = cmds
  m.tact = { x = x, y = y, z = z, n = #cmds }
  for i = #cmds, 1, -1 do
    local blk = (i == 1) and "repeating_command_block" or "chain_command_block"
    qcmd(("setblock %d %d %d minecraft:%s[facing=down]{auto:1b,Command:'%s'}"):format(x, y - (i - 1), z, blk, cmds[i]), 1)
  end
  qpush(1, function() log("PVP-TACTICS-INSTALLED n=" .. #cmds) end)
end
-- TEST HELPER (/pvp aim): server-side "player bots" for automated two-client tests. A repeating command block makes every player face the
-- nearest husk each tick (the classic `facing` + `tp ~ ~ ~ ~ ~` trick) and another gives each new player an iron kit once.
function PVP.install_aim(m)
  local x, y, z = m.spawn.x, m.spawn.y - 12, m.spawn.z
  m.aim = { x = x, y = y, z = z, n = 6 }
  local cmds = {
    "execute as @a at @s facing entity @e[tag=pvpbot,sort=nearest,limit=1] feet run tp @s ~ ~ ~ ~ ~",
    "give @a[tag=!pvpkit] minecraft:iron_sword",
    "item replace entity @a[tag=!pvpkit] armor.head with minecraft:iron_helmet",
    "effect give @a[tag=!pvpkit] minecraft:resistance 99999 3 true",
    "tag @a[tag=!pvpkit] add pvpkit",
    -- anyone outside the arena (e.g. respawned at the world spawn, since mods are paused during LAN) is put back at the arena spawn
    ("execute as @a unless entity @s[x=%d,y=%d,z=%d,dx=%d,dy=60,dz=%d] run tp @s %d %d %d"):format(m.ox - 8, m.oy - 20, m.oz - 8, m.a.w + 16, m.a.d + 16, m.spawn.x, m.spawn.y, m.spawn.z),
  }
  m.aim.n = #cmds
  for i, c in ipairs(cmds) do
    local blk = (i == 1) and "repeating_command_block" or "chain_command_block"
    qcmd(("setblock %d %d %d minecraft:%s[facing=down]{auto:1b,Command:'%s'}"):format(x, y - (i - 1), z, blk, c), 1)
  end
  qpush(1, function() log("PVP-AIM-INSTALLED") end)
end
function PVP.remove_buttons(m)
  if not m or not m.btn or m.btn.removed then return end
  m.btn.removed = true
  if m.tact then qcmd(("fill %d %d %d %d %d %d minecraft:air"):format(m.tact.x, m.tact.y - m.tact.n + 1, m.tact.z, m.tact.x, m.tact.y, m.tact.z), 1); for _, o in ipairs({ "pvprn", "pvpst", "pvpeat", "pvpph", "pvppt", "pvphp", "pvplp" }) do qcmd("scoreboard objectives remove " .. o, 1) end; qcmd("kill @e[tag=pvpbomb]", 1); m.tact = nil end
  if m.lobby then qcmd(("fill %d %d %d %d %d %d minecraft:air"):format(m.lobby.x, m.lobby.y - m.lobby.n + 1, m.lobby.z, m.lobby.x, m.lobby.y, m.lobby.z), 1); qcmd("scoreboard objectives remove pvplobby", 1); qcmd("tag @a remove pvpmenu", 1); m.lobby = nil end
  if m.brain then qcmd(("fill %d %d %d %d %d %d minecraft:air"):format(m.brain.x, m.brain.y - m.brain.n + 1, m.brain.z, m.brain.x, m.brain.y, m.brain.z), 1); qcmd("scoreboard objectives remove pvpcd", 1); qcmd("scoreboard objectives remove pvpsd", 1); m.brain = nil end
  if m.aim then qcmd(("fill %d %d %d %d %d %d minecraft:air"):format(m.aim.x, m.aim.y - m.aim.n + 1, m.aim.z, m.aim.x, m.aim.y, m.aim.z), 1); qcmd("tag @a remove pvpkit", 1) end
  qcmd(("fill %d %d %d %d %d %d minecraft:air"):format(m.btn.x, m.btn.y - m.btn.n + 1, m.btn.z, m.btn.x, m.btn.y, m.btn.z), 1)
  qcmd("scoreboard objectives remove pvpgo", 1)
  qcmd("tag @a remove pvpseen", 1)
end

-- Pull a player into the arena with the kit (works for any player name). NOTE: Zeus pauses all mods while a world is open to LAN, so this
-- is NOT triggered by LAN guests; hosts bring guests with the vanilla command /tp @a <x y z> printed at match start.
function PVP.pull(name, idx)
  local sx, sy, sz = M.spawn.x, M.spawn.y, M.spawn.z
  qcmd("gamemode survival " .. name, 1)
  if M.team then qcmd(("team join pvpR%d %s"):format(M.tid, name), 1) end
  qcmd(("tp %s %d %d %d -90 0"):format(name, sx, sy, sz + ((idx or 0) % 3) - 1), 1)
  qcmd("effect give " .. name .. " minecraft:saturation 1000000 0 true", 1)
  give_player_gear(M.cfg.gear, name)
  qcmd('tellraw ' .. name .. ' {"text":"[PvP] You were pulled into the arena. Kills and deaths show on the scoreboard."}', 1)
end
local function friends_tick()
  local ok, pls = pcall(world.players)
  if not ok or type(pls) ~= "table" then return end
  local me = tostring(pv('name') or "")
  if M.t % 200 == 0 then local okj, js = pcall(json.encode, pls); log("PVP-PLAYERS n=" .. #pls .. " me=" .. me .. " " .. tostring(okj and js or ""):sub(1, 300)) end
  for _, e in ipairs(pls) do
    local n = tostring(e.name or "")
    if n ~= "" and n ~= me and not n:find("[^%w_]") then
      local inside = type(e.x) == "number" and type(e.z) == "number" and math.abs(e.x - (M.ox + M.a.w / 2)) <= M.a.w + 12 and math.abs(e.z - (M.oz + M.a.d / 2)) <= M.a.d + 12 and (e.y or 0) >= M.oy - 6
      local st = M.friends[n]; if not st then M.nfriends = (M.nfriends or 0) + 1; st = { last = -9999, idx = M.nfriends }; M.friends[n] = st end
      if not inside and M.t - st.last >= 200 then st.last = M.t; PVP.pull(n, st.idx); log("PVP-PULL " .. n) end
    end
  end
end

---------------------------------------------------------------------------------------------------
-- Other game types: Manhunt, Speedrun, Parkour. Nothing is built or loaded until one is started.
---------------------------------------------------------------------------------------------------
local function queue_cheats_check()
  qcmd("gamemode creative @s", 1)
  local n = 0
  Q[#Q + 1] = { wait = 1, fn = function() end, left = 160, label = "cheats check", cond = function()
    n = n + 1
    local g = tostring(pv('gamemode') or ""):lower()
    if g:find("creat") then log("PVP-GM-AFTER " .. g .. " n=" .. n); return true end
    if n >= 100 and (g:find("surv") or g:find("adven")) then
      log("PVP-GM-AFTER " .. g .. " n=" .. n .. " -> no cheats")
      M.state = "ended"; Q = {}
      say("Commands are not allowed in this world. Create it with Allow Cheats ON, or use Open to LAN > Allow Cheats.")
      return true
    end
    return false
  end }
end
local function queue_quiet()
  qcmd("gamerule send_command_feedback false", 1); qcmd("gamerule command_block_output false", 1); qcmd("gamerule show_advancement_messages false", 1); qcmd("gamerule show_death_messages false", 1); qcmd("gamerule immediate_respawn true", 1); PVP.quiet = true
end
local function new_home()
  return { x = pv('x'), y = pv('y'), z = pv('z'), gm = tostring(pv('gamemode') or "") }
end

-- ---- Manhunt: you are the runner in your own world; bots are the hunters. Reach the goal before you lose 3 lives. ----
function PVP.start_manhunt(cfg)
  if not game.inWorld() then say("Join a world first."); return false end
  local hx, hy, hz = pv('x'), pv('y'), pv('z')
  local ang = (os.time() % 360) * math.pi / 180
  local D = 200 + 50 * cfg.level
  M = { kind = "manhunt", cfg = cfg, state = "building", t = 0, home = new_home(), sb_cleaned = true, L = LEVEL[cfg.level], n = cfg.bots, live = 0, seen = {}, missing = {},
        lives = 3, deaths = 0, gx = math.floor(hx + D * math.cos(ang)), gz = math.floor(hz + D * math.sin(ang)), D = D, lastx = hx, lastz = hz }
  say(("Manhunt: reach the goal %d blocks %s before %d hunters catch you 3 times."):format(D, dir_name(M.gx - hx, M.gz - hz), cfg.bots))
  queue_cheats_check(); queue_quiet()
  qcmd("gamemode survival @s", 2)
  qpush(10, function() if M.state ~= "ended" then M.state = "running"; M.t = 0; M.grace = 60; say("Run!") end end)
  return true
end

local function manhunt_tick()
  M.t = M.t + 1
  if M.t % 10 ~= 0 then return end
  local x, y, z = pv('x'), pv('y'), pv('z')
  if type(x) ~= "number" then return end
  local hp = pv('health')
  local jump = M.lastx and (math.abs(x - M.lastx) + math.abs(z - M.lastz)) or 0
  M.lastx, M.lastz = x, z
  if ((type(hp) == "number" and hp <= 0) or jump > 40) and not (M.grace and M.t < M.grace) then
    M.lives = M.lives - 1; M.deaths = M.deaths + 1; M.grace = M.t + 200
    log(("PVP-MANHUNT-DEATH lives=%d hp=%s jump=%.0f"):format(M.lives, tostring(hp), jump))
    say(("Caught! %d %s left."):format(M.lives, M.lives == 1 and "life" or "lives"))
    if M.lives <= 0 then
      M.state = "ended"; say("The hunters win."); log("PVP-MANHUNT-LOSE")
      for _, b in ipairs(list_bots()) do qcmd("kill " .. tostring(b.uuid), 1) end
      qpush(40, unquiet); return
    end
  end
  -- goal (any player on the server counts)
  local near = false
  local okp, pls = pcall(world.players)
  if okp and type(pls) == "table" then for _, e in ipairs(pls) do if type(e.x) == "number" and math.abs(e.x - M.gx) < 8 and math.abs(e.z - M.gz) < 8 then near = true end end end
  if near or (math.abs(x - M.gx) < 8 and math.abs(z - M.gz) < 8) then
    M.state = "ended"; say(("You escaped in %s with %d %s left!"):format(fmt_time(M.t), M.lives, M.lives == 1 and "life" or "lives")); log("PVP-MANHUNT-WIN")
    for _, b in ipairs(list_bots()) do qcmd("kill " .. tostring(b.uuid), 1) end
    qpush(40, unquiet); return
  end
  -- hunters: keep N alive around the runner; cull stragglers that lost the trail
  local bots = list_bots()
  local now = {}; for _, b in ipairs(bots) do now[tostring(b.uuid)] = true end
  local in_grace = M.grace and M.t < M.grace
  for id in pairs(M.seen) do
    if now[id] then M.missing[id] = 0
    elseif in_grace then M.missing[id] = 0
    else M.missing[id] = (M.missing[id] or 0) + 1; if M.missing[id] >= 2 then M.seen[id] = nil; M.missing[id] = nil; M.live = math.max(0, M.live - 1) end end
  end
  for id in pairs(now) do M.seen[id] = true end
  local nearest = 9999
  for _, b in ipairs(bots) do
    if type(b.x) == "number" then
      local d = math.sqrt((b.x - x) ^ 2 + (b.z - z) ^ 2)
      if d < nearest then nearest = d end
      if d > 110 and not in_grace then qcmd("kill " .. tostring(b.uuid), 1) end    -- lost the trail: respawn it near the runner
    end
  end
  if not in_grace and M.live < M.n and M.t >= (M.cool or 0) then
    M.live = M.live + 1; M.cool = M.t + 40; M.lastspawn = M.t
    qcmd(bot_command(M.L, math.floor(x), math.floor(y), math.floor(z), 96, false), 1)   -- hunters are not persistent: they vanish if you quit mid-run
    qcmd("spreadplayers ~ ~ 20 50 false @e[tag=pvpbot,distance=..3]", 3)      -- the new hunter is spread 30-45 blocks away, onto the surface
  end
  M.zero_n = (#bots == 0) and ((M.zero_n or 0) + 1) or 0
  if not in_grace and M.zero_n >= 6 and M.live > 0 and M.t > (M.lastspawn or 0) + 150 then log("PVP-RECONCILE hunters -> 0"); M.live = 0; M.zero_n = 0 end
  if M.t % 20 == 0 then
    local dx, dz = M.gx - x, M.gz - z
    actionbar(("Goal %dm %s | Hunter %s | Lives %d | %s"):format(math.floor(math.sqrt(dx * dx + dz * dz)), dir_name(dx, dz), nearest < 9999 and (math.floor(nearest) .. "m") or "-", M.lives, fmt_time(M.t)))
  end
  if M.t % 200 == 0 then log(("PVP-MANHUNT-STATUS hunters=%d live=%d lives=%d dist=%.0f"):format(#bots, M.live, M.lives, math.sqrt((M.gx - x) ^ 2 + (M.gz - z) ^ 2))) end
end

-- ---- Speedrun: a timer and an item checklist in your own world (works with any seed). ----
local function inv_counts()
  local c = {}
  local ok, inv = pcall(player.inventory)
  if ok and type(inv) == "table" then for _, it in ipairs(inv) do if it.id then c[tostring(it.id)] = (c[tostring(it.id)] or 0) + (tonumber(it.count) or 1) end end end
  return c
end

function PVP.start_speedrun(cfg)
  if not game.inWorld() then say("Join a world first."); return false end
  local g = GOAL[cfg.goal]
  M = { kind = "speedrun", cfg = cfg, goal = g, state = "building", t = 0, home = new_home(), sb_cleaned = true, done = {}, nsteps = #g.steps }
  say("Speedrun - " .. g.name .. ". Get: " .. (function() local t = {}; for i, st in ipairs(g.steps) do t[i] = st.text end; return table.concat(t, ", ") end)() .. ".")
  queue_cheats_check(); queue_quiet()
  qcmd("gamemode survival @s", 2)
  qpush(10, function() if M.state ~= "ended" then M.base = inv_counts(); M.state = "running"; M.t = 0; say("Go!") end end)
  return true
end

local function speedrun_tick()
  M.t = M.t + 1
  if M.t % 10 ~= 0 then return end
  local now = inv_counts()
  local ndone = 0
  for i, st in ipairs(M.goal.steps) do
    if not M.done[i] then
      local gained = 0
      for id, c in pairs(now) do
        local match = (st.id and id == st.id) or (st.test and st.test(id))
        if match then gained = gained + math.max(0, c - (M.base[id] or 0)) end
      end
      if gained >= st.n then M.done[i] = M.t; say(("Split %d/%d %s: %s"):format(i, M.nsteps, st.text, fmt_time(M.t))); log("PVP-SPEEDRUN-SPLIT " .. i .. " " .. M.t) end
    end
    if M.done[i] then ndone = ndone + 1 end
  end
  if ndone >= M.nsteps then
    M.state = "ended"
    local key = "pvp_sr" .. M.cfg.goal
    local best = tonumber(storage[key])
    local msg = "Speedrun complete in " .. fmt_time(M.t) .. "."
    if not best or M.t < best then storage[key] = M.t; msg = msg .. " New best!" else msg = msg .. " Best " .. fmt_time(best) .. "." end
    say(msg); log("PVP-SPEEDRUN-DONE " .. M.t); qpush(40, unquiet); return
  end
  if M.t % 20 == 0 then
    local nxt = "-"; for i, st in ipairs(M.goal.steps) do if not M.done[i] then nxt = st.text; break end end
    actionbar(("Speedrun %s | %d/%d | Next: %s"):format(fmt_time(M.t), ndone, M.nsteps, nxt))
  end
end

-- ---- Parkour: a course is built only when started, at the shared remote site, and removed afterwards. ----
function PVP.start_parkour(cfg)
  if not game.inWorld() then say("Join a world first."); return false end
  local c = COURSE[cfg.course]
  local hx, hz = pv('x'), pv('z')
  local ox, oy, oz = SITE_X, c.oy, SITE_Z
  M = { kind = "parkour", cfg = cfg, c = c, a = { w = c.w, d = c.d }, ox = ox, oy = oy, oz = oz, state = "building", t = 0, home = new_home(), sb_cleaned = true,
        cp = 1, falls = 0, started = false }
  say("Building " .. PVP.summary(cfg) .. " - far away (x=30000), your world is untouched. /pvp home returns you.")
  queue_cheats_check(); queue_quiet()
  qcmd(("forceload add %d %d %d %d"):format(ox - 2, oz - 2, ox + c.w + 2, oz + c.d + 2), 2)
  do
    local tx, tz = ox + 2, oz + math.floor(c.d / 2)
    local tries = 0
    Q[#Q + 1] = { wait = 1, fn = function() end, left = 1200, label = "arrive at course", cond = function()
      if M.state == "ended" then return true end
      tries = tries + 1
      if tries % 40 == 1 then pcall(chat.command, ("tp @s %d %d %d"):format(tx, oy + 8, tz)) end
      local x, z = pv('x'), pv('z')
      return type(x) == "number" and math.abs(x - tx) < 6 and math.abs(z - tz) < 6
    end }
  end
  qpush(30, function() end)
  local function f(x1, y1, z1, x2, y2, z2, b) fillbox(ox + x1, oy + y1, oz + z1, ox + x2, oy + y2, oz + z2, b, 1) end
  f(-1, -1, -1, c.w, c.height + 3, c.d, "glass"); f(-1, -1, -1, c.w, c.height + 3, c.d, "air")
  c.build(f)
  local sx, sy, sz = ox + c.cps[1][1], oy + c.cps[1][2], oz + c.cps[1][3]
  M.spawn = { x = sx, y = sy, z = sz }
  qcmd(("tp @s %d %d %d -90 0"):format(sx, sy, sz), 4)
  qcmd("gamemode survival @s", 2)
  qcmd("effect give @s minecraft:saturation 1000000 0 true", 1)
  qpush(10, function() if M.state ~= "ended" then M.state = "running"; M.t = 0; M.falls = 0; M.fgrace = 100; say("Parkour! The timer starts when you leave the start pad. Fall = back to your last checkpoint.") end end)
  return true
end

local function parkour_tick()
  M.t = M.t + 1
  if M.t % 5 ~= 0 then return end
  local x, y, z = pv('x'), pv('y'), pv('z')
  if type(x) ~= "number" then return end
  local c = M.c
  local rx, ry, rz = x - M.ox, y - M.oy, z - M.oz
  if not M.started and rx > 5.5 and ry > -3 then M.started = true; M.t0 = M.t; say("Go!") end
  for i, cp in ipairs(c.cps) do
    if i > M.cp and math.abs(rx - cp[1]) <= 2.5 and math.abs(rz - cp[3]) <= 3.5 and math.abs(ry - cp[2]) <= 1.5 then
      M.cp = i; say(("Checkpoint %d/%d"):format(i, #c.cps)); log("PVP-PARKOUR-CP " .. i)
    end
  end
  local lost = ry < -5 or rx < -10 or rx > c.w + 10 or math.abs(rz) > 25
  if lost and not (M.fgrace and M.t < M.fgrace) then
    if M.started then M.falls = M.falls + 1 end; M.fgrace = M.t + 40       -- before the timer starts, being sent back is not a fall
    local cp = c.cps[M.cp]
    qcmd(("tp @s %d %d %d -90 0"):format(M.ox + cp[1], M.oy + cp[2], M.oz + cp[3]), 1)
    log(("PVP-PARKOUR-FALL falls=%d cp=%d at rel %.1f,%.1f,%.1f t=%d"):format(M.falls, M.cp, rx, ry, rz, M.t))
    return
  end
  local fin = c.finish
  if M.started and math.abs(rx - fin[1]) <= 3 and math.abs(rz - fin[3]) <= 3.5 and ry >= fin[2] - 1.5 then
    local ticks = M.t - M.t0
    M.state = "ended"
    local key = "pvp_pk" .. M.cfg.course
    local best = tonumber(storage[key])
    local msg = ("Finished in %s with %d %s."):format(fmt_time(ticks), M.falls, M.falls == 1 and "fall" or "falls")
    if not best or ticks < best then storage[key] = ticks; msg = msg .. " New best!" else msg = msg .. " Best " .. fmt_time(best) .. "." end
    say(msg .. " /pvp home leaves."); log("PVP-PARKOUR-FINISH " .. ticks .. " falls=" .. M.falls); qpush(40, unquiet)
    return
  end
  if M.t % 20 == 0 and M.started then
    local best = tonumber(storage["pvp_pk" .. M.cfg.course])
    actionbar(("Parkour %s | CP %d/%d | Falls %d%s"):format(fmt_time(M.t - M.t0), M.cp, #c.cps, M.falls, best and (" | Best " .. fmt_time(best)) or ""))
  end
end

-- ---- Test autopilot (debug: /pvp auto). It cannot press keys (mouse/keys are read-only in Zeus), so it drives the REAL game physics
-- (gravity, collisions, player.jump() with the sprint boost) and steers by setting horizontal velocity at sprint speed along the route.
-- It tells you whether an ideal player can complete the course; it is not human input (ladders are climbed by setting vertical speed).
local function rec_boxes(build) local out = {}; build(function(x1, y1, z1, x2, y2, z2, b) out[#out + 1] = { x1, y1, z1, x2, y2, z2, b } end); return out end
function PVP.auto_plan(c)
  local pads, ladders = {}, {}
  for _, b in ipairs(rec_boxes(c.build)) do
    if b[7]:find("^ladder") then ladders[#ladders + 1] = b elseif b[2] == b[5] then pads[#pads + 1] = b end
  end
  table.sort(pads, function(a, b) return a[1] < b[1] end)
  return pads, ladders
end
local SPRINT = 0.2806      -- blocks per tick while sprinting on the ground (used only to look one tick ahead)
local function in_pad(p, rx, rz, m) m = m or 0.05; return rx >= p[1] - m and rx <= p[4] + 1 + m and rz >= p[3] - m and rz <= p[6] + 1 + m end
local function yaw_to(hx, hz) return math.deg(atan2(-hx, hz)) end
-- The test harness HOLDS the real W and Ctrl (sprint) keys; the autopilot only does what a player's mouse and finger would do: turn toward the
-- next pad (setRotation) and trigger the jump (player.jump(); the sprint boost and air control come from the held keys in the real game).
local function auto_tick()
  local A = M.auto
  local x, y, z = pv('x'), pv('y'), pv('z')
  if type(x) ~= "number" then return end
  local rx, ry, rz = x - M.ox, y - M.oy, z - M.oz
  local ground = pv('isOnGround')
  A.t = (A.t or 0) + 1
  if A.t % 10 == 0 then log(("PVP-AUTO-POS idx=%d/%d x=%.2f y=%.2f z=%.2f ground=%s phase=%s falls=%d"):format(A.idx, #A.pads, rx, ry, rz, tostring(ground), A.phase, M.falls)) end
  if A.trace and A.trace > 0 then A.trace = A.trace - 1; log(("PVP-AUTO-TRACE %d x=%.3f y=%.3f z=%.3f g=%s ph=%s"):format(A.trace, rx, ry, rz, tostring(ground), tostring(A.phase))) end
  if M.falls >= 10 and not A.gaveup then A.gaveup = true; log("PVP-AUTO-GIVEUP at pad " .. A.idx); M.auto = nil; return end
  if ground then for i, p in ipairs(A.pads) do if in_pad(p, rx, rz, 0.3) and math.abs(ry - (p[2] + 1)) < 0.6 then
    if i ~= A.idx then A.idx = i; A.phase = "walk"; log("PVP-AUTO-PAD " .. i) end end end end
  local cur, nxt = A.pads[A.idx], A.pads[A.idx + 1]
  if not nxt then return end
  local rise = nxt[2] - cur[2]
  if rise >= 3 then   -- ladder section: face the ladder, walk into it, keep facing the wall to climb, then walk onto the top pad
    local L
    for _, l in ipairs(A.ladders) do if l[1] >= cur[1] and l[1] <= nxt[4] + 1 then L = l end end
    if not L then return end
    local lx, lz = L[1] + 0.5, L[3] + 0.5
    if A.phase ~= "climb" and A.phase ~= "top" then
      if A.phase ~= "approach" then A.trace = 40 end
      A.phase = "approach"
      local dx, dz = lx - rx, lz - rz; local d = math.sqrt(dx * dx + dz * dz)
      if d < 0.2 then A.phase = "climb" else pcall(player.setRotation, yaw_to(dx / d, dz / d), 0) end
    end
    if A.phase == "climb" then
      pcall(player.setRotation, -90, 0)                   -- facing the wall (east): the held W key climbs the ladder
      if ry >= nxt[2] + 1.05 then A.phase = "top" end
    elseif A.phase == "top" then
      local cx, cz = (nxt[1] + nxt[4] + 1) / 2, (nxt[3] + nxt[6] + 1) / 2
      local dx, dz = cx - rx, cz - rz; local d = math.max(0.01, math.sqrt(dx * dx + dz * dz))
      pcall(player.setRotation, yaw_to(dx / d, dz / d), 0)
    end
    return
  end
  local cx, cz = (nxt[1] + nxt[4] + 1) / 2, (nxt[3] + nxt[6] + 1) / 2
  local dx, dz = cx - rx, cz - rz
  local d = math.sqrt(dx * dx + dz * dz)
  if d < 0.05 then return end
  local hx, hz = dx / d, dz / d
  pcall(player.setRotation, yaw_to(hx, hz), 0)
  if ground and not (A.air_until and A.t < A.air_until) then
    local gap = nxt[1] - (cur[4] + 1)
    local small = (nxt[4] - nxt[1] == 0) and (nxt[6] - nxt[3] == 0)    -- a 1x1 landing pad
    local ahead = (small and gap >= 3) and 2.4 or 1.5                    -- 3-gap onto a 1x1 pad: take off earlier, a sprint jump would land past it
    if (gap > 0 or rise > 0) and not in_pad(cur, rx + hx * SPRINT * ahead, rz + hz * SPRINT * ahead) then
      if small and gap <= 2 then pcall(player.setSprinting, false) end   -- short 1x1 hop: a no-sprint jump, like a player would
      pcall(player.jump); A.jumps = (A.jumps or 0) + 1; A.air_until = A.t + 8; A.trace = 24
      log(("PVP-AUTO-JUMP from pad %d at x=%.2f z=%.2f gap=%d rise=%d%s"):format(A.idx, rx, rz, gap, rise, (small and gap <= 2) and " short" or ((small and gap >= 3) and " early" or "")))
    end
  end
end

function PVP.start(cfg)
  cfg = PVP.sanitize(cfg)
  if M and M.a and M.cfg and M.cfg.clean == 1 and not M.cleared and M.state ~= "running" and M.state ~= "building" then PVP.clear_arena(true) end   -- tidy the previous arena first
  local g = cfg.game
  local r
  if g == 1 or g == 2 then r = PVP.start_match(cfg)
  elseif g == 3 then r = PVP.start_manhunt(cfg)
  elseif g == 4 then r = PVP.start_speedrun(cfg)
  else r = PVP.start_parkour(cfg) end
  PVP.match = M
  return r
end

local function match_tick()
  if M and M.kind == "manhunt" then if M.state == "running" then return manhunt_tick() end; return end
  if M and M.kind == "speedrun" then if M.state == "running" then return speedrun_tick() end; return end
  if M and M.kind == "parkour" then if M.state == "running" then return parkour_tick() end; return end
  if M and M.state == "building" then
    M.bt = (M.bt or 0) + 1
    if M.bt % 40 == 0 then log(("PVP-BUILD q=%d px=%s py=%s pz=%s"):format(#Q, tostring(pv('x')), tostring(pv('y')), tostring(pv('z')))) end
  end
  if not M or M.state ~= "running" then return end
  M.t = M.t + 1
  if M.t == 170 then
    for _, b in ipairs(list_bots()) do log(("PVP-BOT name=%s type=%s hp=%s x=%s y=%s z=%s"):format(tostring(b.name), tostring(b.type), tostring(b.health), tostring(b.x), tostring(b.y), tostring(b.z))) end
    local okj, js = pcall(function() return json.encode(player.inventory()) end)
    log("PVP-INV " .. tostring(okj and js or "n/a"):sub(1, 700))
    if okj == false then local o2, j2 = pcall(function() return tostring(player.inventory) end); log("PVP-INV-ALT " .. tostring(j2)) end
  end
  if M.t % 100 == 0 then log(("PVP-STATUS bots=%d allies=%d kills=%d deaths=%d hp=%s pos=%s,%s,%s"):format(#list_bots(), #list_named("PvP Ally"), M.kills, M.deaths, tostring(pv('health')), tostring(pv('x')), tostring(pv('y')), tostring(pv('z')))) end
  if M.t % 10 ~= 0 then return end
  if M.t % 20 == 0 then friends_tick() end
  -- player death: with immediate_respawn the player reappears at world spawn, far from the arena
  local hp = pv('health')
  local px, py, pz = pv('x'), pv('y'), pv('z')
  local outside = type(px) == "number" and type(pz) == "number" and (math.abs(px - (M.ox + M.a.w / 2)) > M.a.w + 12 or math.abs(pz - (M.oz + M.a.d / 2)) > M.a.d + 12 or (type(py) == "number" and py < M.oy - 6))
  M.out_n = (outside and M.t > 100) and ((M.out_n or 0) + 1) or 0      -- the client position lags right after the start teleport: ignore the first 5 s
  if (type(hp) == "number" and hp <= 0) or M.out_n >= 2 then
    if not M.dead then M.dead = true; M.deaths = M.deaths + 1; log(("PVP-DEATH deaths=%d hp=%s out_n=%d pos=%s,%s,%s t=%d"):format(M.deaths, tostring(hp), M.out_n or 0, tostring(px), tostring(py), tostring(pz), M.t))
      qcmd(("tp @s %d %d %d -90 0"):format(M.spawn.x, M.spawn.y, M.spawn.z), 6)
      M.grace = M.t + 240                                  -- bots leave the entity list while the player is far away: do not count that
      qpush(20, function() M.dead = false end)
    end
    if M.dead then return end
  end
  if (M.out_n or 0) >= 1 then return end                    -- player is outside the arena (just respawned?): the entity list is unreliable
  local bots = list_bots()
  local now = {}
  for _, b in ipairs(bots) do now[tostring(b.uuid)] = true end
  -- kills: bot seen before, now gone
  local in_grace = M.grace and M.t < M.grace
  M.missing = M.missing or {}
  for id, info in pairs(M.seen) do
    if now[id] then M.missing[id] = 0
    elseif in_grace then M.missing[id] = 0                               -- entity list flickers after a respawn teleport: never count then
    else
      M.missing[id] = (M.missing[id] or 0) + 1
      if M.missing[id] >= 2 then                                         -- gone for 2 consecutive checks (1 s) while the player is in the arena
        M.seen[id] = nil; M.missing[id] = nil
        M.live = math.max(0, (M.live or 0) - 1)
        local far = type(info) == "table" and info.d and info.d > 40       -- left the client's tracking range, did not die
        if M.skipkill and M.skipkill[id] then M.skipkill[id] = nil elseif far then log("PVP-BOT-FAR-NOT-A-KILL") elseif not M.noscore then M.kills = M.kills + 1 end
        log("PVP-KILL kills=" .. M.kills)
      end
    end
  end
  for _, b in ipairs(bots) do   -- ring-out: a bot that fell off a wall-less arena counts as a kill
    if (M.a.fall or false) and type(b.y) == "number" and b.y < M.oy - 6 and not M.ringed then M.ringed = {} end
    if M.ringed and type(b.y) == "number" and b.y < M.oy - 6 and not M.ringed[tostring(b.uuid)] then M.ringed[tostring(b.uuid)] = true; qcmd("kill " .. tostring(b.uuid), 1); log("PVP-RINGOUT") end
  end
  for _, b in ipairs(bots) do
    local id = tostring(b.uuid); if not M.seen[id] then M.seen[id] = { pt = M.pts[(M.seen_n or 0) % #M.pts + 1] }; M.seen_n = (M.seen_n or 0) + 1 end
    if type(M.seen[id]) == "table" and type(b.x) == "number" and type(px) == "number" then M.seen[id].d = math.sqrt((b.x - px) ^ 2 + (b.z - pz) ^ 2) end
  end
  -- respawn bots after 3 s (FFA/practice and duel until win)
  local limit = M.limit
  if #bots == 0 and not in_grace then M.nobots = (M.nobots or 0) + 1 else M.nobots = 0 end
  if M.nobots == 30 then say("No bots appeared. Peaceful difficulty removes them: set Difficulty to Easy or higher.") end
  M.cool = (M.cool or 0)
  local alive = #bots
  -- (bots are spawned and topped up by the server-side brain, see PVP.install_brain: no spawning decisions are made from this client view)
  if M.team then
    local allies = list_named("PvP Ally")
    M.joined = M.joined or {}
    for _, b in ipairs(bots) do local id = tostring(b.uuid); if not M.joined[id] then M.joined[id] = true; qcmd(("team join pvpB%d %s"):format(M.tid, id), 1) end end
    for _, a2 in ipairs(allies) do local id = tostring(a2.uuid); if not M.joined[id] then M.joined[id] = true; qcmd(("team join pvpR%d %s"):format(M.tid, id), 1) end end
    local anow = {}; for _, a2 in ipairs(allies) do anow[tostring(a2.uuid)] = true end
    M.aseen = M.aseen or {}; M.amiss = M.amiss or {}
    for id in pairs(M.aseen) do
      if anow[id] then M.amiss[id] = 0
      elseif in_grace then M.amiss[id] = 0
      else M.amiss[id] = (M.amiss[id] or 0) + 1
        if M.amiss[id] >= 2 then M.aseen[id] = nil; M.amiss[id] = nil; M.alive_a = math.max(0, (M.alive_a or 0) - 1); log("PVP-ALLY-LOST") end
      end
    end
    for id in pairs(anow) do M.aseen[id] = true end
  end
  if M.t % 40 == 0 then actionbar(("Kills %d / Deaths %d"):format(M.kills, M.deaths)) end
  if limit > 0 and M.kills >= limit then
    M.state = "ended"; say(("You win! %d kills, %d deaths. /pvp home returns you; /pvp run restarts."):format(M.kills, M.deaths)); log("PVP-WIN")
    qpush(40, unquiet)
    qcmd("kill @e[tag=pvpbot]", 1)
    for _, b in ipairs(list_bots()) do qcmd("kill " .. tostring(b.uuid), 1) end
    for _, b in ipairs(list_named("PvP Ally")) do qcmd("kill " .. tostring(b.uuid), 1) end
  end
end

events.on("tick", function()
  if PVP.dirty then write_cfg() end
  if M and M.auto and M.kind == "parkour" and M.state == "running" then local oka, ea = pcall(auto_tick); if not oka and not M.auto_err then M.auto_err = true; log("PVP-AUTO-ERROR " .. tostring(ea)) end end
  if PVP.lobby_rebuild then local b = PVP.lobby_rebuild; PVP.lobby_rebuild = nil; local okb, eb = pcall(b); if not okb then log("PVP-LOBBY-REBUILD-ERR " .. tostring(eb)) end end
  -- command queue: one entry at a time
  local q = Q[1]
  if q then
    if q.cond then
      q.left = q.left - 1
      local okc, done = pcall(q.cond)
      if (okc and done) or q.left <= 0 then
        if q.left <= 0 then log("PVP-WAIT-TIMEOUT " .. tostring(q.label)) end
        table.remove(Q, 1)
      end
    else
      q.wait = q.wait - 1; if q.wait <= 0 then table.remove(Q, 1); pcall(q.fn) end
    end
  end
  -- lobby "Start PvP" waits for a world, then builds
  if PVP.pending and game.inWorld() then
    -- wait until the server has sent a real position (it is 0,0,0 for the first ticks) and a few seconds have passed:
    -- the start position is the "home" that /pvp home returns to.
    PVP.wt = (PVP.wt or 0) + 1
    local x, y, z = pv('x'), pv('y'), pv('z')
    local valid = type(x) == "number" and type(y) == "number" and type(z) == "number" and not (x == 0 and y == 0 and z == 0)
    if (PVP.wt >= 100 and valid) or PVP.wt >= 1200 then
      local pend = PVP.pending; PVP.pending = nil; PVP.wt = 0
      log(("PVP-WORLD-READY starting match at %s,%s,%s"):format(tostring(x), tostring(y), tostring(z)))
      local ok, err = pcall(PVP.start, pend)
      if not ok then log("PVP-START-ERROR " .. tostring(err)) end
    end
  elseif not game.inWorld() then PVP.wt = 0 end
  local ok, err = pcall(match_tick)
  if not ok and not PVP.tickerr then PVP.tickerr = true; log("PVP-TICK-ERROR " .. tostring(err)) end
end)

pcall(function() commands.register("pvp", function(args)
  local a = type(args) == "table" and table.concat(args, " ") or tostring(args or "")
  log("PVP-CMD " .. a)
  if a:find("kill") then
    local b = list_bots()[1]
    if b and b.uuid then qcmd("kill " .. tostring(b.uuid), 1); log("PVP-KILL-CMD " .. tostring(b.uuid)) else log("PVP-KILL-CMD no bot visible") end
  elseif a:find("blk") then   -- test helper: /pvp blk dx dy dz  logs the block at an arena-relative position
    local dx, dy, dz = a:match("blk%s+(%-?%d+)%s+(%-?%d+)%s+(%-?%d+)")
    if M and M.ox and dx then local ok, b = pcall(world.block, M.ox + tonumber(dx), M.oy + tonumber(dy), M.oz + tonumber(dz)); log(("PVP-BLK %s %s %s = %s"):format(dx, dy, dz, tostring(ok and b or "error"))) end
  elseif a:find("validate") then   -- TEST HELPER: run every generated command once through the real parser; errors show in chat after a VAL marker
    local n = 0
    pcall(chat.command, "gamerule send_command_feedback true")
    for _, nm in ipairs({ "tact" }) do
      for i, c in ipairs((PVP.lists or {})[nm] or {}) do
        if true then
        n = n + 1
        local idx, name = i, nm
        qpush(14, function() log(("PVP-VAL %s %d"):format(name, idx)); log("PVP-VALCMD " .. c); pcall(chat.command, c) end)
        end
      end
    end
    qpush(5, function() log("PVP-VAL-END " .. n); pcall(chat.command, "gamerule send_command_feedback false") end)
  elseif a:find("tactstat") then   -- TEST HELPER: style / cooldown / phase of the nearest bot, number of live bombs
    local function sc(o) return '{"score":{"name":"@e[tag=pvpbot,type=minecraft:mannequin,limit=1,sort=nearest]","objective":"' .. o .. '"}}' end
    pcall(chat.command, 'tellraw @s ["TACTSTAT st=",' .. sc("pvpst") .. ',"pt=",' .. sc("pvppt") .. ',"ph=",' .. sc("pvpph") .. ',"eat=",' .. sc("pvpeat") .. ',"cd=",' .. sc("pvpcd") .. ',"hp=",' .. sc("pvphp") .. ']')
  elseif a:find("tickq") then   -- TEST HELPER: server ms per tick
    pcall(chat.command, "gamerule send_command_feedback true"); pcall(chat.command, "tick query"); qpush(20, function() pcall(chat.command, "gamerule send_command_feedback false") end)
  elseif a:find("brainstat") then   -- TEST HELPER: print the server-side bot counter, cooldown and spawn index
    pcall(chat.command, 'tellraw @s [{"text":"BRAINSTAT n="},{"score":{"name":"#bn","objective":"pvpcd"}},{"text":" cool="},{"score":{"name":"#bc","objective":"pvpcd"}},{"text":" k="},{"score":{"name":"#bk","objective":"pvpcd"}},{"text":" want="},{"score":{"name":"#bw","objective":"pvpcd"}},{"text":" lvl="},{"score":{"name":"#lvl","objective":"pvpcd"}},{"text":" lowend="},{"score":{"name":"#lo","objective":"pvpcd"}}]')
  elseif a:find("aim") and not a:find("autooff") then if M and M.spawn then PVP.install_aim(M) end
  elseif a:find("autooff") then if M then M.auto = nil end
  elseif a:find("auto") then   -- test autopilot for parkour (see auto_tick)
    if M and M.kind == "parkour" and M.state == "running" then
      local pads, ladders = PVP.auto_plan(M.c)
      M.auto = { pads = pads, ladders = ladders, idx = 1, phase = "walk" }
      log("PVP-AUTO-START pads=" .. #pads .. " ladders=" .. #ladders)
    end
  elseif a:find("stop") then PVP.stop_match()
  elseif a:find("give ") then   -- test helper: /pvp give <item> <n>
    local item, n = a:match("give%s+(%S+)%s*(%d*)"); if item then qcmd(("give @s minecraft:%s %d"):format(item, tonumber(n) or 1), 1) end
  elseif a:find("tpc") then     -- test helper: /pvp tpc <k> teleports to parkour checkpoint k (0 = finish)
    local k = tonumber(a:match("tpc%s+(%d+)")) or 1
    if M and M.kind == "parkour" then
      local p = (k == 0) and M.c.finish or M.c.cps[k]
      if p then qcmd(("tp @s %d %d %d"):format(M.ox + p[1], M.oy + p[2], M.oz + p[3]), 1) end
    end
  elseif a:find("fall") then
    if M and M.oy then qcmd(("tp @s %d %d %d"):format(M.ox + 20, M.oy - 20, M.oz + 3), 1) end
  elseif a:find("mark") then   -- test helper: leave a gold block 5 above you and remember where (to prove existing worlds stay untouched)
    local x, y, z = math.floor(pv('x')), math.floor(pv('y')) + 5, math.floor(pv('z'))
    qcmd(("setblock %d %d %d minecraft:gold_block"):format(x, y, z), 1)
    storage.pvp_mk_x = x; storage.pvp_mk_y = y; storage.pvp_mk_z = z
    log(("PVP-MARK %d %d %d"):format(x, y, z))
  elseif a:find("check") then
    local x, y, z = tonumber(storage.pvp_mk_x), tonumber(storage.pvp_mk_y), tonumber(storage.pvp_mk_z)
    local ok, b = pcall(world.block, x, y, z)
    local okf, feet = pcall(world.block, math.floor(pv('x')), math.floor(pv('y')) - 1, math.floor(pv('z')))
    log(("PVP-CHECK %s %s %s -> %s | player at %s,%s,%s standing on %s"):format(tostring(x), tostring(y), tostring(z), tostring(ok and b or "error"), tostring(pv('x')), tostring(pv('y')), tostring(pv('z')), tostring(okf and feet or "error")) .. " gm=" .. tostring(pv('gamemode')))
  elseif a:find("view") then   -- overview camera: spectator above the arena looking down; /pvp spawn goes back to the fight
    if M and M.a then
      qcmd("gamemode spectator @s", 1)
      qcmd(("tp @s %d %d %d 0 90"):format(M.ox + math.floor(M.a.w / 2), M.oy + math.floor(math.max(M.a.w, M.a.d) * 0.95) + 6, M.oz + math.floor(M.a.d / 2)), 1)
    end
  elseif a:find("spawn") then
    if M and M.spawn then qcmd("gamemode survival @s", 1); qcmd(("tp @s %d %d %d -90 0"):format(M.spawn.x, M.spawn.y, M.spawn.z), 1) end
  elseif a:find("home") then PVP.home()
  elseif a:find("clear") then PVP.clear_arena()
  elseif a:find("pullself") then if M and M.spawn then PVP.pull(tostring(pv('name')), 0) end
  elseif a:find("run") then   -- /pvp run <arena> <mode> <bots> <level> <gear> <friendlyfire 0|1>
    local n = {}; for v in a:gmatch("%-?%d+") do n[#n + 1] = tonumber(v) end
    PVP.cfg = PVP.sanitize({ arena = n[1], mode = n[2], bots = n[3], level = n[4], gear = n[5] })
    PVP.cfg.game = 1; PVP.start(PVP.cfg)
  elseif a:find("go") then   -- /pvp go <game> <arena|course|goal> <bots> <level> <gear> <mode> <clean>
    local n = {}; for v in a:gmatch("%-?%d+") do n[#n + 1] = tonumber(v) end
    PVP.cfg = PVP.sanitize({ game = n[1], arena = n[2], course = n[2], goal = n[2], bots = n[3], level = n[4], gear = n[5], mode = n[6], clean = n[7] })
    PVP.start(PVP.cfg)
  else PVP.cfg = PVP.sanitize(PVP.cfg or DEFAULT); PVP.start(PVP.cfg) end
end) end)

_G.PVP_ARENA = PVP
