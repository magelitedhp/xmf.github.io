# 经典主机资源

入口：`/#/consoles`，与「游戏厅」并列；两个列表页均可通过页内标签切换。旧入口 `/#/games/retro-console` 自动跳转到经典主机列表。

每张卡带显示封面、名称、介绍和平台标签，点击进入 `/#/consoles/<ROM SHA-256>` 独立游玩页，按“开始游戏 / 继续游戏”启动。返回列表前自动保存，有进度的卡片显示“继续冒险”。播放器内不再展示左侧卡带列表；游戏导入与平台筛选在列表页操作。

将 GBA 游戏放入 `roms/gba/`，将 FC / NES 游戏放入 `roms/nes/`。支持 `.gba`、`.nes`、`.fc`，可建立子目录，文件名即游戏名。开发服务器自动更新目录；静态站点新增文件后需重新构建。FC 文件必须具有 iNES / NES 2.0 文件头；压缩包先解压。构建时校验头部并计算 SHA-256，相同内容只显示一次。

当前用户提供的 `roms/gba/星之卡比 - 镜之迷宫（汉化版）.gba`：16 MiB，AGB KIRBY AM / B8KJ / revision 1，SHA-256 `b3f8d9c1403a6124d537ebe65fb7f2f554c291701d36ae64629c72e1fd15fe16`。这是基于日版的汉化资源，未标记为未经修改的原版。

