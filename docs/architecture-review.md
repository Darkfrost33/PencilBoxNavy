# 架构与扩展指南

## 正式版与调试版

本分支只有课间挑战赛 12 关。主菜单的「开战」进入 [clubhouse](../src/club.js)。教学、重玩、配装和结算共用同一赛程。通过最后一关后可以回整备页，也可以查看通关纪念画。

[构建入口](../scripts/build.mjs) 先校验内容，再由 [gameEdition](../scripts/edition.mjs) 注入 `import.meta.release` 和双语表。调试版额外提供跳关、试射和预览，存档与正式版隔离。[打包脚本](../scripts/package-toy.mjs) 与单文件版共用本次构建的模板和脚本。Toy 要求解压后的入口小于 1 MB，因此 ZIP 根目录的 `index.html` 相对引用同包的 `game.js` 和 WebP 图片。`build/toy/` 保存相同文件供本地预览。

角色、赛程、船型、地图和双语文案通过数据表配置。新增技能机制、船型、模型结构或胜负规则时，按下面的分工修改代码。

## 一次射击经过哪些模块

1. [main.js](../src/main.js) 组装菜单、输入、画面和存档。每次开局或重开都由 [startMatch](../src/matches.js) 创建新状态，再交给新的 [BattleSession](../src/runtime/battle-session.js)。本局的撤销历史、计时、电脑行动、弹体和战绩随会话一起丢弃。
2. [controls.js](../src/controls.js) 把拖动换算成动作。[core/actions.js](../src/core/actions.js) 的 `propose` 计算预览、消耗和阻挡原因，确认后由会话提交。[core/turns.js](../src/core/turns.js) 的 `evades` 和 `inSupply` 同时用于预览与开炮结算。移动距离按本回合起点和终点计算。
3. [ui/input.js](../src/ui/input.js) 负责键鼠和触控，[runtime/computer.js](../src/runtime/computer.js) 负责电脑的行动顺序。[tactics.js](../src/tactics.js) 选择机动与目标，[core/aim.js](../src/core/aim.js) 计算初速、蓄力和误差。首关 `dock` 的 `aimError` 是 1.55。按教学出港超过 [combat.json](../data/combat.json) 中的 2 个单位后，误差倍率为 1.55 × 1.4 = 2.17。落点还取决于随机输入和碰撞。
4. [浏览器时钟](../src/runtime/game-loop.js) 调用 `session.update(dt)`，时间单位为秒。一次射击从 `aim` 经 `charge`、`snap` 进入 `flight`。[physics.js](../src/physics.js) 推进弹体，[bodies.js](../src/physics/bodies.js) 创建刚体，[contacts.js](../src/physics/contacts.js) 计算接触结果。[core/combat.js](../src/core/combat.js) 应用伤害与技能，随后 `finishShot` 决定追击、换手或 `over`。
5. [ui/battle-view.js](../src/ui/battle-view.js) 接收会话事件，更新 HUD 和[音画反馈](../src/ui/shot-feedback.js)。[scene.js](../src/scene.js) 读取画面状态，并将模型、桌面和特效绘制交给 [rendering](../src/rendering/)。移动插值和沿途视野采样由 [runtime/movement.js](../src/runtime/movement.js) 分开处理，重复绘制不会改变已探区域。
6. 终局时 [season.js](../src/season.js) 判定是否获奖，入口决定是否保存，再由 [ui/results.js](../src/ui/results.js) 展示结果。调试试射和跳关使用临时进度。

### 领域的时序

