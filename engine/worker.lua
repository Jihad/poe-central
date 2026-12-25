-- Long-running calculation worker. One JSON request per line in, one JSON reply per line out.
local here = os.getenv("ENGINE_DIR")
assert(loadfile(here .. "/boot.lua"))()

local function clean(s) return (tostring(s or ""):gsub("\r", ""):gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "")) end

local STATS = { "Life", "LifeUnreserved", "Mana", "ManaUnreserved", "EnergyShield", "Spirit", "SpiritUnreserved", "Ward", "Armour", "Evasion",
	"FireResist", "ColdResist", "LightningResist", "ChaosResist", "FireResistTotal", "ColdResistTotal", "LightningResistTotal", "ChaosResistTotal",
	"FireResistMax", "ColdResistMax", "LightningResistMax", "ChaosResistMax",
	"FireResistOverCap", "ColdResistOverCap", "LightningResistOverCap", "ChaosResistOverCap",
	"EvadeChance", "MeleeEvadeChance", "ProjectileEvadeChance", "DeflectChance", "PhysicalDamageReduction", "EffectiveBlockChance",
	"PhysicalMaximumHitTaken", "FireMaximumHitTaken", "ColdMaximumHitTaken", "LightningMaximumHitTaken", "ChaosMaximumHitTaken",
	"TotalEHP", "LifeRegenRecovery", "ManaRegenRecovery", "NetLifeRegen", "ManaCost", "ManaPerSecondCost", "EffectiveMovementSpeedMod",
	"TotalDPS", "CombinedDPS", "FullDPS", "AverageHit", "AverageDamage", "Speed", "HitChance", "CritChance", "CritMultiplier",
	"PoisonDPS", "BleedDPS", "IgniteDPS", "ImpaleDPS", "TotalDotDPS", "Cooldown", "TrapThrowingTime", "TrapCooldown",
	"Str", "Dex", "Int", "ReqStr", "ReqDex", "ReqInt", "LootRarity",
	"StunThreshold", "AilmentThreshold", "EnergyShieldRecharge", "AreaOfEffectRadius", "PresenceRadius", "ManaLeechGainRate", "LifeLeechGainRate", "EnergyShieldLeechGainRate" }

-- Signs of life for the page that waits: which request this is, and how far it got. Only real work sends them, never a clock.
local now, last = {}, 0
local function signal(force)
	if not now.id or not force and os.clock() - last < .1 then return end
	last = os.clock()
	emit({ id = now.id, progress = { step = now.step or "Calculating", done = now.done, of = now.of } })
end
-- `done` may be a fraction. A new step is sent at once.
local function tick(done, of, step)
	local new = step and step ~= now.step and not step:match("%d")
	now.done, now.of, now.step = done, of, step or now.step
	signal(new)
end

local function pick(o)
	signal()
	local r = {}
	for _, k in ipairs(STATS) do
		local v = o[k]
		if type(v) == "number" and v == v and v < math.huge and v > -math.huge then r[k] = v end
	end
	-- One damage figure for every comparison: Full DPS when the build marks skills for it, otherwise the selected skill.
	-- PoB reports "average hit" instead of DPS for some skills; use its per-second figures there so the unit stays the same.
	local main = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
	local average = main and main.skillData and main.skillData.showAverage
	r.Damage = (r.FullDPS and r.FullDPS > 0 and r.FullDPS) or (average and (r.TotalDPS or 0) + (r.TotalDotDPS or 0)) or r.CombinedDPS or r.TotalDPS or 0
	if r.Damage <= 0 and o.Minion then r.Damage = o.Minion.CombinedDPS or 0 end
	return r
end

