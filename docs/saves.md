# 存档与迁移

本分支只保存单人挑战进度和偏好设置。战役进度由 [season-store.js](../src/season-store.js) 读写，正式版使用 `pencilbox.arcade.release`，调试版使用 `pencilbox.arcade.v1`。两者的语言偏好均使用 `pencilbox.language`。本站使用浏览器本地存储，不会自动导入其他站点、离线文件或其他设备的记录。

## 战役进度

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

`ids.stages` 保存已通过的关卡 ID，顺序不影响读取。装备和特性也按稳定 ID 保存，`null` 表示跟随默认选择，`-1` 表示明确不装备。`cupUnlocked` 固定为 `false`，仅用于兼容原有的正式版记录。

[season-progress.js](../src/season-progress.js) 按当前赛程还原已通过关数 `cleared`。关卡增补或重排导致已通关记录出现空缺时，用 `completed` 保存准确的 ID 集合。`stageCleared` 查询已通过的关卡，`nextStage` 返回第一个未通过的关卡。重玩不重复发放奖励，退出战斗后从整备页继续。

## 读写失败时

[save-store.js](../src/save-store.js) 读取时只在内存里迁移。进入备赛、查看关卡、开战都不会改写战役存档。确认修改、首次获胜或确认重置才会尝试保存。

写入前会重新读取并验证目标键。遇到未来版本、无效 JSON、重复或未知关卡 ID、无效进度，保留原始记录，当前窗口使用临时进度。跨章节记录也按不支持的存档处理，避免覆盖其他版本的进度。浏览器拒绝访问存储时也可继续游玩。此时写入返回 `false`，界面提示仅本次保留。关闭或刷新窗口会丢失尚未持久化的修改。

## 首次正式发布前

- [正式版基准样本](../tests/season-samples.json)覆盖新开局、第七关后加点和配装、全关通过。由正式构建配置下的存档模块生成，由[正式版测试](../tests/release-season.test.js)验证回读和写回。格式变化后保留原样本并补充新版样本。
- 在干净的浏览器环境验证样本的读取、继续游戏、写回、刷新和重置。另测禁用存储、损坏记录和高于当前版本的记录，确认原始数据不会被覆盖。
- 把这些样本作为后续版本迁移的测试输入。上线前的临时开发数据没有长期兼容承诺。

## 增加迁移

1. 在对应模块的 `migrations` 数组末尾追加纯转换函数。`migrations[n]` 接收版本 n 的数据字段，返回版本 n+1 的字段。读写层统一处理 `version`，数组长度就是当前版本。
2. 更新该模块的 `encode` 和 `decode`。删除、重命名已发布关卡时，在迁移函数内显式映射旧 ID，并检查升级点、已装备特性、涂装和关卡入口。
3. 在 [存档测试](../tests/save-store.test.js) 增加上一版本样本，确认读取原文保持不变，下一次编辑后写入新版本，重新读取结果一致。执行 `node --test tests/save-store.test.js tests/catalog.test.js tests/release-season.test.js`。

无版本开发档按版本 0 处理。只有通关数的样本会按当前关卡顺序解释，无法从数字恢复历史顺序。稳定关卡 ID 从版本 1 开始保存。
