# 镜之大迷宫前端移植开发状态

当前处于工程基础阶段，尚未注册到正式游戏厅，没有可玩的游戏界面。完整范围见 [MIGRATE.md](../../../../../source/kirby-amazing-mirror/MIGRATE.md)，资源阻塞见 [核实记录](../../../../../source/kirby-amazing-mirror/analysis/open-questions.md)。

手柄接入按用户要求延期。当前代码不调用 Gamepad API，不展示已支持手柄。

## 现有模块

| 模块 | 已实现 | 边界 |
| --- | --- | --- |
| `engine/input.ts` | 来源隔离的键盘／多指按键、按下／保持／释放、失焦清理与监听解绑 | 尚未接入真实游戏 UI，未进行真机触屏验收 |
| `engine/clock.ts` | 固定逻辑步长、刷新率解耦、后台间隔暂停、错误停止 | 时间参数由未来参考版本提供，未宣称原版参数已测得 |
| `engine/session.ts` | 加载／游玩／暂停／结束／退出的宿主状态、异步取消、渲染释放 | `GameWorld` 仍需真实游戏实现；终局信号必须在结局与制作人员流程结束后发出 |
| `engine/storage.ts` | 独立存档槽、版本隔离、损坏检测、备份、导入导出、并发锁与修订检查 | 具体进度字段需由完整内容清单的 `SaveCodec` 验证；没有原版存档解析器 |

`SaveStore` 的浏览器实例应传入 `browserSaveLock`；没有 Web Locks 时明确报告不可持久化，不冒充安全保存。当前的校验摘要用于检测意外损坏，不是防篡改签名。更高版本存档迁移、自动内存回退、损坏主档的恢复 UI 和设置菜单仍待实现。

## 验证

```text
npm run game:kirby:test
npm run game:kirby:validate
npm run build
```

`game:kirby:test` 检查输入、时钟、异步生命周期、存档和内容校验器。测试中的小型世界是宿主生命周期夹具，不是游戏关卡。

`game:kirby:validate` 检查当前资源与清单准备程度，数据尚未齐全时应返回非零退出码。它不接入站点全局构建，避免阻塞已有游戏。即使未来通过，也仍需原版一致性和实际通关验收。

当前没有运行浏览器、真机或实际游戏通关测试，不能把基础测试结果填写成 G2 至 G7 完成。

2026-12-07：站点构建通过，全量 71 项自动测试通过（本模块 17 项）；内容准备校验仍因数据缺失失败。详见 [验证记录](../../../../../target/kirby-amazing-mirror/analysis/acceptance.md)。
