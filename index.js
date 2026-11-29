/**
 * dsh-obsidian-prism — 宿主半（Host half）。
 *
 * 故意留空：外观、主题注册与数据读取都在浏览器侧（client.js）。
 * 上下文与成本走客户端公开面（sessions 投影 / remote.costMeter），
 * 不新增 webServer 路由，也不碰宿主生命周期。
 */
export function apply() {}
