/**
 * dsh-obsidian-prism — 宿主半（Host half）。
 *
 * P0 只有空 apply：外观全部在浏览器侧。P3 起这里承担数据桥——
 * ctx.get("costMeter") 取宿主侧成本/配额，经投影或 webServer 路由下发。
 */
export function apply() {}
