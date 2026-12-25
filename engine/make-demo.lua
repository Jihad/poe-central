-- Builds the sample Shadow used when no real character has been imported yet.
local here = os.getenv("ENGINE_DIR")
assert(loadfile(here .. "/boot.lua"))()
newBuild()
local DEMO_SKILL = "Viper Strike 15/0 1\nRapid Attacks I 1/0 1\nEscalating Poison 1/0 1"
build.characterLevel = 72; build.characterLevelAutoMode = false
for id, c in pairs(build.latestTree.classes) do if c.name == "Shadow" then build.spec:SelectClass(id) end end
build.spec:SelectAscendClass(2)
local function item(raw) build.itemsTab:CreateDisplayItemFromRaw(raw); build.itemsTab:AddDisplayItem(); runCallback("OnFrame") end
for _, raw in ipairs(DEMO_ITEMS or assert(loadfile(here .. "/demo-items.lua"))()) do item(raw) end
for _, s in ipairs({ DEMO_SKILL, "Shroud 13/0 1" }) do build.skillsTab:PasteSocketGroup(s); runCallback("OnFrame") end
build.mainSocketGroup = 1
for i, g in ipairs(build.skillsTab.socketGroupList) do if g.gemList[1] and g.gemList[1].nameSpec == "Viper Strike" then build.mainSocketGroup = i end end
build.configTab:BuildModList(); build.buildFlag = true; runCallback("OnFrame")
-- Spend points the way a player might: damage first, a little defence.
local function spend(points, asc)
	while points > 0 do
		local calc, base = build.calcsTab:GetMiscCalculator()
		local best, bestScore
		for _, n in pairs(build.spec.nodes) do
			if not n.alloc and n.path and n.pathDist <= math.min(points, 6) and (n.ascendancyName ~= nil) == asc and n.type == "Notable" and not n.isMultipleChoiceOption then
				if not asc or n.ascendancyName == build.spec.curAscendClassName then
					local add = {}; for _, p in pairs(n.path) do add[p] = true end
					local o = calc({ addNodes = add })
					local d = ((o.CombinedDPS or 0) / math.max(base.CombinedDPS or 1, 1) - 1) + 0.6 * ((o.TotalEHP or 0) / base.TotalEHP - 1)
					local score = d / n.pathDist
					if score == score and (not bestScore or score > bestScore or (score == bestScore and n.id < best.id)) then best, bestScore = n, score end
				end
			end
		end
		if not best then break end
		points = points - best.pathDist
		build.spec:AllocNode(best); build.buildFlag = true; runCallback("OnFrame")
	end
end
spend(68, false)
spend(4, true)
io.stdout:write(build:SaveDB("code"))
