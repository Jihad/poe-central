-- Boots the unmodified Path of Building (PoE2) engine without its desktop window.
-- Run with the working directory set to engine/pob/src.
local realStdout = io.stdout
function print(...) -- PoB logs with print; keep stdout clean for JSON
	local t = {}
	for i = 1, select("#", ...) do t[i] = tostring((select(i, ...))) end
	io.stderr:write(table.concat(t, "\t"), "\n")
end
package.preload["lua-utf8"] = function()
	return setmetatable({
		next = function(s, i, n) i = (i or 0) + (n or 1); if i >= 1 and i <= #s + 1 then return i end end,
	}, { __index = string })
end
function dofile(path)
	local f = assert(io.open(path, "rb"))
	local s = f:read("*a"); f:close()
	s = s:gsub("^\239\187\191", ""):gsub("^#[^\n]*", "")
	return assert(loadstring(s, "@" .. path))()
end
dofile("HeadlessWrapper.lua")
json = require("dkjson")
function emit(value) realStdout:write(json.encode(value), "\n"); realStdout:flush() end
-- Path of Building lets memory grow fourfold before it cleans up, which is too much for a small server.
collectgarbage("setpause", 120)