1. **松手开炮。** [领域规则](../src/core/domain.js)中的 `domainShot` 只查询目标。混战时先看发射方向，再用预计落点区分同方向的船。电脑沿用已选定的可见目标。会话确认开炮后，`commitDomainShot` 将必中目标记入 `g.domain`，并扣除一次 `domainShots`。取消蓄力、预览和迷雾中没有可见目标的射击都不扣次数。
2. **预演与实射。** [发射入口](../src/physics.js)用相同种子预演完整弹道。必中生效时，原本就能直击的炮弹保持原轨迹，也占用一次必中。只有原本无法直击时，[弹道引导](../src/physics/guidance.js)才在主弹首次接触前约 0.1 秒接管飞行，越过桌缝时以桌面高度为准。它把主弹原落点换算到目标船的局部坐标，按本炮种子在邻近的侧壁或双子号中隔板上选点，避开直尺。特写预演与实射共用同一转折点和目标点。[星环与拖尾](../src/rendering/guidance-effects.js)按模拟时间读取已经飞过的轨迹，主弹首次命中后淡出。
3. **命中结算。** [伤害结算](../src/core/combat.js)先清除沉船的领域。`chargeDomain` 收回最后一次必中用完的领域，再按整炮伤害加能量。弹跳和散射每炮只加一次发射基础值。若 `ended(g)` 已判定胜负，末炮照常累计能量，最高 100 点，跳过展开与对抗。战斗继续时，能量满 100 点就归零，若有敌船的领域仍生效，展开者和所有这些敌船的领域及剩余次数立即清零。敌船重新积攒的能量和友军领域不受影响。
4. **持续时间。** 没有敌方领域时，展开者获得两次必中，`domainUntil` 设为当前轮次加二。双炮的第二炮可直接使用第一炮刚展开的领域。[换手](../src/core/turns.js)时只在该船打完本回合最后一门可用炮后检查到期。即使还有剩余次数，第二个完整回合结束也会清除领域。

[演出时序](../src/domain-timing.js)读取结算时保存在 `flight.expansion.participants` 的席位。展开者排在末尾，多人参与表示对抗。即使领域已经抵消，[画面](../src/rendering/domain-effects.js)仍能按参与者重现对抗，同时遵守迷雾可见性。预演确认会击落直尺时，黑闪在实弹接触直尺时触发，双尺船掉一把尺也适用。伤害和断尺仍等实际物理结算，普通擦碰和书签救回的直尺不触发黑闪。

最后一次必中结算或领域到期时，会话在 `flight.domainEnd` 记录消散的船和时间。到期判断与换手共用 `handoffPlan`，只在最后一门可用炮结算时触发。消散沿用命中后的等待时间，不延长回合。对撞、重新展开和沉船清除领域时不重复播放。

### 在 Node 中跑一炮

在仓库根目录执行 `node --input-type=module` 并从标准输入传入下列脚本。这里跳过移动动画，使用固定随机数，预期得到 `over { shots: 1, hits: 1 }`。更多场景见[单局测试](../tests/battle-session.test.js)。

```js
import { active, propose } from './src/game.js'
import { startMatch } from './src/matches.js'
import { rookie } from './src/season.js'
import { BattleSession } from './src/runtime/battle-session.js'

const g = startMatch({ kind: 'campaign', stage: 'dock' }, rookie())
const battle = new BattleSession(g, { random: () => 0.5, reduced: true })
battle.apply(propose(g, 'move', { dz: -active(g).z }))
battle.startCharge()
battle.shoot(0.65)
for (let i = 0; i < 600 && g.phase !== 'over'; i++) battle.update(1 / 60)
console.log(g.phase, battle.stats[0])
```

### 改界面和样式

[src/styles/index.css](../src/styles/index.css) 是唯一样式入口。通用变量和基础控件放在 [base.css](../src/styles/base.css)。修改操作栏时直接编辑 [controls.css](../src/styles/controls.css)，标牌、蓄力、瞄准镜分别维护在对应组件中。桌面、窄屏、横屏和交互状态都留在所属组件内。替换设计时同步删除旧选择器、旧标记和引用，避免用后加载的版本文件覆盖旧方案。

[样式测试](../tests/styles.browser.mjs) 核对组件是否各导入一次，并用浏览器检查相同条件下的重复选择器。它也会核对地图 SVG 的码头尺寸和位置，避免再次受到战斗操作栏样式影响。布局与触控另由[菜单测试](../tests/layout.browser.mjs)和[战斗测试](../tests/battle-layout.browser.mjs)验证。

## 内容从哪里进入游戏

构建时 [check-content.mjs](../scripts/check-content.mjs) 调用正式的开局逻辑，解析引用、校验数值和技能、检查关卡可用船型与出生位置。运行时由 [catalog.js](../src/catalog.js) 将 ID 解析为内部槽位。新增逻辑应引用内容 ID 或能力字段，避免拿显示名、图集坐标或数组位置判断玩法。

