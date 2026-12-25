-- Extracts the reference library (gems, ascendancies, keywords, uniques, bases) from PoB's game data.
local here = os.getenv("ENGINE_DIR")
assert(loadfile(here .. "/boot.lua"))()
newBuild()
local function clean(s) return (tostring(s or ""):gsub("\r", ""):gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "")) end
local out = { gems = {}, ascendancies = {}, keywords = {}, uniques = {}, bases = {} }
for id, g in pairs(data.gems) do
	if not (data.skills[g.grantedEffectId] and (data.skills[g.grantedEffectId].hidden or data.skills[g.grantedEffectId].legacy)) then
	local ge = data.skills[g.grantedEffectId]
	local tags = {}
	for t, v in pairs(g.tags or {}) do if v then tags[#tags + 1] = t end end
	table.sort(tags)
	out.gems[#out.gems + 1] = {
		id = id, name = g.name, type = g.gemType, tagString = g.tagString, tags = tags, tier = g.Tier,
		weapon = g.weaponRequirements, str = g.reqStr, dex = g.reqDex, int = g.reqInt,
		support = ge and ge.support or false, description = clean(ge and ge.description),
		family = g.gemFamily, lineage = ge and ge.isLineage or false,
	}
	end
end
for classId, class in pairs(build.latestTree.classes) do
	for i, a in pairs(class.classes) do
		if i ~= 0 then
			build.spec:SelectClass(classId); build.spec:SelectAscendClass(i)
			local nodes = {}
			for nid, n in pairs(build.spec.nodes) do
				if n.ascendancyName == a.name and n.sd and #n.sd > 0 then
					local sd = {}
					for k, s in ipairs(n.sd) do sd[k] = clean(s) end
					nodes[#nodes + 1] = { id = nid, name = n.dn, type = n.type, stats = sd, icon = n.icon and n.icon:match("([^/]+)%.%w+$") }
				end
			end
			table.sort(nodes, function(x, y) return x.name < y.name end)
			out.ascendancies[#out.ascendancies + 1] = { class = class.name, name = a.name, nodes = nodes }
		end
	end
end
for id, k in pairs(LoadModule("Data/KeywordPopups")) do
	if k.name ~= "" and k.description ~= "" then out.keywords[#out.keywords + 1] = { id = id, name = k.name, description = clean(k.description) } end
end
for kind, list in pairs(data.uniques) do
	if type(list) == "table" then
		for _, raw in pairs(list) do
			if type(raw) == "string" then out.uniques[#out.uniques + 1] = { kind = kind, raw = clean(raw) } end
		end
	end
end
for name, b in pairs(data.itemBases) do
	out.bases[#out.bases + 1] = { name = b.name or name, type = b.type, subType = b.subType, level = b.req and b.req.level, hidden = b.hidden, implicit = b.implicit and clean(b.implicit) }
end
emit(out)
