# 存档与迁移

战役、本机编队、双人和人机配装各有自己的 localStorage 键。记录内的整数 `version` 决定如何解析，各类存档独立升级。

| 内容 | 存储键 | 读写入口 |
| --- | --- | --- |
| 正式版课间挑战赛 | `pencilbox.arcade.release` | [season-store.js](../src/season-store.js) |
| 调试版两章战役 | `pencilbox.arcade.v1` | [season-store.js](../src/season-store.js) |
| 本机编队 | `pencilbox.local-room.v1` | [local-room.js](../src/local-room.js) |
| 人机、同屏双人配装 | `pencilbox.lineup.v1.solo`、`pencilbox.lineup.v1.duo` | [loadouts.js](../src/loadouts.js) |

## 战役进度

正式版和调试版分开保存闯关进度。正式版首次使用新键时从第一关开始，不导入开发档，也不删除原记录。正式版的 `ids.stages` 仅包含课间挑战赛的关卡，`cupUnlocked` 始终为 `false`。下文涉及世界赛的内容只适用于调试版。本机编队和自由配装在相同存储环境下仍可共用。

第一关已通关、升级点已用于耐久的记录如下。

```json
{
  "version": 1,
  "ids": {
    "campaign": "recess",
    "stages": ["dock"],
    "hull": "star",
    "ammo": "cube",
    "trait": -1,
    "skin": null
  },
  "levels": [1, 0, 0, 0],
  "cupUnlocked": false
}
```

`ids.stages` 是两个章节已通关的关卡 ID，顺序不影响读取。装备和特性也按稳定 ID 保存，`null` 表示使用默认值，`-1` 表示明确不装备。世界赛选舰、队友和特性保存在可选字段 `ids.cup`。存档只保存进度与配置，重开会重新创建战斗状态。

[season-progress.js](../src/season-progress.js) 按当前赛程还原两章计数。新增或重排关卡后，已通关关卡可以重打，每章第一个未通过的关卡可以获得奖励。解锁的选手取自实际战胜过的对手。比如第一章第 4 关插入新对手，已经通过原版第一章的玩家仍能进世界赛，也可以回第一章补打新对手。新关的升级点只在首次获胜时发放。

界面和结算分别通过 `stageCleared`、`nextStage`、`cupUnlocked` 查询状态。`cleared` 与 `international` 只表示各章通过的关数。已有通关记录间出现空缺时，运行中的 `completed` 数组保留准确的 ID 集合。

## 读写失败时

[save-store.js](../src/save-store.js) 读取时只在内存里迁移。进入备赛、查看关卡、开战都不会改写战役存档。确认修改、首次获胜或确认重置才会尝试保存。

写入前会重新读取并验证目标键。遇到未来版本、无效 JSON、重复或未知关卡 ID、无效进度，保留原始记录，当前窗口使用临时进度。若只有世界赛编队损坏，则本次保留进度并使用默认编队。浏览器拒绝访问存储时也可继续游玩。此时写入返回 `false`，界面提示仅本次保留。关闭或刷新窗口会丢失尚未持久化的修改。

## 首次正式发布前

- 确认准备发布的各类存档版本与键名，保留由正式构建生成的匿名样本。至少覆盖新开局、两章交界、世界赛编队、已分配升级点和本地配装。
- 在干净的浏览器环境验证样本的读取、继续游戏、写回、刷新和重置。另测禁用存储、损坏记录和高于当前版本的记录，确认原始数据不会被覆盖。
- 把这些样本作为后续版本迁移的测试输入。上线前的临时开发数据没有长期兼容承诺。

## 增加迁移

1. 在对应模块的 `migrations` 数组末尾追加纯转换函数。`migrations[n]` 接收版本 n 的数据字段，返回版本 n+1 的字段。读写层统一处理 `version`，数组长度就是当前版本。
2. 更新该模块的 `encode` 和 `decode`。删除、重命名已发布关卡时，在迁移函数内显式映射旧 ID，并检查升级点、已装备特性、世界赛队友和章节入口。
3. 在 [存档测试](../tests/save-store.test.js) 增加上一版本样本，确认读取原文保持不变，下一次编辑后写入新版本，重新读取结果一致。执行 `node --test tests/save-store.test.js tests/catalog.test.js tests/international.test.js tests/loadouts.test.js tests/local-room.test.js`。

无版本开发档按版本 0 处理。只有通关数的样本会按当前关卡顺序解释，无法从数字恢复历史顺序。稳定关卡 ID 从版本 1 开始保存。