| 需求 | 编辑入口 | 能复用的部分与边界 |
| --- | --- | --- |
| 学生、国家、组别、技能、头像、涂装 | [roster.json](../data/roster.json) | 角色可以共用特性、涂装或改用独立头像。国家和组别是元数据，队伍由比赛指定 |
| 船体、炮位、解锁 | [fleet.json](../data/fleet.json) | 可复用现有四种造型。新结构需同时适配模型、尺子支点、碰撞和航行表现 |
| 炮弹与技能 | [roster.json](../data/roster.json)、[combat.json](../data/combat.json) | 可调速度、质量、伤害、散射、配色和共用数值。新行为需实现事件处理或物理规则 |
| 地图与关卡 | [maps.json](../data/maps.json)、[campaign.json](../data/campaign.json) | 复用场景零件、地形、风力和关卡覆盖。新零件须兼顾预览、寻路和碰撞 |
| 阵位及配色 | [formations.json](../data/formations.json)、[palettes.json](../data/palettes.json) | 2 至 4 艘船的出生位置、朝向与配色。席位 0 为玩家，其他席位由电脑控制 |
| 主菜单 | [index.html](../src/index.html)、[home.css](../src/styles/home.css)、[封面素材](../assets/cover-prompt.md) | `picture` 根据屏幕宽高比选择横版或方版分镜。标题和「开战」居中，语言和声音开关在右上角。开局时启动战斗循环，回主菜单时停止循环并释放会话 |
| 试射 | [practice.json](../data/practice.json) | 设定调试试射参数，关卡由 [season.js](../src/season.js) 组织 |

### 文案表的约定

- 使用 Excel 或表格工具编辑 UTF-8 CSV。保留三列 `key,zh,en`，每行一条，避免换行。英文逗号按 CSV 规则包住整个单元格。使用排版引号，避免 HTML 标记、半角双引号和 `&`。
- 两种语言的参数名及出现次数要一致，例如 `{team}` 和 `{number}` 可以调换顺序。HTML 模板写 `{{menu.home}}`，JavaScript 调用 `t('menu.home')`。构建会拒绝重复键、缺失翻译和占位符不匹配。
- 默认简体中文。主菜单按钮会保存 `pencilbox.language` 并重载，浏览器拒绝存储时用地址片段。可在离线文件地址末尾加 `#lang=en` 或 `#lang=zh` 检查语言。桌面启动报错使用系统界面语言，进入游戏后遵循游戏内选择。
- `app.name` 的中文值还用于离线文件名与原生程序名。改名时同步核对分发路径和桌面启动器。

## 课桌的可选迷雾

当前各关仍全图可见。试做迷雾关卡时，在 [campaign.json](../data/campaign.json) 的目标关卡中加入 `recon` 字段。以下是试验值。

```json
{ "recon": { "sight": 4, "shellSight": 1.5, "flareShots": 2 } }
```

`sight` 和 `shellSight` 分别指定船体与实弹的视野半径，取正数。`flareShots` 为落点照明持续的炮数，取正整数。[compileRoute](../src/season-progress.js) 校验配置，[schoolMatch](../src/season.js) 在部署完成后初始化侦察。[recon-field.js](../src/recon-field.js) 按矩形桌面裁切。

先用[普通课桌侦察测试](../tests/desk-recon.test.js)验证混战、不同队伍 ID、盲射和重开，再在目标关卡检查备赛图、镜头、标牌、双语提示、补给、双炮和首领追击。移除该字段即可恢复全图可见。

## 验证方法

- `npm test` 检查模块依赖、物理规则、双语表及存档读写。[战役测试](../tests/season.test.js)用真实刚体碰撞验证十二关胜负与奖励，电脑回合采用短射。[开局测试](../tests/matches.test.js)逐关检查席位、对手和耐久。
- `npm run test:browser` 在 Chrome 中测试实际网页。[投稿包测试](../tests/toy.browser.mjs)解压并加载入口，阻止外部请求，检查换装、清档和嵌入页禁用存储的情形。[首关测试](../tests/first-match.browser.mjs)通过出港和实射验证结算，另用缺一关的存档触发通关纪念画。
- `npm run package:toy` 生成单文件网页和投稿 ZIP。检查路径和产物时参见 [README](../README.md)。
