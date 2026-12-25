-- Which passive points to move: a bounded greedy search with trades, every step measured by the engine.
-- The search is a port of Path of Assistant's passive_respec.py (MIT, see NOTICE.md). It finds a good plan, not a proven best one.
return function(cmds, h)
	local pick, clean, iconName = h.pick, h.clean, h.iconName
	local RES = { "FireResist", "ColdResist", "LightningResist", "ChaosResist" }
	local POOLS = { "SpiritUnreserved", "ManaUnreserved", "LifeUnreserved" }
	-- What a plan may not lower by more than the given percent, because damage and average defence hide it.
	local GUARD = { StunThreshold = 5, AilmentThreshold = 5, EnergyShieldRecharge = 5, AreaOfEffectRadius = 5, ManaRegenRecovery = 5, ManaLeechGainRate = 10, LifeLeechGainRate = 10, LifeRegenRecovery = 10, PhysicalMaximumHitTaken = 3, FireMaximumHitTaken = 3, ColdMaximumHitTaken = 3, LightningMaximumHitTaken = 3, ChaosMaximumHitTaken = 3 }
	local OTHER = -2 -- percent the other number may fall when only one is asked for
	local STOP = {} -- thrown when the time is up

	local function pct(a, b) return a and a > 0 and ((b or 0) / a - 1) * 100 or 0 end
	local function size(t) local n = 0; for _ in pairs(t) do n = n + 1 end return n end
	local function shared(n) return n.type == "Keystone" or n.type == "Socket" or n.containJewelSocket and true or false end
	local function unread(n)
		for i in ipairs(n.sd or {}) do local m = n.mods and n.mods[i]; if not m or not m.list or m.extra or (#m.list == 0 and not m.combined) then return true end end
		return false
	end
	local function odd(n) return n.unlockConstraint or n.variantRequirement or n.type == "Mastery" or n.isMultipleChoice or n.isMultipleChoiceOption or n.isMultipleChoiceVariant or n.isOnlyWeaponSet or #(n.intuitiveLeapLikesAffecting or {}) > 0 end
	local function canAdd(n) return not (n.type == "ClassStart" or n.type == "AscendClassStart" or n.type == "Keystone" or n.ascendancyName or n.isFreeAllocate or n.isGrantedPassive or unread(n) or odd(n)) end

	function cmds.respec(r)
		local spec, goal, limit = build.spec, r.goal, math.max(1, math.min(15, r.points or 5))
		local began, seconds, left = os.clock(), r.seconds or 14, 8000
		local active = build.calcsTab.mainEnv and build.calcsTab.mainEnv.weaponSet or 1
		local granted = build.calcsTab.mainEnv and build.calcsTab.mainEnv.grantedPassives or {}
		local calc, b = build.calcsTab:GetMiscCalculator()
		local base = pick(b)
		if goal ~= "defence" and base.Damage <= 0 then return { error = "The engine sees no damage for the main skill, so nothing can be judged for damage. Choose another main skill on Overview, or pick Defence." } end

		-- What is allocated, and what must stay.
		local have, starts, lock, kept = {}, {}, {}, { quiet = {}, waiting = {}, unread = {} }
		local function note(list, n) local sd = {}; for i, s in ipairs(n.sd or {}) do sd[i] = clean(s) end list[#list + 1] = { id = n.id, name = n.dn, type = n.type, icon = iconName(n), stats = sd } end
		local unlocks = {}
		for _, n in pairs(spec.allocNodes) do
			have[n.id] = n.allocMode or 0
			for _, id in ipairs(n.unlockConstraint and n.unlockConstraint.nodes or {}) do unlocks[id] = true end
			if n.variantRequirement and n.variantRequirement.nodeId then unlocks[n.variantRequirement.nodeId] = true end
		end
		for id in pairs(have) do
			local n = spec.nodes[id]
			local start = n.type == "ClassStart" or n.type == "AscendClassStart"
			if start then starts[id] = true end
			local slot = (n.type == "Socket" or n.containJewelSocket) and build.itemsTab.sockets and build.itemsTab.sockets[id]
			if start or n.ascendancyName or n.type == "Keystone" or n.isFreeAllocate or n.isGrantedPassive or unlocks[id] or odd(n) or (shared(n) and (not slot or (slot.selItemId or 0) ~= 0)) then lock[id] = true
			elseif unread(n) then lock[id] = true; note(kept.unread, n)
			elseif n.sd and #n.sd > 0 then
				local wait = {}
				h.waits(n.modList, wait)
				if #wait > 0 then lock[id] = true; note(kept.waiting, n)
				else
					-- A passive that changes no number at all is not proven useless, so it is only pointed out.
					local o, same = calc({ removeNodes = { [n] = true } }), true
					for k, v in pairs(b) do if type(v) == "number" and v == v and math.abs(v) < math.huge then local w = o[k]; if type(w) ~= "number" or math.abs(w - v) > 1e-6 then same = false; break end end end
					if same and b.Minion and o.Minion then for k, v in pairs(b.Minion) do if type(v) == "number" and v == v and math.abs(v) < math.huge and math.abs((o.Minion[k] or 0) - v) > 1e-6 then same = false; break end end end
					if same then lock[id] = true; note(kept.quiet, n) end
				end
			end
		end

		-- Shared passives need a path of shared ones; one of a weapon set may also use its own set's.
		local function connected(taken)
			local out, modes = {}, { [0] = true }
			for _, m in pairs(taken) do modes[m] = true end
			for m in pairs(modes) do
				local seen, queue, at = {}, {}, 1
				for id in pairs(starts) do if taken[id] then seen[id] = true; queue[#queue + 1] = id end end
				while queue[at] do
					for _, o in ipairs(spec.nodes[queue[at]].linked) do
						if not seen[o.id] and taken[o.id] and (taken[o.id] == 0 or taken[o.id] == m) then seen[o.id] = true; queue[#queue + 1] = o.id end
					end
					at = at + 1
				end
				for id in pairs(seen) do if taken[id] == m or taken[id] == 0 and m == 0 then out[id] = true end end
			end
			return out
		end
		local loose, ok0 = {}, connected(have)
		for id in pairs(have) do if not ok0[id] then loose[id] = true end end -- kept by a jewel or an item, not by a path
		local function whole(taken) local c = connected(taken); for id in pairs(taken) do if not c[id] and not loose[id] then return false end end return true end

		-- A plan is { add = list of { id, mode }, remove = set }.
		local EMPTY = { add = {}, remove = {} }
		local function plus(p, path, mode) local add = {}; for i, a in ipairs(p.add) do add[i] = a end for _, id in ipairs(path) do add[#add + 1] = { id, mode } end return { add = add, remove = p.remove } end
		local function minus(p, ids) local rem = {}; for id in pairs(p.remove) do rem[id] = true end for id in pairs(ids) do rem[id] = true end return { add = p.add, remove = rem } end
		local function key(p)
			if not p.key then
				local a, x = {}, {}
				for i, e in ipairs(p.add) do a[i] = e[1] .. ":" .. e[2] end
				for id in pairs(p.remove) do x[#x + 1] = id end
				table.sort(a); table.sort(x)
				p.key = table.concat(a, ",") .. "|" .. table.concat(x, ",")
			end
			return p.key
		end
		local function taken(p) local t = {}; for id, m in pairs(have) do if not p.remove[id] then t[id] = m end end for _, a in ipairs(p.add) do t[a[1]] = a[2] end return t end

		-- An unallocated passive as it would be when taken. The engine reads the weapon set and the attribute from it.
		local attribute, copies = nil, {}
		local function allocated(id, mode, choice)
			local n = spec.nodes[id]
			local k = id .. ":" .. mode .. ":" .. (n.isAttribute and choice or 0)
			if not copies[k] then
				local c = setmetatable({}, getmetatable(n))
				for x, v in pairs(n) do c[x] = v end
				c.allocMode = shared(n) and 0 or mode
				c.grantedSkills = nil
				local option = n.isAttribute and choice and spec.tree.nodes[id].options[choice]
				if option then
					local t = copyTableSafe(spec.tree.nodes[id], true, true)
					spec:ReplaceNode(t, option); spec.tree:ProcessStats(t)
					c.dn, c.sd, c.mods, c.modKey, c.modList, c.icon = t.dn, t.sd, t.mods, t.modKey, t.modList, t.icon
				end
				copies[k] = c
			end
			return copies[k]
		end
		local tested = 0
		local function run(p, set, choice)
			if os.clock() - began > seconds or left <= 0 then error(STOP) end
			left = left - 1; tested = tested + 1
			-- How much of its time or tries is used up. It often finds the best plan sooner.
			h.tick(math.max((os.clock() - began) / seconds, tested / (tested + left)), 1, ("%d ways tried"):format(tested))
			local add, rem = {}, {}
			for _, a in ipairs(p.add) do add[allocated(a[1], a[2], choice or attribute)] = true end
			for id in pairs(p.remove) do rem[spec.nodes[id]] = true end
			local ok, o = pcall(calc, { addNodes = add, removeNodes = rem, weaponSet = set })
			return ok and o and pick(o) or false
		end
		local known = { [""] = {} }
		local function stats(p, set)
			local k = known[set or ""] or {}; known[set or ""] = k
			if k[key(p)] == nil then k[key(p)] = run(p, set) end
			return k[key(p)] or nil
		end
		known[""][key(EMPTY)] = base

		local function value(s)
			local d, e = pct(base.Damage, s.Damage), pct(base.TotalEHP, s.TotalEHP)
			return goal == "damage" and d + .05 * e or goal == "defence" and e + .05 * d or d + e
		end
		local function allowed(s, from, otherSet, spare)
			from = from or base
			for _, k in ipairs(RES) do if (s[k] or 0) < (from[k] or 0) - 1e-6 then return false end end
			for _, k in ipairs(POOLS) do if (s[k] or 0) < math.min(0, from[k] or 0) - 1e-6 then return false end end
			for _, a in ipairs({ "Str", "Dex", "Int" }) do if (s["Req" .. a] or 0) - (s[a] or 0) > math.max(0, (from["Req" .. a] or 0) - (from[a] or 0)) + 1e-6 then return false end end
			if (s.EffectiveMovementSpeedMod or 0) < (from.EffectiveMovementSpeedMod or 0) - 1e-6 then return false end
			for k, most in pairs(GUARD) do if pct(from[k], s[k]) < -most then return false end end
			local function pool(x) return (x.Life or 0) + (x.EnergyShield or 0) + (x.Ward or 0) end
			if pct(pool(from), pool(s)) < -3 then return false end
			local d, e = pct(from.Damage, s.Damage), pct(from.TotalEHP, s.TotalEHP)
			local dLow = (goal == "defence" or otherSet and goal ~= "both") and OTHER or -.001
			local eLow = (goal == "damage" or otherSet and goal ~= "both") and OTHER or -.001
			-- `spare`: the number asked for may be lower for now, because the freed points are still to be spent.
			return (d >= dLow or spare and goal ~= "defence") and (e >= eLow or spare and goal ~= "damage")
		end
		-- The other weapon sets use the shared passives too.
		local sets, seenSet, setBase = {}, {}, {}
		for _, m in pairs(have) do if m > 0 then seenSet[m] = true end end
		for _, slot in pairs(build.itemsTab.slots) do if slot.weaponSet and (slot.selItemId or 0) ~= 0 and not slot.nodeId then seenSet[slot.weaponSet] = true end end
		for s in pairs(seenSet) do if s ~= active then sets[#sets + 1] = s end end
		local function everywhere(p)
			local s = stats(p)
			if not s or not allowed(s) then return false end
			for _, set in ipairs(sets) do
				setBase[set] = setBase[set] or stats(EMPTY, set)
				local o = stats(p, set)
				if setBase[set] and (not o or not allowed(o, setBase[set], true)) then return false end
			end
			return true
		end

		-- Points of one weapon set stay: what they do for skills used with that set is not measured.
		local accepted, gains, pools = {}, {}, { [0] = true }
		local function best(p, options, least, strict)
			local now, ranked = value(stats(p) or base), {}
			for i, o in ipairs(options) do
				local s = stats(o.plan)
				if s and (not strict or allowed(s)) then local g = value(s) - now; if g >= least then ranked[#ranked + 1] = { v = g / math.max(o.cost, 1), plan = o.plan, i = i } end end
			end
			table.sort(ranked, function(x, y) if x.v ~= y.v then return x.v > y.v end return x.i < y.i end)
			if not strict then return ranked[1] and ranked[1].plan end
			for i = 1, math.min(8, #ranked) do if everywhere(ranked[i].plan) then return ranked[i].plan end end
		end
		-- The shortest way to every passive within reach, in the order to take it.
		local function paths(p, mode, max)
			local t, found, queue, at = taken(p), {}, {}, 1
			for id, m in pairs(t) do local n = spec.nodes[id]; if (m == 0 or m == mode) and not loose[id] and not n.ascendancyName then queue[#queue + 1] = id end end
			table.sort(queue)
			for _, id in ipairs(queue) do found[id] = {} end
			while queue[at] do
				local id = queue[at]; at = at + 1
				if #found[id] < max then
					local l = {}
					for _, o in ipairs(spec.nodes[id].linked) do l[#l + 1] = o end
					table.sort(l, function(x, y) return x.id < y.id end)
					for _, o in ipairs(l) do
						if not found[o.id] and not t[o.id] and not o.alloc and canAdd(o) and not (mode ~= 0 and shared(o)) then
							local path = {}
							for i, x in ipairs(found[id]) do path[i] = x end
							path[#path + 1] = o.id; found[o.id] = path; queue[#queue + 1] = o.id
						end
					end
				end
			end
			local out = {}
			for _, id in ipairs(queue) do if #found[id] > 0 then out[#out + 1] = { id = id, mode = mode, path = found[id] } end end
			return out
		end
		local function gkey(c) return c.id .. ":" .. c.mode end
		local function candidates(p, points)
			local new, old = {}, {}
			for mode, n in pairs(points) do if n > 0 then for _, c in ipairs(paths(p, mode, n)) do
				local node = spec.nodes[c.id]
				if node.sd and #node.sd > 0 and not granted[c.id] and node.type ~= "Socket" then if gains[gkey(c)] then old[#old + 1] = c else new[#new + 1] = c end end
			end end end
			table.sort(new, function(x, y)
				local a, z = spec.nodes[x.id].type == "Notable", spec.nodes[y.id].type == "Notable"
				if a ~= z then return a end
				if #x.path ~= #y.path then return #x.path < #y.path end
				return x.id < y.id
			end)
			table.sort(old, function(x, y) local a, z = gains[gkey(x)] / #x.path, gains[gkey(y)] / #y.path; if a ~= z then return a > z end return x.id < y.id end)
			local out = {}
			for i = 1, math.min(#new, next(gains) and 30 or 350) do out[#out + 1] = new[i] end
			for i = 1, math.min(#old, 70) do out[#out + 1] = old[i] end
			return out
		end
		local function measure(p, list)
			local now, out = value(stats(p) or base), {}
			for i, c in ipairs(list) do
				local o = plus(p, c.path, c.mode)
				local s = stats(o)
				gains[gkey(c)] = s and value(s) - now or -1e9
				out[i] = { plan = o, cost = #c.path }
			end
			return out
		end
		local function any(t) for _, n in pairs(t) do if n > 0 then return true end end return false end
		local function spend(p, points, strict)
			while any(points) do
				local o = best(p, measure(p, candidates(p, points)), .1, strict)
				if not o then return p end
				local mode = o.add[#o.add][2]
				points[mode] = points[mode] - (#o.add - #p.add)
				p = o
				if strict then accepted[#accepted + 1] = p end
			end
			return p
		end
		local function open(p)
			local out = {}
			for m in pairs(pools) do out[m] = 0 end
			for id in pairs(p.remove) do out[have[id]] = out[have[id]] + 1 end
			for _, a in ipairs(p.add) do out[a[2]] = out[a[2]] - 1 end
			return out
		end
		-- Every passive that may go, together with those that lose their connection without it.
		local function branches(p, max)
			local t, seen, out, ids = {}, {}, {}, {}
			for id, m in pairs(have) do if not p.remove[id] then t[id] = m; ids[#ids + 1] = id end end
			table.sort(ids)
			for _, id in ipairs(ids) do
				if not loose[id] and not lock[id] and pools[t[id]] then
					local cut, n = { [id] = true }, 1
					while true do
						local rest, more = {}, false
						for k, m in pairs(t) do if not cut[k] then rest[k] = m end end
						local c = connected(rest)
						for k in pairs(rest) do if not c[k] and not loose[k] then cut[k] = true; n = n + 1; more = true end end
						if not more or n > max then break end
					end
					local fine, name = n <= max, {}
					for k in pairs(cut) do if lock[k] or not pools[t[k]] then fine = false end name[#name + 1] = k end
					table.sort(name); name = table.concat(name, ",")
					if fine and not seen[name] and (#p.add == 0 or whole(taken(minus(p, cut)))) then seen[name] = true; out[#out + 1] = { plan = minus(p, cut), cost = n } end
				end
			end
			return out
		end
		local function free(p)
			while size(p.remove) < limit do
				local list = branches(p, limit - size(p.remove))
				for _, o in ipairs(list) do o.cost = 1 end
				local o = best(p, list, -.001, true)
				if not o then return p end
				p = o; accepted[#accepted + 1] = p
			end
			return p
		end
		local function cheapest(p)
			local out = {}
			while size(p.remove) < limit do
				local now, top, v = value(stats(p) or base), nil, nil
				for _, o in ipairs(branches(p, limit - size(p.remove))) do
					local s = stats(o.plan)
					if s and allowed(s, nil, nil, true) then local x = (value(s) - now) / o.cost; if not v or x > v then v = x; top = o.plan end end
				end
				if not top then break end
				p = top; out[#out + 1] = p
			end
			return out
		end
		local width = 10 -- how many of the best refunds and passives are tried with each other
		local function swaps(p)
			while size(p.remove) < limit do
				local now, weak = value(stats(p) or base), {}
				for i, o in ipairs(branches(p, limit - size(p.remove))) do local s = stats(o.plan); if s then weak[#weak + 1] = { v = (now - value(s)) / o.cost, plan = o.plan, i = i, fine = allowed(s, nil, nil, true) } end end
				-- First those that cost nothing a new passive would have to make good, such as a resistance.
				table.sort(weak, function(x, y) if x.fine ~= y.fine then return x.fine end if x.v ~= y.v then return x.v < y.v end return x.i < y.i end)
				local sources, seen, options = {}, {}, {}
				for i = 1, math.min(width, #weak) do sources[i] = weak[i].plan end
				for _, s in ipairs(cheapest(p)) do sources[#sources + 1] = s end
				for _, s in ipairs(sources) do if not seen[key(s)] then
					seen[key(s)] = true
					local use = {}
					for _, c in ipairs(candidates(s, open(s))) do if whole(taken(plus(p, c.path, c.mode))) then use[#use + 1] = c end end
					measure(p, use)
					table.sort(use, function(x, y) local a, z = gains[gkey(x)] / #x.path, gains[gkey(y)] / #y.path; if a ~= z then return a > z end return x.id < y.id end)
					for i = 1, math.min(width, #use) do options[#options + 1] = { plan = plus(s, use[i].path, use[i].mode), cost = size(s.remove) - size(p.remove) } end
				end end
				local o = best(p, options, .1, true)
				if not o then return p end
				accepted[#accepted + 1] = o
				p = spend(o, open(o), true)
			end
			return p
		end
		-- The order to refund in, from the outside in, so that nothing is cut off on the way.
		local function outward(p)
			local t, rest, out = {}, {}, {}
			for id, m in pairs(have) do t[id] = m end
			for id in pairs(p.remove) do rest[#rest + 1] = id end
			table.sort(rest)
			while #rest > 0 do
				local at = 1
				for i, id in ipairs(rest) do local m = t[id]; t[id] = nil; local fine = whole(t); t[id] = m; if fine then at = i; break end end
				t[rest[at]] = nil; out[#out + 1] = table.remove(rest, at)
			end
			return out
		end
		-- Keep a passive when the point its refund frees is not used for anything.
		local function tidy(p)
			local changed = true
			while changed do
				changed = false
				local o, order = open(p), outward(p)
				for i = #order, 1, -1 do
					local id = order[i]
					if o[have[id]] > 0 then
						local rem = {}; for x in pairs(p.remove) do if x ~= id then rem[x] = true end end
						local k = { add = p.add, remove = rem }
						if whole(taken({ add = {}, remove = rem })) and whole(taken(k)) and everywhere(k) then p = k; changed = true; break end
					end
				end
			end
			return p
		end

		local finals, complete = {}, true
		local ok, err = pcall(function()
			-- Travel passives give one attribute of choice: take the one that helps this build most.
			local near
			for _, c in ipairs(paths(EMPTY, 0, 15)) do if spec.nodes[c.id].isAttribute then near = c; break end end
			if near then
				local top
				for i, o in ipairs(spec.tree.nodes[near.id].options or {}) do if not o.unlockedBy then
					local s = run(plus(EMPTY, { near.id }, 0), nil, i)
					if s and (not top or value(s) > top + 1e-9) then top = value(s); attribute = i end
				end end
			end
			local f = free(EMPTY)
			finals[#finals + 1] = tidy(swaps(spend(f, open(f), true)))
			local list = cheapest(EMPTY)
			for i = math.max(1, #list - 2), #list do
				local p = tidy(spend(list[i], open(list[i]), false))
				if everywhere(p) then finals[#finals + 1] = p end
			end
		end)
		if not ok then if err == STOP then complete = false else error(err, 0) end end
		-- With time to spare, the same search looks at more trades. Running out of time here costs nothing.
		if complete then
			width = 25
			local f = free(EMPTY)
			local fine, why = pcall(function() finals[#finals + 1] = tidy(swaps(spend(f, open(f), true))) end)
			if not fine and why ~= STOP then error(why, 0) end
		end
		for i = #accepted, 1, -1 do finals[#finals + 1] = accepted[i] end
		local ranked = {}
		for i, p in ipairs(finals) do
			-- Refunds alone are not a plan: a freed point that buys nothing only costs gold.
			local s = #p.add > 0 and known[""][key(p)]
			local asked = s and (goal == "damage" and pct(base.Damage, s.Damage) or goal == "defence" and pct(base.TotalEHP, s.TotalEHP) or value(s))
			-- Every refund costs gold, so a point has to earn its place.
			if s and value(s) >= .5 and asked >= .5 then ranked[#ranked + 1] = { p = p, v = value(s) - .2 * size(p.remove), i = i } end
		end
		table.sort(ranked, function(x, y) if math.abs(x.v - y.v) > 1e-3 then return x.v > y.v end local a, z = size(x.p.remove), size(y.p.remove); if a ~= z then return a < z end return x.i < y.i end)
		local out = { before = base, tested = tested, complete = complete, kept = kept, seconds = os.clock() - began, level = build.characterLevel, skill = h.mainSkill(), assumes = h.assumes(), sets = #sets > 0 or nil }

		-- Many small passives share a name, so each one is placed by the closest notable.
		local function near(n)
			if n.type ~= "Normal" then return end
			local seen, queue, at = { [n.id] = true }, { n }, 1
			while queue[at] and at < 400 do
				for _, o in ipairs(queue[at].linked) do if not seen[o.id] and not o.ascendancyName then if o.type == "Notable" then return o.dn end seen[o.id] = true; queue[#queue + 1] = o end end
				at = at + 1
			end
		end
		-- The winner is applied to the build for real and calculated from the start. If that disagrees, the next one is tried.
		local xml = build:SaveDB("code")
		local seen = {}
		for _, x in ipairs(ranked) do
			if size(seen) >= 5 then break end
			h.tick(1, 1, "Checking the best plan on the whole build")
			local p = x.p
			if not seen[key(p)] then
				seen[key(p)] = true
				local rem, add = {}, {}
				for i, id in ipairs(outward(p)) do local n, sd = spec.nodes[id], {}; for j, s in ipairs(n.sd or {}) do sd[j] = clean(s) end; rem[i] = { id = id, name = n.dn, type = n.type, icon = iconName(n), stats = sd, near = near(n), set = have[id] > 0 and have[id] or nil } end
				local t, rest = taken({ add = {}, remove = p.remove }), {}
				for i, a in ipairs(p.add) do rest[i] = a end
				while #rest > 0 do
					local at = 1
					for i, a in ipairs(rest) do t[a[1]] = a[2]; local c = connected(t)[a[1]]; t[a[1]] = nil; if c then at = i; break end end
					local a = table.remove(rest, at); t[a[1]] = a[2]
					local n, sd = allocated(a[1], a[2], attribute), {}
					for j, s in ipairs(n.sd or {}) do sd[j] = clean(s) end
					add[#add + 1] = { id = a[1], name = n.dn, type = n.type, icon = iconName(n), stats = sd, near = near(spec.nodes[a[1]]), set = n.allocMode > 0 and n.allocMode or nil, choice = n.isAttribute or nil }
				end
				local good, after, same = pcall(function()
					for id in pairs(p.remove) do spec.hashOverrides[id] = nil; spec:DeallocSingleNode(spec.nodes[id]) end
					for _, a in ipairs(p.add) do
						local n = spec.nodes[a[1]]
						n.alloc = true; n.allocMode = shared(n) and 0 or a[2]
						if n.isAttribute and attribute then spec:SwitchAttributeNode(n.id, attribute) end
						spec.allocNodes[n.id] = n
					end
					spec:BuildAllDependsAndPaths()
					loadBuildFromXML(build:SaveDB("code"), "central"); runCallback("OnFrame")
					local got, want, equal = build.spec.allocNodes, taken(p), true
					for id in pairs(want) do if not got[id] then equal = false end end
					for id in pairs(got) do if not want[id] then equal = false end end
					return pick(build.calcsTab.mainOutput), equal
				end)
				loadBuildFromXML(xml, "central"); runCallback("OnFrame")
				spec = build.spec
				if good and same and allowed(after) then out.refund, out.take, out.after = rem, add, after; break end
			end
		end
		return out
	end
end