local function skillName(g)
	local names = {}
	for _, gem in ipairs(g.gemList) do
		local ge = gem.grantedEffect or (gem.gemData and gem.gemData.grantedEffect)
		if ge and not ge.support then names[#names + 1] = gem.nameSpec or ge.name end
	end
	return clean(g.label ~= "" and g.label or table.concat(names, " + "))
end

local function plain(line) return (clean(line):gsub("%s*%(Not supported in PoB yet%)", "")) end
local function iconName(n) return n.icon and n.icon:match("([^/]+)%.%w+$") or nil end
-- How a modifier got on the item, in the order the game shows them.
local FLAGS = { "desecrated", "fractured", "crafted", "mutated" }
local function describe(slotName, item)
	local e = { slot = slotName }
	if not item then return e end
	e.name = clean(item.title or item.name); e.base = clean(item.baseName); e.rarity = item.rarity; e.type = item.type
	e.raw = clean(item:BuildRaw()); e.level = item.requirements and item.requirements.level
	e.quality = item.quality and item.quality > 0 and item.quality or nil; e.corrupted = item.corrupted or nil
	e.sockets = item.itemSocketCount and item.itemSocketCount > 0 and item.itemSocketCount or nil
	local w, a, q = item.weaponData and item.weaponData[1], item.armourData, item.requirements or {}
	if item.base and item.base.weapon and w then e.weapon = { dps = w.TotalDPS, physical = w.PhysicalDPS, elemental = w.ElementalDPS, chaos = w.ChaosDPS, speed = w.AttackRate, crit = w.CritChance } end
	if item.base and item.base.armour and a then e.armour = { Armour = a.Armour, Evasion = a.Evasion, EnergyShield = a.EnergyShield, Ward = a.Ward, Block = a.BlockChance } end
	e.needs = { Str = q.strMod or q.str, Dex = q.dexMod or q.dex, Int = q.intMod or q.int }
	e.runes = {}
	for _, r in ipairs(item.runes or {}) do if r ~= "None" then e.runes[#e.runes + 1] = clean(r) end end
	e.mods = {}
	for _, src in ipairs({ { "enchant", item.enchantModLines }, { "rune", item.runeModLines }, { "implicit", item.implicitModLines }, { "explicit", item.explicitModLines } }) do
		for _, l in ipairs(src[2] or {}) do
			if not item.CheckModLineVariant or item:CheckModLineVariant(l) then
				local line = l.line
				if itemLib and itemLib.formatModLine then local ok, f = pcall(itemLib.formatModLine, l); if ok and f then line = f end end
				local how
				for _, f in ipairs(FLAGS) do if l[f] then how = f; break end end
				e.mods[#e.mods + 1] = { text = plain(line), kind = src[1], how = how, unread = l.extra ~= nil and l.extra ~= "" or nil }
			end
		end
	end
	return e
end

-- A gem's effects with its numbers, as its tooltip shows them.
local function gemLines(gem, ge)
	local out = {}
	for _, set in ipairs(ge and ge.statSets or {}) do
		local ok, lines = pcall(function() return (build.data.describeStats(calcLib.buildSkillInstanceStats(gem, ge, set, false), set.statDescriptionScope)) end)
		if ok then for _, l in ipairs(lines) do if #out < 10 and clean(l) ~= "" then out[#out + 1] = clean(l) end end end
	end
	return out
end

-- Situations the engine only counts when they are switched on in the build, in Path of Building's own words.
local questions
local WHO = { ifCond = "player", ifEnemyCond = "enemy", ifMinionCond = "minion" }
local function question(var, who)
	if not questions then
		questions = {}
		for _, o in ipairs(LoadModule("Modules/ConfigOptions")) do
			for k, w in pairs(WHO) do
				for _, c in ipairs(type(o[k]) == "table" and o[k] or { o[k] }) do local at = w .. ":" .. c; questions[at] = questions[at] or { label = o.label, var = o.var, type = o.type } end
			end
		end
		-- Common ones, such as a Blinded enemy, are always shown by the engine and only named after their situation.
		for _, o in ipairs(LoadModule("Modules/ConfigOptions")) do
			local enemy, own = (o.var or ""):match("^conditionEnemy(%u%w+)$"), (o.var or ""):match("^condition(%u%w+)$")
			local at = enemy and "enemy:" .. enemy or own and "player:" .. own
			if at and o.type == "check" and o.label then questions[at] = questions[at] or { label = o.label, var = o.var, type = o.type } end
		end
	end
	return questions[(who or "player") .. ":" .. var]
end
-- Collects the situations in a modifier's tags that are not switched on in this build.
local function waits(m, found, who)
	if type(m) ~= "table" then return end
	if m.name then
		if type(m.value) == "table" and m.value.mod then waits(m.value.mod, found, m.name == "EnemyModifier" and "enemy" or m.name == "MinionModifier" and "minion" or who) end
		for _, t in ipairs(m) do
			if type(t) == "table" and (t.type == "Condition" or t.type == "ActorCondition") and not t.neg then
				for _, var in ipairs(t.varList or { t.var }) do
					local q = question(var, t.actor or who)
					if q and not found[q.var] and not build.configTab.input[q.var] then found[q.var] = q; found[#found + 1] = q end
				end
			end
		end
	else for _, x in ipairs(m) do waits(x, found, who) end end
end
-- The situations a support needs that this build does not have switched on.
local function needs(ge)
	local found, out = {}, {}
	for _, set in ipairs(ge.statSets or {}) do
		for _, list in ipairs({ set.constantStats or {}, set.stats or {} }) do
			for _, st in ipairs(list) do
				local name = type(st) == "table" and st[1] or st
				waits((set.statMap and rawget(set.statMap, name)) or build.data.skillStatMap[name], found)
			end
		end
	end
	for i, q in ipairs(found) do out[i] = clean(q.label) end
	return out, found
end

local function summary()
	local spec = build.spec
	local out = { level = build.characterLevel, class = spec.curClassName, ascendancy = spec.curAscendClassName, treeVersion = spec.treeVersion,
		stats = pick(build.calcsTab.mainOutput), skills = {}, items = {}, notables = {}, keystones = {}, small = {}, version = 3, mainGroup = build.mainSocketGroup, warnings = {} }
	for i, g in ipairs(build.skillsTab.socketGroupList) do
		local gems = {}
		for _, gem in ipairs(g.gemList) do
			local ge = gem.grantedEffect or (gem.gemData and gem.gemData.grantedEffect)
			gems[#gems + 1] = { name = gem.nameSpec ~= "" and gem.nameSpec or (ge and ge.name), level = gem.level, quality = gem.quality, support = ge and ge.support or false, enabled = gem.enabled ~= false, unknown = ge == nil, lines = ge and gemLines(gem, ge) or {} }
		end
		out.skills[#out.skills + 1] = { index = i, name = skillName(g), enabled = g.enabled ~= false, slot = g.slot, inFull = g.includeInFullDPS or false, gems = gems }
	end
	for _, slot in ipairs(build.itemsTab.orderedSlots) do
		local item = build.itemsTab.items[slot.selItemId]
		-- Skip empty tree sockets and special slots (second weapon set, item-made sockets, limbs) unless something is in them.
		local name = slot.slotName
		if slot.nodeId then
			if item and spec.allocNodes[slot.nodeId] then out.items[#out.items + 1] = describe(name, item) end
		elseif item or not (name:match("Swap") or name:match("Socket") or name:match("Set 3") or name:match("^Arm") or name:match("^Leg") or name:match("Ring 3") or name:match("Coin") or name:match("Charm")) then
			out.items[#out.items + 1] = describe(name, item)
		end
	end
	local used, asc, _, _, set1, set2 = spec:CountAllocNodes()
	out.points = { used = used, ascendancy = asc, set1 = set1, set2 = set2 }
	local small = {}
	for _, n in pairs(spec.allocNodes) do
		-- Small passives with the same name and effect are counted together.
		if n.type == "Normal" and n.sd and #n.sd > 0 then
			local sd = {}
			for i, s in ipairs(n.sd) do sd[i] = clean(s) end
			local key = n.dn .. table.concat(sd, "|")
			if small[key] then small[key].count = small[key].count + 1
			else small[key] = { id = n.id, name = n.dn, stats = sd, ascendancy = n.ascendancyName, icon = iconName(n), count = 1 }; out.small[#out.small + 1] = small[key] end
		end
		if n.type == "Notable" or n.type == "Keystone" then
			local sd = {}
			for i, s in ipairs(n.sd or {}) do sd[i] = clean(s) end
			local list = n.type == "Notable" and out.notables or out.keystones
			list[#list + 1] = { id = n.id, name = n.dn, stats = sd, ascendancy = n.ascendancyName, icon = iconName(n) }
		end
	end
	table.sort(out.small, function(a, b) if a.count ~= b.count then return a.count > b.count end if a.name ~= b.name then return a.name < b.name end return a.id < b.id end)
	table.sort(out.notables, function(a, b) return a.name < b.name end)
	-- PoB's own defaults when the build leaves these unset: pinnacle boss, endgame resistance penalty.
	out.enemy = build.configTab.input.enemyIsBoss or "Pinnacle"
	out.resistancePenalty = build.configTab.input.resistancePenalty or -60
	return out
end

local cmds = {}

function cmds.load(r)
	loadBuildFromXML(r.xml, "central")
	runCallback("OnFrame")
	assert(build.calcsTab and build.calcsTab.mainOutput, "This build could not be calculated")
	local changed = false
	if r.mainGroup and build.skillsTab.socketGroupList[r.mainGroup] then build.mainSocketGroup = r.mainGroup; changed = true end
	if r.enemy then build.configTab.input.enemyIsBoss = r.enemy; changed = true end
	if r.resistancePenalty then build.configTab.input.resistancePenalty = r.resistancePenalty; changed = true end
	if changed then
		build.configTab:BuildModList()
		build.buildFlag = true
		runCallback("OnFrame")
	end
	local s = summary()
	s.xml = build:SaveDB("code")
	return s
end

function cmds.item(r)
	local item = new("Item"):Item(r.raw)
	if not item.base then return { error = "I could not recognise the base type. The first lines need to be: Rarity, item name, base type." } end
	item:BuildModList()
	local calc, base = build.calcsTab:GetMiscCalculator()
	local slot = build.itemsTab.slots[r.slot]
	if not slot then return { error = "Unknown slot " .. tostring(r.slot) } end
	if not build.itemsTab:IsItemValidForSlot(item, r.slot) then return { error = item.baseName .. " does not fit in " .. r.slot } end
	local before = pick(base)
	local after = pick(calc({ repSlotName = r.slot, repItem = item }))
	local unread = {}
	for _, list in ipairs({ item.implicitModLines or {}, item.explicitModLines or {} }) do
		for _, l in ipairs(list) do if l.extra and l.extra ~= "" then unread[#unread + 1] = clean(l.line) end end
	end
	return { before = before, after = after, name = clean(item.title or item.name), base = item.baseName, unread = unread, level = item.requirements and item.requirements.level }
end

-- What each reachable notable or keystone is worth, counting every point needed to reach it.
function cmds.passives(r)
	local maxDist = r.maxDist or 5
	local calc, base = build.calcsTab:GetMiscCalculator()
	local before = pick(base)
	local cands = {}
	for _, n in pairs(build.spec.nodes) do
		if not n.alloc and n.path and n.pathDist and n.pathDist > 0 and n.pathDist <= maxDist and not n.ascendancyName
			and (n.type == "Notable" or n.type == "Keystone") then cands[#cands + 1] = n end
	end
	table.sort(cands, function(a, b) if a.pathDist ~= b.pathDist then return a.pathDist < b.pathDist end return a.id < b.id end)
	local t0, out, skipped = os.clock(), {}, 0
	for i, n in ipairs(cands) do
		tick(i - 1, #cands, "Trying passives near your tree")
		if os.clock() - t0 > (r.budget or 20) then skipped = skipped + 1 else
			local add = {}
			for _, p in pairs(n.path) do add[p] = true end
			local after = pick(calc({ addNodes = add }))
			local sd, unread = {}, false
			for i, s in ipairs(n.sd or {}) do sd[i] = clean(s) end
			if n.unknown or n.extra then unread = true end
			local steps = {}
			for i = #n.path, 1, -1 do steps[#steps + 1] = { name = n.path[i].dn, icon = iconName(n.path[i]) } end
			out[#out + 1] = { id = n.id, name = n.dn, icon = iconName(n), type = n.type, cost = n.pathDist, stats = sd, unread = unread, path = steps, after = after }
		end
	end
	return { before = before, options = out, skipped = skipped, seconds = os.clock() - t0 }
end

-- What each support on the main skill contributes, and which other supports would add more.
function cmds.supports(r)
	local group = build.skillsTab.socketGroupList[build.mainSocketGroup]
	if not group or not group.displaySkillList or not group.displaySkillList[1] then return { error = "No main skill selected" } end
	local calc, base = build.calcsTab:GetMiscCalculator()
	local before = pick(base)
	local active = group.displaySkillList[1]
	local list, current, used, supports = group.gemList, {}, {}, 0
	for i, gem in ipairs(list) do
		local gd = gem.gemData
		if gd and gd.grantedEffect.support then
			supports = supports + 1
			used[gd.gemFamily or gd.name] = true; used[gd.name] = true
			local was = gem.enabled
			gem.enabled = false
			current[#current + 1] = { name = gd.name, index = i, without = pick(calc()), tier = gd.Tier, needs = needs(gd.grantedEffect), lines = gemLines(gem, gd.grantedEffect) }
			gem.enabled = was
		end
	end
	-- With all five sockets used, a new support has to replace one: the one asked for, or the one that contributes least.
	-- A support that waits for a situation shows no gain here, so it is never picked by itself.
	local full, replace = supports >= 5, nil
	if full then
		table.sort(current, function(a, b) return a.without.Damage > b.without.Damage end)
		for _, c in ipairs(current) do if c.name == r.replace then replace = c end end
		for _, c in ipairs(current) do if not replace and #c.needs == 0 then replace = c end end
		replace = replace or current[1]
	end
	local at = replace and replace.index or #list + 1
	local old = list[at]
	local options = {}
	local t0 = os.clock()
	local at0, all0 = 0, 0
	for _ in pairs(build.data.gems) do all0 = all0 + 1 end
	for id, gd in pairs(build.data.gems) do
		local ge = gd.grantedEffect
		at0 = at0 + 1; tick(at0, all0, "Trying every support gem")
		-- Tier 0 supports that are not lineage gems were removed in 1.0 and only linger in the data.
		if ge.support and (ge.isLineage or (gd.Tier or 0) > 0) and not ge.hidden and not ge.legacy and not ge.fromItem and not ge.fromTree and not used[gd.gemFamily or gd.name] and not used[gd.name]
			and calcLib.canGrantedEffectSupportActiveSkill(ge, active) and os.clock() - t0 < 25 then
			list[at] = { level = gd.naturalMaxLevel, quality = 0, count = 1, enabled = true, enableGlobal1 = true, enableGlobal2 = true,
				gemId = id, nameSpec = gd.name, skillId = gd.grantedEffectId, gemData = gd }
			local ok, o = pcall(calc)
			if ok and o then
				options[#options + 1] = { name = gd.name, tier = gd.Tier, lineage = ge.isLineage or false, description = clean(ge.description), str = gd.reqStr, dex = gd.reqDex, int = gd.reqInt, family = gd.gemFamily or gd.name, needs = needs(ge), lines = gemLines(list[at], ge), after = pick(o) }
			end
			list[at] = old
		end
	end
	calc() -- leaves the group's display data as it was
	table.sort(options, function(a, b) if a.after.Damage ~= b.after.Damage then return a.after.Damage > b.after.Damage end return a.name < b.name end)
	local top = {}
	for i = 1, math.min(#options, 40) do top[i] = options[i]; options[i].kept = true end
	table.sort(options, function(a, b) local x, y = a.after.TotalEHP or 0, b.after.TotalEHP or 0; if x ~= y then return x > y end return a.name < b.name end)
	for i = 1, math.min(#options, 20) do if not options[i].kept and (options[i].after.TotalEHP or 0) > (before.TotalEHP or 0) then top[#top + 1] = options[i] end end
	return { before = before, skill = skillName(group), current = current, full = full, replaces = replace and replace.name, options = top, tested = #options }
end

-- What every modifier that can roll on a slot would add to the piece worn there, each as one extra line.
function cmds.weights(r)
	local slot = build.itemsTab.slots[r.slot]
	local host = slot and build.itemsTab.items[slot.selItemId]
	if not host then return { error = "Nothing is worn in that slot, so there is nothing to test on." } end
	local calc = build.calcsTab:GetMiscCalculator()
	local raw = host:BuildRaw()
	local function try(text)
		local item = new("Item"):Item(text)
		item:BuildModList()
		return pick(calc({ repSlotName = r.slot, repItem = item }))
	end
	-- One tier per modifier, the same as in a "good rare" (engine/gear.lua): one below the best this character can wear, at the middle of its range.
	local best, tiers = {}, {}
	for _, mod in pairs(host.affixes or {}) do
		if (mod.type == "Prefix" or mod.type == "Suffix") and math.floor((mod.level or 0) * 4 / 5) <= build.characterLevel and host:GetModSpawnWeight(mod) > 0 then
			local key = mod.type .. table.concat(mod, "|"):gsub("%b()", "#"):gsub("[%d%.]+", "#")
			tiers[key] = tiers[key] or {}; table.insert(tiers[key], mod)
		end
	end
	for key, l in pairs(tiers) do table.sort(l, function(a, b) return a.level > b.level end); best[key] = l[math.min(2, #l)] end
	local before, out, t0 = try(raw), {}, os.clock()
	local at, all = 0, 0
	for _ in pairs(best) do all = all + 1 end
	for _, mod in pairs(best) do
		at = at + 1; tick(at, all, "Trying every modifier")
		if os.clock() - t0 < 25 then
			local text, shown = raw, {}
			for _, l in ipairs(mod) do text = text .. "\n{range:0.5}" .. l; shown[#shown + 1] = clean(itemLib.applyRange(l, 0.5, 1)) end
			out[#out + 1] = { line = table.concat(shown, ", "), kind = mod.type, after = try(text) }
		end
	end
	table.sort(out, function(a, b) return a.line < b.line end)
	return { before = before, slot = r.slot, name = clean(host.title or host.name), rows = out }
end

-- Everything in the game this character has or could have, with the game's own wording, for "How it works".
local function flat(s) return (clean(s):gsub("%s*\n%s*", " ")) end
-- One stat can hold several statements, and one statement can be wrapped over lines. A new statement starts with a
-- capital, a digit or a sign, unless the line before it stops in the middle of a thought.
local OPEN = {}
for w in ("a an the your you of to with by and or on in for from per when if while as at is are have has that than which their its every each"):gmatch("%a+") do OPEN[w] = true end
local function split(s, out)
	local at = #out
	for piece in (clean(s) .. "\n"):gmatch("%s*(.-)%s*\n") do
		if piece ~= "" then
			if #out > at and (piece:match("^%l") or OPEN[(out[#out]:match("(%a+)$") or ""):lower()] or out[#out]:match(",$")) then out[#out] = out[#out] .. " " .. piece
			else out[#out + 1] = piece end
		end
	end
	return out
end
local function allLines(gem, ge)
	local out, seen = {}, {}
	for _, set in ipairs(ge.statSets or {}) do
		local ok, lines = pcall(function() return (build.data.describeStats(calcLib.buildSkillInstanceStats(gem, ge, set, false), set.statDescriptionScope)) end)
		if ok then for _, l in ipairs(lines) do for _, x in ipairs(split(l, {})) do if not seen[x] then seen[x] = true; out[#out + 1] = x end end end end
	end
	return out
end
function cmds.texts()
	local out, have, actives = {}, {}, {}
	local function add(t) out[#out + 1] = t end
	for i, g in ipairs(build.skillsTab.socketGroupList) do
		local host
		for _, a in ipairs(g.displaySkillList or {}) do actives[#actives + 1] = { a = a, group = i } end
		for _, gem in ipairs(g.gemList) do
			local gd = gem.gemData
			local ge = gem.grantedEffect or (gd and gd.grantedEffect)
			if ge and not ge.support then host = host or gem.nameSpec or ge.name end
		end
		for _, gem in ipairs(g.gemList) do
			local gd = gem.gemData
			local ge = gem.grantedEffect or (gd and gd.grantedEffect)
			if ge then
				local name, off = gd and gd.name or ge.name, gem.enabled == false or g.enabled == false or nil
				have[name] = true
				add({ kind = ge.support and "support" or "skill", name = name, used = true, off = off, group = i, on = ge.support and host or nil, desc = flat(ge.description), lines = allLines(gem, ge), tags = gd and gd.tagString, weapon = gd and gd.weaponRequirements })
				for _, e in ipairs(gd and gd.additionalGrantedEffects or {}) do add({ kind = "skill", name = e.name, part = name, used = true, off = off, group = i, desc = flat(e.description), lines = allLines(gem, e) }) end
			end
		end
	end
	local weapons = {}
	for _, n in ipairs({ "Weapon 1", "Weapon 2", "Weapon 1 Swap", "Weapon 2 Swap" }) do
		local slot = build.itemsTab.slots[n]
		local item = slot and build.itemsTab.items[slot.selItemId]
		if item then weapons[#weapons + 1] = item.type end
	end
	for id, gd in pairs(build.data.gems) do
		local ge = gd.grantedEffect
		-- Tier 0 gems that are not lineage gems were removed in 1.0 and only linger in the data.
		if not have[gd.name] and (ge.isLineage or (gd.Tier or 0) > 0) and not ge.hidden and not ge.legacy and not ge.fromItem and not ge.fromTree then
			local gem = { level = gd.naturalMaxLevel or 1, quality = 0, count = 1, enabled = true, enableGlobal1 = true, enableGlobal2 = true, gemId = id, nameSpec = gd.name, skillId = gd.grantedEffectId, gemData = gd, grantedEffect = ge, statSet = { index = 1 } }
			local fits
			if ge.support then
				fits = {}
				for _, x in ipairs(actives) do local ok, yes = pcall(calcLib.canGrantedEffectSupportActiveSkill, ge, x.a); if ok and yes and fits[#fits] ~= x.group then fits[#fits + 1] = x.group end end
			end
			if not fits or #fits > 0 then
				add({ kind = ge.support and "support" or "skill", name = gd.name, desc = flat(ge.description), lines = allLines(gem, ge), fits = fits, lineage = ge.isLineage or nil, tier = gd.Tier, weapon = gd.weaponRequirements, tags = gd.tagString })
				for _, e in ipairs(gd.additionalGrantedEffects or {}) do if not ge.support then add({ kind = "skill", name = e.name, part = gd.name, desc = flat(e.description), lines = allLines(gem, e), tier = gd.Tier, weapon = gd.weaponRequirements }) end end
			end
		end
	end
	for _, n in pairs(build.spec.nodes) do
		local own = n.ascendancyName == build.spec.curAscendClassName
		if n.sd and #n.sd > 0 and (n.alloc or (n.pathDist and n.pathDist <= 12 and (not n.ascendancyName or own))) then
			local lines = {}
			for _, l in ipairs(n.sd) do split(l, lines) end
			add({ kind = "passive", name = n.dn, id = n.id, type = n.type, icon = iconName(n), used = n.alloc or nil, dist = not n.alloc and n.pathDist or nil, asc = n.ascendancyName, lines = lines })
		end
	end
	for _, slot in ipairs(build.itemsTab.orderedSlots) do
		local item = build.itemsTab.items[slot.selItemId]
		if item and (not slot.nodeId or build.spec.allocNodes[slot.nodeId]) then
			local d, lines = describe(slot.slotName, item), {}
			for _, m in ipairs(d.mods) do split(m.text, lines) end
			add({ kind = "item", name = d.name, base = d.base, rarity = d.rarity, slot = slot.slotName, used = true, lines = lines })
		end
	end
	-- Modifiers that can roll on what is worn now. One tier each: the best an item of this character's level can have.
	local best = {}
	for _, slot in ipairs(build.itemsTab.orderedSlots) do
		local host = build.itemsTab.items[slot.selItemId]
		if host and not slot.nodeId then
			for _, mod in pairs(host.affixes or {}) do
				if (mod.type == "Prefix" or mod.type == "Suffix") and mod.level <= build.characterLevel and host:GetModSpawnWeight(mod) > 0 then
					local lines = {}
					for _, l in ipairs(mod) do split(l, lines) end
					local key = table.concat(lines, "|"):gsub("%b()", "#"):gsub("[%d%.]+", "#")
					local b = best[key]
					if not b then b = { kind = "affix", slots = {}, level = 0 }; best[key] = b; add(b) end
					if mod.level > b.level then b.level = mod.level; b.lines = lines end
					b.slots[slot.slotName] = true
				end
			end
		end
	end
	-- Runes and soul cores that fit what is worn now.
	local fits = {}
	for _, slot in ipairs(build.itemsTab.orderedSlots) do
		local host = build.itemsTab.items[slot.selItemId]
		if host and not slot.nodeId and (host.itemSocketCount or 0) > 0 then
			local ok, valid = pcall(function() return build.itemsTab:GetValidRunesForItem(host) end)
			for _, rune in ipairs(ok and valid or {}) do
				if rune.name ~= "None" and (rune.req or 0) <= build.characterLevel then
					local lines = {}
					for _, l in ipairs(rune.lines) do split(l, lines) end
					local key = rune.name .. table.concat(lines, "|")
					if not fits[key] then fits[key] = { kind = "rune", name = rune.name, slots = {}, lines = lines }; add(fits[key]) end
					local at = fits[key].slots
					at[#at + 1] = slot.slotName
				end
			end
		end
	end
	for _, b in pairs(best) do local l = {}; for k in pairs(b.slots) do l[#l + 1] = k end; table.sort(l); b.slots = l end
	return { texts = out, level = build.characterLevel, ascendancy = build.spec.curAscendClassName, weapons = weapons }
end

-- What each thing in the build is worth to one skill and to mana, life, energy shield and Spirit: take it away, calculate again.
local KEEP = { "Mana", "ManaUnreserved", "ManaRegenRecovery", "ManaPerSecondCost", "ManaLeechGainRate", "Life", "LifeUnreserved", "EnergyShield", "Spirit", "SpiritUnreserved" }
local function skillOf(env) local m = env and env.player and env.player.mainSkill; return m and m.activeEffect and m.activeEffect.grantedEffect end
local function figures(o, env)
	signal()
	local r = {}
	for _, k in ipairs(KEEP) do local v = o[k]; r[k] = type(v) == "number" and v == v and math.abs(v) < math.huge and v or 0 end
	local m = env and env.player.mainSkill
	local minion = o.Minion and (o.Minion.CombinedDPS or 0) or 0
	r.Damage = m and m.skillData and m.skillData.showAverage and (o.TotalDPS or 0) + (o.TotalDotDPS or 0) or o.CombinedDPS or 0
	if r.Damage <= 0 and minion > 0 then r.Damage = minion; r.minion = true end
	return r
end
-- Runs a job with one skill group as the main skill, then puts the build back.
local function withGroup(index, job)
	local was = build.mainSocketGroup
	local function to(i) if build.mainSocketGroup ~= i then build.mainSocketGroup = i; build.buildFlag = true; runCallback("OnFrame") end end
	if index and build.skillsTab.socketGroupList[index] then to(index) end
	local ok, res = pcall(job, build.skillsTab.socketGroupList[build.mainSocketGroup])
	to(was)
	if not ok then error(res, 0) end
	return res
end
-- A calculator for the skill that is selected now; it also says which skill it measured.
local function meter()
	local c = build.calcsTab:GetMiscCalculator()
	return function(o)
		-- The calculator only returns its output, so note which skill it was for on the way.
		local calcs, env = build.calcsTab.calcs
		local perform = calcs.perform
		calcs.perform = function(e, ...) env = e; return perform(e, ...) end
		local ok, out = pcall(c, o, false, nil, true)
		calcs.perform = perform
		if not ok then error(out, 0) end
		return out, env
	end
end
local function grants(list, var)
	for _, m in ipairs(list or {}) do if m.name == "Condition:" .. var and m.type == "FLAG" then return true end end
end
function cmds.without(r)
	return withGroup(r.group, function(group)
		local calc, base, subject, before
		local input = build.configTab.input
		local function start()
			build.configTab:BuildModList()
			build.buildFlag = true
			runCallback("OnFrame")
			calc = meter()
			local out, env = calc()
			return figures(out, env), skillOf(env)
		end
		before, subject = start()
		-- Each test: how to take the thing away, and what it says about itself.
		local tests = {}
		local smalls = {}
		for _, n in pairs(build.spec.allocNodes) do
			if n.sd and #n.sd > 0 then
				local lines = {}
				for _, l in ipairs(n.sd) do split(l, lines) end
				local key = n.type == "Normal" and n.dn .. table.concat(lines, "|") or n.id
				local t = smalls[key]
				if t then t.count = t.count + 1; t.nodes[n] = true
				else
					t = { kind = "passive", name = n.dn, id = n.id, type = n.type, icon = iconName(n), lines = lines, count = 1, unread = (n.unknown or n.extra) and true or nil, mods = n.modList, nodes = { [n] = true } }
					t.run = function() return calc({ removeNodes = t.nodes }) end
					smalls[key] = t; tests[#tests + 1] = t
				end
			end
		end
		for gi, g in ipairs(build.skillsTab.socketGroupList) do
			local host
			for _, gem in ipairs(g.gemList) do local gd = gem.gemData; if gd and not gd.grantedEffect.support then host = host or gd.name end end
			for _, gem in ipairs(g.gemList) do
				local gd = gem.gemData
				local ge = gd and gd.grantedEffect
				-- Never the skill itself: without it the engine would quietly compare against another skill.
				if ge and gem.enabled ~= false and g.enabled ~= false and (ge.support or g ~= group) then
					local _, found = needs(ge)
					tests[#tests + 1] = { kind = ge.support and "support" or "skill", name = gd.name, group = gi, on = ge.support and host or nil, lines = allLines(gem, ge), wait = found, run = function()
						gem.enabled = false
						local ok, o, env = pcall(calc)
						gem.enabled = true
						if ok then return o, env end
					end }
				end
			end
		end
		for _, slot in ipairs(build.itemsTab.orderedSlots) do
			local item = build.itemsTab.items[slot.selItemId]
			if item and not slot.slotName:match("Swap") and (not slot.nodeId or build.spec.allocNodes[slot.nodeId]) then
				local raw = item:BuildRaw()
				for _, k in ipairs({ "enchantModLines", "runeModLines", "implicitModLines", "explicitModLines" }) do
					for i, l in ipairs(item[k] or {}) do
						if not item.CheckModLineVariant or item:CheckModLineVariant(l) then
							local ok, shown = pcall(itemLib.formatModLine, l)
							tests[#tests + 1] = { kind = "item", name = clean(item.title or item.name), base = clean(item.baseName), rarity = item.rarity, slot = slot.slotName, lines = { flat(plain(ok and shown or l.line)) }, unread = l.extra ~= nil and l.extra ~= "" or nil, mods = l.modList, run = function()
								local it = new("Item"):Item(raw)
								if not (it[k] and it[k][i] and it[k][i].line == l.line) then return end
								table.remove(it[k], i)
								it:BuildModList()
								return calc({ repSlotName = slot.slotName, repItem = it })
							end }
						end
					end
				end
			end
		end
		local function measure(t)
			local ok, o, env = pcall(t.run)
			if ok and o and skillOf(env) == subject then return figures(o, env) end
		end
		local function differs(a, b) for k, v in pairs(a) do if type(v) == "number" and math.abs(v - (b[k] or 0)) > math.max(1e-6, math.abs(v) * 1e-6) then return true end end end
		local quiet = {}
		for i, t in ipairs(tests) do
			tick(i, #tests, "Taking away one thing at a time")
			t.after = measure(t)
			if t.mods then t.wait = {}; for _, m in ipairs(t.mods) do waits(m, t.wait) end end
			if t.after then
				if math.abs(t.after.Damage - before.Damage) <= before.Damage * 1e-6 then quiet[#quiet + 1] = t end
				if not differs(before, t.after) then t.after = nil end
			end
		end
		calc()
		-- A quiet row is not a useless one. First: is it hidden by a box that is ticked by hand, such as Low Life?
		-- Then: would it count if a situation were switched on?
		local flips, order = {}, {}
		local function flip(var, value, label, t)
			local f = flips[var]
			if not f then f = { var = var, value = value, label = label, rows = {} }; flips[var] = f; order[#order + 1] = f end
			f.rows[#f.rows + 1] = t
		end
		for _, t in ipairs(quiet) do
			for var, on in pairs(input) do
				local cond = on == true and var:match("^condition(%u%w+)$")
				if cond and grants(t.mods, cond) then t.covered = true; flip(var, nil, nil, t) end
			end
			if not t.covered then for _, q in ipairs(t.wait or {}) do if q.type == "check" then flip(q.var, true, clean(q.label), t) end end end
		end
		table.sort(order, function(a, b) return a.var < b.var end)
		for i, f in ipairs(order) do
			tick(i - 1, #order, "Checking what only counts in some situations")
			local was = input[f.var]
			input[f.var] = f.value
			local ok, base2, who = pcall(start)
			if ok and who == subject then
				for _, t in ipairs(f.rows) do
					local after = measure(t)
					if after and (t.covered and differs(base2, after) or math.abs(after.Damage - base2.Damage) > base2.Damage * 1e-6) and not t.when then
						if t.covered then t.after = after; t.versus = base2 else t.when = { label = f.label, base = base2, after = after } end
					end
				end
				calc()
			end
			input[f.var] = was
		end
		start()
		local rows = {}
		for _, t in ipairs(tests) do
			local labels = {}
			for i, q in ipairs(t.wait or {}) do labels[i] = clean(q.label) end
			if t.after or t.when or t.unread or #labels > 0 then
				rows[#rows + 1] = { kind = t.kind, name = t.name, id = t.id, type = t.type, icon = t.icon, base = t.kind == "item" and t.base or nil, on = t.on, slot = t.slot, rarity = t.rarity, group = t.group, count = t.count, lines = t.lines, unread = t.unread,
					after = t.after, from = t.versus, when = t.when, needs = labels }
			end
		end
		return { before = before, skill = subject and subject.name, group = build.mainSocketGroup, rows = rows, tested = #tests }
	end)
end

-- What the character does not use yet that would help mana: supports for the skill, notables nearby, modifiers for worn items.
function cmds.mana(r)
	return withGroup(r.group, function(group)
		local calc = meter()
		local out0, env0 = calc()
		local before, subject = figures(out0, env0), skillOf(env0)
		local rows = {}
		local function net(a) return a.ManaRegenRecovery + a.ManaLeechGainRate - a.ManaPerSecondCost end
		-- Only things that say they are about mana or cost: more damage also leeches a little more, which is not why anyone takes it.
		local function about(lines) for _, l in ipairs(lines) do if l:find("Mana") or l:find("Cost") then return true end end end
		local idle = 0.5
		tick(nil, nil, "Looking for more mana")
		local function try(row, run)
			if not about(row.lines) then return end
			local ok, o, env = pcall(run)
			if not ok or not o or skillOf(env) ~= subject then return end
			local a = figures(o, env)
			local flow = net(a) - net(before)
			if flow > (row.kind == "support" and idle or 0.5) or a.ManaUnreserved - before.ManaUnreserved > 1 then row.after = a; row.flow = flow; rows[#rows + 1] = row end
		end
		for _, n in pairs(build.spec.nodes) do
			if not n.alloc and n.path and n.pathDist and n.pathDist > 0 and n.pathDist <= 5 and not n.ascendancyName and n.type == "Notable" then
				local add, lines = {}, {}
				for _, p in pairs(n.path) do add[p] = true end
				for _, l in ipairs(n.sd or {}) do split(l, lines) end
				try({ kind = "passive", name = n.dn, id = n.id, type = n.type, icon = iconName(n), dist = n.pathDist, lines = lines }, function() return calc({ addNodes = add }) end)
			end
		end
		local active, list, used, supports = group and group.displaySkillList and group.displaySkillList[1], group and group.gemList or {}, {}, {}
		for i, gem in ipairs(list) do
			local gd = gem.gemData
			if gd and gd.grantedEffect.support then used[gd.gemFamily or gd.name] = true; used[gd.name] = true; supports[#supports + 1] = { at = i, name = gd.name, gem = gem, waits = #needs(gd.grantedEffect) > 0 } end
		end
		local replace
		if #supports >= 5 then
			-- The one the skill misses least, leaving out supports whose worth does not show here.
			local best
			for _, x in ipairs(supports) do
				x.gem.enabled = false
				local ok, o, env = pcall(calc)
				x.gem.enabled = true
				if ok and not x.waits and skillOf(env) == subject then local d = figures(o, env).Damage; if not best or d > best then best = d; replace = x end end
			end
			replace = replace or supports[1]
		end
		if active then
			local at = replace and replace.at or #list + 1
			local old = list[at]
			-- Taking a support out already saves its cost, so a new one has to do better than an empty socket.
			if replace then
				replace.gem.enabled = false
				local ok, o, env = pcall(calc)
				replace.gem.enabled = true
				if ok and skillOf(env) == subject then idle = net(figures(o, env)) - net(before) + 1 end
			end
			for id, gd in pairs(build.data.gems) do
				local ge = gd.grantedEffect
				if ge.support and (gd.Tier or 0) > 0 and not ge.isLineage and not ge.hidden and not ge.legacy and not ge.fromItem and not ge.fromTree and not used[gd.gemFamily or gd.name] and not used[gd.name] and calcLib.canGrantedEffectSupportActiveSkill(ge, active) then
					local gem = { level = gd.naturalMaxLevel, quality = 0, count = 1, enabled = true, enableGlobal1 = true, enableGlobal2 = true, gemId = id, nameSpec = gd.name, skillId = gd.grantedEffectId, gemData = gd }
					list[at] = gem
					try({ kind = "support", name = gd.name, family = gd.gemFamily, tier = gd.Tier, replaces = replace and replace.name, lines = allLines(gem, ge) }, calc)
					list[at] = old
				end
			end
		end
		for _, slot in ipairs(build.itemsTab.orderedSlots) do
			local host = build.itemsTab.items[slot.selItemId]
			if host and not slot.nodeId and not slot.slotName:match("Swap") and not slot.slotName:match("Flask") and not slot.slotName:match("Charm") then
				local raw, best = host:BuildRaw(), {}
				for _, mod in pairs(host.affixes or {}) do
					local text = table.concat(mod, "|")
					if (mod.type == "Prefix" or mod.type == "Suffix") and mod.level <= math.min(65, build.characterLevel) and text:find("Mana") and host:GetModSpawnWeight(mod) > 0 then
						local key = text:gsub("%b()", "#"):gsub("[%d%.]+", "#")
						if not best[key] or mod.level > best[key].level then best[key] = mod end
					end
				end
				for _, mod in pairs(best) do
					local text, shown = raw, {}
					for _, l in ipairs(mod) do text = text .. "\n{range:0.5}" .. l; shown[#shown + 1] = flat(itemLib.applyRange(l, 0.5, 1)) end
					try({ kind = "affix", slot = slot.slotName, item = clean(host.title or host.name), lines = shown }, function()
						local item = new("Item"):Item(text)
						item:BuildModList()
						return calc({ repSlotName = slot.slotName, repItem = item })
					end)
				end
			end
		end
		calc()
		return { before = before, skill = subject and subject.name, rows = rows }
	end)
end

-- What was ticked by hand in Path of Building, such as "Are you on Low Life?": the numbers take it as true.
local function assumes()
	local out = {}
	for _, o in ipairs(LoadModule("Modules/ConfigOptions")) do if o.var and o.type == "check" and o.label and o.var:match("^condition") and build.configTab.input[o.var] == true then out[#out + 1] = clean(o.label) end end
	return out
end
local shared = { tick = tick, alive = function() signal() end, pick = pick, clean = clean, plain = plain, iconName = iconName, waits = waits, split = split, assumes = assumes, mainSkill = function() return skillName(build.skillsTab.socketGroupList[build.mainSocketGroup] or { gemList = {} }) end }
for _, f in ipairs({ "gear", "respec", "guide" }) do assert(loadfile(here .. "/" .. f .. ".lua"))()(cmds, shared) end

for line in io.stdin:lines() do
	local req = json.decode(line)
	now, last = { id = req.id }, 0
	local ok, res = pcall(function() return assert(cmds[req.cmd], "unknown command")(req) end)
	now = {}
	emit({ id = req.id, ok = ok, result = ok and res or nil, error = not ok and clean(res) or nil })
end