用户提供的 `roms/gba/魔法元素（汉化版）.gba`：从 `GBA魔法元素 汉化版 [TGB].zip` 原样解出，4 MiB，ELEMIX! / AEKJ / revision 0，SHA-256 `868e18c4ff85d0d4b0256d83f6daf0d236301b407b0deb3dd1024f3ac722f4b9`。标注为 TGB 汉化版，未额外修改 ROM；封面为本机实际运行画面。游戏英文名称与编号见 [GBA 软件目录](https://tk-nz.game.coocan.jp/gamedatabase/software/DB_NTM3_GBA2003.html)，元素玩法参考 [汉化版演示介绍](https://www.bilibili.com/video/BV1dD4y1E7CH/)。

用户提供的 `roms/gba/龙珠 - 大冒险（TGB汉化版 v2.172）.gba`：从 `0243.zip` 原样解出，16 MiB，DRAGONBALLAA / BDVJ / revision 0，SHA-256 `5657fa42a0243ae0c9e7d4d587fc979e5627bc4e0239ad4d52100c0267d14d14`。按原压缩包标注为 TGB 简体汉化版 v2.172，压缩包 CRC-32 `9de68e8a` 与 GBA 文件头校验通过，未额外修改 ROM。封面为第一关实机截图；游戏玩法参考 [GameSpot 介绍](https://www.gamespot.com/articles/dragon-ball-advance-adventure-announced/1100-6105438/)。

用户提供的 `roms/gba/决斗！奥特曼英雄（Advance-010汉化版）.gba`：从 `0184.zip` 原样解出，8,587,488 字节，ULTRAMAN / BU6J / revision 0，SHA-256 `3c7d414d361036661f7ed14cd5f4538e167101cd5b38e49dea5ab884ae9e2d5c`。通过压缩包 CRC-32 `c8c87ea2` 和 GBA 文件头校验，非整数 MiB 大小按原包保留，没有裁剪；主菜单和角色选择为中文，封面来自实际中文主菜单。游戏名称、类型与编号可对照 [GameFAQs 资料](https://gamefaqs.gamespot.com/gba/919684-taiketsu-ultra-hero/data)。

对照用户提供的 `0068.zip`（DD 汉化版），两份基于同一款《Taiketsu! Ultra Hero》，在已检查的启动、菜单、角色选择和单人战斗流程中未发现玩法或功能差异；DD 版角色名称为中文、主菜单仍有日文。按用户要求仅保留中文菜单更完整的 Advance-010 版，DD 卡带、元数据和封面不随项目发布。此比较不代表两份补丁的全部文本、隐藏内容和修复项完全一致。

网页的“导入游戏”保存在 IndexedDB，不能直接写入项目源码目录。移除本机卡带保留进度；重新导入相同 ROM 即可继续。GBA / FC 以外的核心尚未接入。

## 封面和介绍

项目卡带可添加同名 `.json`，例如 `roms/gba/游戏.gba` 对应 `roms/gba/游戏.json`：

```json
{
  "title": "游戏名称",
  "enName": "English Title",
  "summary": "列表卡片简介。",
  "description": "进入游戏后显示的详细介绍。",
  "cover": "../../covers/example.png",
  "tags": ["GBA", "动作冒险"]
}
```

封面路径相对 JSON 所在目录，需位于 `public/` 内，支持 PNG、JPEG、WebP、SVG；建议 3:2 比例。缺省名称使用 ROM 文件名，缺省封面与简介使用主机通用样式。本机导入的未知卡带同样使用通用封面和说明。当前卡比封面为本机运行截取的游戏画面。

## 操作与进度

- 默认方向键移动，X / Z 对应 A / B，A / S 对应 GBA L / R，Enter / 右 Shift 对应 Start / Select。
- P 暂停，F6 保存，F 网页全屏。键盘设置按 GBA / FC 分开保存；可重绑游戏按键和快捷键，重复绑定会提示。Esc 取消绑定或退出网页全屏。
- 网页全屏覆盖页面；系统全屏调用浏览器 Fullscreen API，不支持时退回网页全屏。像素画面保持原比例，触屏支持多指同时按键。
- 每 15 秒以及暂停、切换卡带、站内离开时保存。关页显示浏览器离开提示；强制关闭可能损失最近 15 秒。返回后台会暂停。清理站点数据会删除进度；建议定期导出。
- `.yumosave` 包含即时状态、卡带 SRAM、ROM SHA-256、核心/封装版本与数据校验和，不含 ROM。跨设备必须使用同一 ROM 与封装版本。导入成功后保留导入前备份，可以恢复。格式错误、损坏、不同游戏/版本的文件不会覆盖当前进度。
- 多标签通过 IndexedDB 原子 revision 校验阻止旧进度覆盖新进度；冲突或存储失败停止自动保存并明确提示。失败时仍可导出最近成功保存的进度。
- 实体手柄待加入；当前仅单人键盘与触屏。不包含联机或模拟器之间通用的原始 `.sav` 导入。

## 模拟器与维护

EmulatorJS **4.2.3**，mGBA 与 FCEUmm 4.2.3 的非线程 modern / legacy WASM。运行文件均在 `vendor/emulatorjs-4.2.3`；播放器 CSP 禁止连接外部 CDN。无需第三方服务或运行时安装。网页本身仍需 HTTP(S) 服务器；首次访问需要加载本站文件，并非安装后的离线 PWA。

`npm run game:retro:vendor` 使用固定 npm tarball SHA-1 校验重建 vendor，缓存位于 `.tmp-retro-packages/`。原始 JS 在 vendor 的 `data/src`，压缩输出用 esbuild 生成。适配只写在 `player.js`，禁用重复输入、实体手柄轮询、更新检查、内置存档界面和独立 SRAM 数据库，由父页面统一保存。iframe 销毁即可释放旧核心与音频；消息校验来源窗口、origin 和随机会话 token。

EmulatorJS 为 GPL-3.0，全文见 [LICENSE](vendor/emulatorjs-4.2.3/LICENSE)。项目与源码：[EmulatorJS](https://github.com/EmulatorJS/EmulatorJS/tree/v4.2.3)、[核心构建](https://github.com/EmulatorJS/build)、[mGBA](https://github.com/EmulatorJS/mgba)、[FCEUmm](https://github.com/EmulatorJS/libretro-fceumm)。核心包内包含对应 `license.txt`、`core.json` 和 `build.json`，随核心 `.data` 一起保留；已将 [mGBA 许可证](vendor/emulatorjs-4.2.3/licenses/mgba.txt) 与 [FCEUmm 许可证](vendor/emulatorjs-4.2.3/licenses/fceumm.txt) 单独列出。核心内部构建版本均为 2.0.2，最低 EmulatorJS 4.2.2。

## 验证

`npm run build` 做类型检查及静态站构建；`npm run game:retro:test` 测试进度封装、错误输入、真实 ROM 头部、键位冲突与 IndexedDB 并发。

`scripts/retro/smoke.mjs` 是生产构建的实际 Chrome 验收。启动 `npm run preview -- --host 127.0.0.1 --port 4173` 后运行 `node scripts/retro/smoke.mjs`，可通过 `RETRO_QA_URL` 和 `CHROME_PATH` 调整地址及 Chrome 路径。测试依赖位于 `.tmp-retro-packages/playwright/package`（`playwright-core@1.58.2` 的 npm tarball 解压内容）；不会成为网站运行时依赖。测试生成的存档、截图和报告只存入 `.tmp-retro-qa/`，不加入正式卡带库。

FC 验证使用 `scripts/retro/nes-fixture.mjs` 生成的原创最小 NROM 程序，通过按键改变 RAM 计数与颜色，再验证导入后计数精确恢复。它仅为核心验收样本。卡比验证启动、选档、进入关卡、移动跳跃、即时状态导入导出与刷新续玩；未执行完整游戏通关。移动端为 Chrome 触屏仿真，尚未覆盖所有手机及 iOS Safari 真机。

2026-12-07《魔法元素》验收：mGBA 启动、中文菜单与剧情、城镇移动及施法、默认策略下音频运行、进度导出字节一致、导入原场景、恢复导入前备份、返回列表与刷新续玩通过；网页全屏和 390px 详情布局检查通过。未执行完整游戏通关。

2026-12-07《龙珠·大冒险》验收：mGBA 启动、中文菜单与建档、故事模式、第一关移动/跳跃/攻击、默认音频策略、即时状态与 512 字节卡带存档导出、导入原场景及导入前备份恢复、返回列表与刷新续玩通过；网页全屏和 390px 详情布局检查通过。未执行完整通关或双人通信测试。

2026-12-07《决斗！奥特曼英雄》验收：Advance-010 版启动、进入单人对战、移动和拳脚输入、导出字节一致、导入恢复、导入前备份与刷新续玩通过。DD 版在对照期间通过相同基本流程，其存档导入 Advance-010 版被拒绝，当前运行状态未改变；按用户要求已从发布资源中移除。Advance-010 版默认音频、网页全屏和 390px 布局检查通过；未执行完整通关、全角色解锁或通信联机测试。

2026-12-07 验证：生产构建通过，仓库 77 项测试通过；Chrome 验收覆盖 GBA / FC 运行与状态恢复、错误 ROM 拒绝、导入前备份、键盘绑定持久化、网页 / 系统全屏、并发写入冲突、844×390 横屏触屏输入及 390×844 竖屏布局。无页面运行错误，无外部网络请求；另以浏览器默认自动播放策略验证音频上下文正常运行。

入口改版后复验：生产构建与 6 项经典主机测试通过；Chrome 验收覆盖并列标签、卡片封面与介绍、平台筛选、旧入口跳转、独立游玩页、返回列表续玩，以及上述 GBA / FC 进度、按键、全屏和触屏流程。默认自动播放策略下音频正常，390px 首次打开游戏厅导航无横向溢出，手机启动按钮完整可见；卡比详情在 320、390、600、768、1440px 检查通过。
