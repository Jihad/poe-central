-- Gear: what each worn piece is worth, what a good replacement could do, other runes for its sockets, and a weighted trade search.
-- The bare item, the rune swap and the headless trade search follow Path of Assistant (MIT, see NOTICE.md).
return function(cmds, h)
	local pick, clean, plain, tick = h.pick, h.clean, h.plain, h.tick

	local function wornSet() return build.calcsTab.mainEnv and build.calcsTab.mainEnv.weaponSet or build.itemsTab.activeItemSet.weaponSet end
	-- Worn pieces the engine calculates with: not the other weapon set, and no jewels, flasks or charms.
	local function pieces()
		local out = {}
		for _, slot in ipairs(build.itemsTab.orderedSlots) do
			local item = build.itemsTab.items[slot.selItemId]
			if item and item.base and not slot.nodeId and not slot.inactive and (not slot.weaponSet or slot.weaponSet == wornSet()) and not slot.slotName:match("Flask") and not slot.slotName:match("Charm") and not slot.slotName:match("Socket") then
				out[#out + 1] = { slot = slot, name = slot.slotName, item = item }
			end
		end
		return out
	end
	-- The same base with its quality, runes and implicits, and no other modifiers.
	local KEEP = { ["Base Type Id"] = true, Quality = true, Sockets = true, Rune = true, ["Item Level"] = true, Catalyst = true, CatalystQuality = true }
	local function bare(item)
		local out, left = { "Rarity: RARE", "Target", item.baseName }, nil
		for line in item:BuildRaw():gmatch("[^\n]+") do
			if left then
				if left <= 0 then break end
				left = left - 1; out[#out + 1] = line
			else
				local n = line:match("^Implicits: (%d+)$")
				if n then left = tonumber(n); out[#out + 1] = line
				elseif KEEP[line:match("^([%a ]+): ") or ""] then out[#out + 1] = line end
			end
		end
		return table.concat(out, "\n")
	end
	local function made(text) local it = new("Item"):Item(text); if it.base then it:BuildModList(); return it end end
	local function gain(a, b) return a and a > 0 and ((b or 0) / a - 1) * 100 or 0 end
	-- Percent of damage and of effective hit points, less what is lost in resistances and speed. Running out of Spirit,
	-- mana or an attribute weighs so much that a find with that problem only wins when nothing else is left.
	local function score(base, s, goal)
		local d, e = gain(base.Damage, s.Damage), gain(base.TotalEHP, s.TotalEHP)
		local v = goal == "damage" and d + e * .1 + math.min(0, e + 5) or goal == "defence" and e + d * .1 + math.min(0, d + 5) or d + e
		for _, k in ipairs({ "FireResist", "ColdResist", "LightningResist", "ChaosResist" }) do v = v - math.max(0, (base[k] or 0) - (s[k] or 0)) * (k == "ChaosResist" and .15 or .3) end
		for _, a in ipairs({ "Str", "Dex", "Int" }) do if (s["Req" .. a] or 0) > (s[a] or 0) + .01 and (base["Req" .. a] or 0) <= (base[a] or 0) then v = v - 200 end end
		for _, k in ipairs({ "SpiritUnreserved", "ManaUnreserved" }) do if (s[k] or 0) < math.min(0, base[k] or 0) - .01 then v = v - 200 end end
		return v + gain(base.EffectiveMovementSpeedMod, s.EffectiveMovementSpeedMod)
	end
	h.score, h.pieces = score, pieces

	-- An item needs 80% of its modifier's level to be worn.
	local function wearable(mod) return math.floor((mod.level or 0) * 4 / 5) <= build.characterLevel end
	local function rollable(item)
		local out = {}
		for id, mod in pairs(item.affixes or {}) do
			if (mod.type == "Prefix" or mod.type == "Suffix") and item:GetModSpawnWeight(mod) > 0 then
				local lines = {}
				for i, l in ipairs(mod) do lines[i] = l end
				out[#out + 1] = { id = tostring(id), type = mod.type, level = mod.level or 0, group = mod.group, lines = lines, wear = wearable(mod) }
			end
		end
		table.sort(out, function(a, b) return a.id < b.id end)
		return out
	end
	local function family(m) return m.type .. "|" .. tostring(m.group) .. "|" .. table.concat(m.lines, "|"):gsub("%b()", "#"):gsub("[%d%.]+", "#") end

	-- Which of the item's own modifiers wrote this line, when the import named them.
	local function hashed(l) return (l:gsub("%b{}", ""):gsub("%(%-?[%d%.]+%-%-?[%d%.]+%)", "#"):gsub("%d[%d%.]*", "#"):gsub("[%+]", ""):lower()) end
	local function modOf(item, line)
		local found
		for _, list in ipairs({ item.prefixes or {}, item.suffixes or {} }) do for _, a in ipairs(list) do
			for _, l in ipairs(a.modId and item.affixes and item.affixes[a.modId] or {}) do if hashed(l) == hashed(line) then if found and found ~= a.modId then return end found = a.modId end end
		end end
		return found and tostring(found) or nil
	end

	-- A good find: the four modifiers that help most together, each one step below the best this character can wear.
	local function target(p, mods, base, goal, try, part)
		local fam, left = {}, {}
		for _, m in ipairs(mods) do if m.wear then local k = family(m); fam[k] = fam[k] or {}; table.insert(fam[k], m) end end
		for _, f in pairs(fam) do table.sort(f, function(a, b) if a.level ~= b.level then return a.level > b.level end return a.id < b.id end); left[#left + 1] = f[math.min(2, #f)] end
		table.sort(left, function(a, b) return a.id < b.id end)
		local text = bare(p.item)
		local now, picked, count = try(text), {}, { Prefix = 0, Suffix = 0 }
		if not now then return end
		local best = score(base, now, goal)
		while #picked < 4 and #left > 0 do
			local ranked = {}
			for i, m in ipairs(left) do
				part((#picked + i / #left) / 4)
				local t = text
				for _, l in ipairs(m.lines) do t = t .. "\n{range:0.5}" .. l end
				local s = try(t)
				if s then ranked[#ranked + 1] = { m = m, s = s, t = t, v = score(base, s, goal) - best } end
			end
			table.sort(ranked, function(a, b) if a.v ~= b.v then return a.v > b.v end return a.m.id < b.m.id end)
			local top = ranked[1]
			if not top or top.v <= .05 then break end
			local shown = {}
			for i, l in ipairs(top.m.lines) do shown[i] = clean(itemLib.applyRange(l, .5, 1)) end
			picked[#picked + 1] = table.concat(shown, ", ")
			text, now, best = top.t, top.s, best + top.v
			count[top.m.type] = count[top.m.type] + 1
			left = {}
			for i = 1, #ranked do local m = ranked[i].m; if #left < 18 and ranked[i].v > .05 and m.group ~= top.m.group and count[m.type] < 3 then left[#left + 1] = m end end
		end
		return { mods = picked, after = now, value = best }
	end

	local NODAMAGE = { error = "The engine sees no damage for the main skill, so nothing can be judged for damage. Choose another main skill on Overview, or pick Defence." }
	function cmds.gear(r)
		local calc, b = build.calcsTab:GetMiscCalculator()
		local base, out, t0, complete = pick(b), {}, os.clock(), true
		if r.goal == "damage" and base.Damage <= 0 then return NODAMAGE end
		local all = pieces()
		for at, p in ipairs(all) do
			tick(at - 1, #all, p.name)
			local item, raw = p.item, p.item:BuildRaw()
			local function try(text)
				local ok, s = pcall(function() local it = made(text); return it and pick(calc({ repSlotName = p.name, repItem = it })) end)
				return ok and s or nil
			end
			local e = { slot = p.name, rarity = item.rarity, type = item.type, without = pick(calc({ repSlotName = p.name })), lines = {}, mods = rollable(item) }
			for i, l in ipairs(item.explicitModLines or {}) do
				if not item.CheckModLineVariant or item:CheckModLineVariant(l) then
					local ok, shown = pcall(itemLib.formatModLine, l)
					local copy, after = new("Item"):Item(raw), nil
					if copy.explicitModLines[i] and copy.explicitModLines[i].line == l.line then
						table.remove(copy.explicitModLines, i); copy:BuildModList()
						local good, o = pcall(calc, { repSlotName = p.name, repItem = copy })
						after = good and o and pick(o) or nil
					end
					e.lines[#e.lines + 1] = { text = plain(ok and shown or l.line), mod = modOf(item, l.line), scaled = (item.catalyst and item.catalystQuality or 0) ~= 0 or nil, without = after, unread = l.extra ~= nil and l.extra ~= "" or nil }
				end
			end
			if os.clock() - t0 < (r.budget or 30) then e.target = target(p, e.mods, base, r.goal, try, function(x) tick(at - 1 + x, #all, p.name) end) else e.untested, complete = true, false end
			out[#out + 1] = e
		end
		return { before = base, slots = out, complete = complete, level = build.characterLevel, skill = h.mainSkill(), assumes = h.assumes() }
	end

	-- Every rune that fits a socket, in place of each different one that is there now. One change at a time.
	local function sockets(item) local l = {}; for i = 1, item.itemSocketCount or 0 do l[i] = item.runes[i] or "None" end return l end
	-- These do something else than add their text to the item, such as destroying it, and a number would hide that.
	local function strange(rune) for _, l in ipairs(rune.lines or {}) do l = l:lower(); if l:find("destroys") or l:find("transform") or l:find("upgrades a socketed") or l:find("corrupting") or l:find("crafted modifier") then return true end end return false end
	local function limitOf(name) for _, m in pairs(data.itemMods.Runes[name] or {}) do if m.limit then return m.limit, m.limitId or name end end end
	local function safe(rune, item)
		if not (item.corrupted or item.sanctified or item.mirrored) then return true end
		for _, m in pairs(data.itemMods.Runes[rune.name] or {}) do if m.canSocketInCorruptedSanctified then return true end end
		return false
	end
	function cmds.runes(r)
		local calc, b = build.calcsTab:GetMiscCalculator()
		local tab, base, out, all = build.itemsTab, pick(b), {}, pieces()
		-- How many of each limited rune are worn, counted over the whole character.
		local worn = {}
		for _, p in ipairs(all) do for _, n in ipairs(sockets(p.item)) do local _, id = limitOf(n); if id then worn[id] = (worn[id] or 0) + 1 end end end
		local bonded = false
		for _, n in pairs(build.spec.allocNodes) do for _, m in ipairs(n.modList or {}) do if m.name == "CanUseBonded" then bonded = true end end end
		for piece, p in ipairs(all) do
			local item = p.item
			tick(piece - 1, #all, p.name)
			if (item.itemSocketCount or 0) > 0 then
				local now, raw = sockets(item), item:BuildRaw()
				local function with(list)
					local ok, s = pcall(function()
						local it = new("Item"):Item(raw)
						it.id = item.id
						for i, n in ipairs(list) do it.runes[i] = n end
						it:UpdateRunes(); it:BuildAndParseRaw()
						-- Put in the build itself, because effects of runes on other slots read the item that is really worn.
						tab.items[item.id] = it
						return pick(calc({}))
					end)
					tab.items[item.id] = item
					return ok and s or nil
				end
				local valid, bound, info = {}, {}, {}
				for _, rune in ipairs(tab:GetValidRunesForItem(item)) do
					if rune.isSocketBound then bound[rune.name] = true end
					info[rune.name] = rune
					if rune.name ~= "None" and not rune.isSocketBound and not strange(rune) and (rune.req or 0) <= build.characterLevel and safe(rune, item) then valid[#valid + 1] = rune end
				end
				local e = { slot = p.name, runes = {}, options = {}, corrupted = item.corrupted or nil }
				local seen = {}
				local function text(rune) local l = {}; for _, x in ipairs(rune and rune.lines or {}) do if bonded or not x:match("^Bonded:") then l[#l + 1] = clean(x) end end return l end
				for at, old in ipairs(now) do
					local list = {}; for i, n in ipairs(now) do list[i] = n end
					e.runes[at] = { name = old, bound = bound[old] or nil, lines = text(info[old]) }
					if not seen[old] then
						seen[old] = at
						if old ~= "None" then list[at] = "None"; e.runes[at].without = with(list) end
						local _, oldId = limitOf(old)
						if not bound[old] then for i, rune in ipairs(valid) do
							tick(piece - 1 + (at - 1 + i / #valid) / #now, #all, p.name)
							local max, id = limitOf(rune.name)
							if rune.name ~= old and not (max and (worn[id] or 0) - (oldId == id and 1 or 0) >= max) then
								list[at] = rune.name
								local s = with(list)
								if s then e.options[#e.options + 1] = { name = rune.name, type = rune.type, replaces = old, at = at, level = rune.req, limit = max, lines = text(rune), after = s } end
							end
						end end
					else e.runes[at].without = e.runes[seen[old]].without end
				end
				out[#out + 1] = e
			end
		end
		calc({})
		return { before = base, slots = out, bonded = bonded, skill = h.mainSkill(), assumes = h.assumes() }
	end

	-- Path of Building's own weighted trade search ("Find best"), without its window.
	function cmds.trade(r)
		local slot, worn
		for _, p in ipairs(pieces()) do if p.name == r.slot then slot, worn = p.slot, p.item end end
		if not slot then return { error = "Nothing is worn in that slot, so there is nothing to compare with." } end
		if r.goal == "damage" then local _, b = build.calcsTab:GetMiscCalculator(); if pick(b).Damage <= 0 then return NODAMAGE end end
		-- Without this file Path of Building would try to download it.
		local f = io.open("Data/QueryMods.lua"); if not f then return { error = "The engine has no trade data" } end f:close()
		local open, close, query, problem = rawget(main, "OpenPopup"), rawget(main, "ClosePopup")
		local weights = r.goal == "damage" and { { stat = "FullDPS", weightMult = 1 }, { stat = "TotalEHP", weightMult = .1 } } or r.goal == "defence" and { { stat = "TotalEHP", weightMult = 1 }, { stat = "FullDPS", weightMult = .1 } } or { { stat = "FullDPS", weightMult = 1 }, { stat = "TotalEHP", weightMult = 1 } }
		weights[#weights + 1] = { stat = "EffectiveMovementSpeedMod", weightMult = .5 }
		local gen
		local ok, err = pcall(function()
			main.OpenPopup, main.ClosePopup = function() end, function() end
			gen = new("TradeQueryGenerator"):TradeQueryGenerator({ itemsTab = build.itemsTab, build = build })
			gen.tradeTypeIndex = 1
			gen.requesterCallback = function(_, q, e) query, problem = q, e end
			gen:StartQuery(slot, { statWeights = weights, includeRunes = false, includeCorrupted = false, includeMirrored = false, jewelType = "Any", maxLevel = build.characterLevel })
			local co, t0 = gen.calcContext and gen.calcContext.co, os.clock()
			if not co then problem = "The trade search does not cover this kind of item"; return end
			while coroutine.status(co) ~= "dead" do
				tick(nil, nil, "Weighing every modifier for this slot")
				h.alive()
				local good, why = coroutine.resume(co, gen)
				if not good then error(why, 0) end
				if os.clock() - t0 > 20 then error("The trade search took too long", 0) end
			end
			gen:FinishQuery()
		end)
		main.OpenPopup, main.ClosePopup = open, close
		if not ok or problem or not query then return { error = clean(problem or err or "No search could be made for this slot") } end
		local texts, gains, mods = {}, {}, {}
		for _, k in ipairs({ "Implicit", "Explicit" }) do for _, e in pairs(gen.modData[k] or {}) do texts[e.tradeMod.id] = e.tradeMod.text end end
		for _, e in ipairs(gen.modWeights) do gains[e.tradeModId] = e.meanStatDiff end
		-- The engine also weighs modifiers that only uniques have, and those can never be on what this search finds.
		local can = {}
		for _, m in ipairs(rollable(worn)) do if m.wear then for _, l in ipairs(m.lines) do can[hashed(l)] = true end end end
		for _, x in ipairs(query.stats[1].filters) do if can[hashed(texts[x.id] or ""):gsub(" %(local%)", "")] then mods[#mods + 1] = { id = x.id, text = texts[x.id], weight = x.value.weight, gain = gains[x.id] } end end
		if #mods == 0 then return { error = "No modifier on this kind of item would help this build." } end
		table.sort(mods, function(x, y) return (x.gain or 0) > (y.gain or 0) end)
		-- Path of Building asks for half the worn item's worth. Nearer to it is better, within what a decent and a very good item reach.
		local reach = 0
		for i = 1, math.min(6, #mods) do reach = reach + (mods[i].gain or 0) end
		local min = math.max(1, reach * .25, math.min(query.stats[1].value.min * 1.6, reach * .5))
		return { category = query.filters.type_filters.filters.category.option, min = math.floor(min * 10) / 10, mods = mods, level = build.characterLevel }
	end
end
