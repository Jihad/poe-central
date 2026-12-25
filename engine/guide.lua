-- Turns the ids in one of the game's .build guide files into names, and says what this character already has.
return function(cmds, h)
	local clean, iconName = h.clean, h.iconName
	function cmds.guide(r)
		local spec, byId, out = build.spec, {}, { passives = {}, gems = {} }
		for id, n in pairs(spec.tree.nodes) do if n.stringId then byId[n.stringId] = id end end
		for _, sid in ipairs(r.passives or {}) do
			local n = byId[sid] and spec.nodes[byId[sid]]
			if n then
				local sd = {}
				for i, s in ipairs(n.sd or {}) do sd[i] = clean(s) end
				out.passives[sid] = { id = n.id, name = n.dn, type = n.type, icon = iconName(n), stats = sd, ascendancy = n.ascendancyName, have = n.alloc or false, dist = not n.alloc and n.pathDist and n.pathDist < 1000 and n.pathDist or nil }
			end
		end
		-- Guide files write the same gem with /Gem/ or /Gems/, so only the last part counts.
		local gems = {}
		for _, g in pairs(build.data.gems) do local k = (g.gameId or ""):match("([^/]+)$"); if k and (not gems[k] or not g.variantId or g.variantId == k) then gems[k] = g end end
		for _, id in ipairs(r.gems or {}) do
			local g = gems[tostring(id):match("([^/]+)$") or ""]
			if g then out.gems[id] = { name = g.name, support = g.grantedEffect and g.grantedEffect.support or false, family = g.gemFamily, tier = g.Tier } end
		end
		-- Every modifier an item can roll, so that a line of a guide is only judged when the game knows it.
		local seen, vocabulary = {}, {}
		for _, list in pairs(build.data.itemMods) do for _, mod in pairs(type(list) == "table" and list or {}) do
			if type(mod) == "table" and (mod.type == "Prefix" or mod.type == "Suffix") then for _, l in ipairs(mod) do
				local t = clean(l):gsub("%b()", "#"):gsub("[%d%.]+", "#")
				if not seen[t] then seen[t] = true; vocabulary[#vocabulary + 1] = t end
			end end
		end end
		table.sort(vocabulary)
		out.vocabulary = vocabulary
		out.ascendancy = r.ascendancy and spec.tree.internalAscendNameMap and spec.tree.internalAscendNameMap[r.ascendancy] and spec.tree.internalAscendNameMap[r.ascendancy].ascendClass and spec.tree.internalAscendNameMap[r.ascendancy].ascendClass.name or nil
		return out
	end
end
