# 架构与扩展指南

## 正式版与调试版

**正式版的单人闯关以课间挑战赛第 12 关和通关纪念画结束。** 调试版继续开放第二章世界赛的 7 场国家队 3V3。调试版的两章共用升级点和已解锁的被动特性，各自保存装备与特性选择。两版的[战役存档](saves.md)相互独立。

[构建入口](../scripts/build.mjs) 先校验完整内容，再由 [gameEdition](../scripts/edition.mjs) 决定要打包的菜单、数据、文案和样式。正式构建剔除世界赛赛程、赛事专用海图、舰种和备赛界面，同时保留自由对战使用的全体选手、造型和远洋图。两版共用战斗逻辑、操作和渲染。

打包时 esbuild 将 `import.meta.release` 和 `import.meta.schoolOnly` 替换为布尔常量。前者区分构建渠道和存档键，后者限制赛程。Node 直接加载模块时可读取完整内容。[正式版测试](../tests/release-season.test.js) 用正式构建配置运行战役代码。将来开放世界赛时，在 `gameEdition` 调整可用范围，并复核已经通关的正式存档如何解锁第二章。

角色、赛程、舰种、海图和双语文案通过数据表配置。新增技能机制、舰种职责、模型结构或胜负规则时，按下面的分工修改代码。

## 一次射击经过哪些模块

1. [main.js](../src/main.js) 组装菜单、输入、画面和存档。每次开局或重开都由 [startMatch](../src/matches.js) 创建新状态，再交给新的 [BattleSession](../src/runtime/battle-session.js)。本局的撤销历史、计时、电脑行动、弹体和战绩随会话一起丢弃。
2. [controls.js](../src/controls.js) 把拖动换算成动作。[core/actions.js](../src/core/actions.js) 的 `propose` 计算预览、消耗和阻挡原因，确认后由会话提交。[core/turns.js](../src/core/turns.js) 的 `evades` 和 `inSupply` 同时用于预览与开炮结算。移动距离按本回合起点和终点计算。
3. [ui/input.js](../src/ui/input.js) 负责键鼠和触控，[runtime/computer.js](../src/runtime/computer.js) 负责电脑的行动顺序。[tactics.js](../src/tactics.js) 选择机动与目标，[core/aim.js](../src/core/aim.js) 计算初速、蓄力和误差。首关 `dock` 的 `aimError` 是 1.55。按教学出港超过 [combat.json](../data/combat.json) 中的 2 个单位后，误差倍率为 1.55 × 1.4 = 2.17。落点还取决于随机输入和碰撞。
4. [浏览器时钟](../src/runtime/game-loop.js) 调用 `session.update(dt)`，时间单位为秒。一次射击从 `aim` 经 `charge`、`snap` 进入 `flight`。[physics.js](../src/physics.js) 推进弹体，[bodies.js](../src/physics/bodies.js) 创建刚体，[contacts.js](../src/physics/contacts.js) 计算接触结果。[core/combat.js](../src/core/combat.js) 应用伤害与技能，随后 `finishShot` 决定追击、换手或 `over`。
5. [ui/battle-view.js](../src/ui/battle-view.js) 接收会话事件，更新 HUD 和[音画反馈](../src/ui/shot-feedback.js)。[scene.js](../src/scene.js) 读取画面状态，并将模型、桌面和特效绘制交给 [rendering](../src/rendering/)。移动插值和沿途视野采样由 [runtime/movement.js](../src/runtime/movement.js) 分开处理，重复绘制不会改变已探区域。
6. 终局时 [season.js](../src/season.js) 判定是否获奖，入口决定是否保存，再由 [ui/results.js](../src/ui/results.js) 展示结果。调试试射和跳关使用临时进度。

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

## 维护风险与对策

| 优先级 | 原有问题和风险 | 本轮处理 | 仍需关注 |
| --- | --- | --- | --- |
| 高 | 使用目录下标存储角色、装备和关卡容易在重排后串档 | [存档层](../src/save-store.js) 按记录版本解码，战役保存已通过的关卡 ID 和装备 ID | 发布后删除或改名需要迁移。上线前保留正式格式样本，见[存档指南](saves.md) |
| 高 | 回合序号同时用作阵营，己方也会被视为敌人 | 明确席位、队伍和队内编号。第一章按主角存活结算，世界赛按整队存活结算，本机自由对战支持多队 | 联机仍为 2 至 4 人各自作战，尚未同步队伍和侦察状态 |
| 高 | 只在场景中遮住模型，电脑瞄准、测距和角色详情仍可能暴露敌舰 | [recon.js](../src/recon.js) 按队伍 ID 独立维护视野，电脑从本队情报选点。场景、标牌、瞄准镜和角色详情按玩家视野过滤 | 完整对局仍保存在本机。联机迷雾需要明确谁持有真值、各端可以收到哪些信息 |
| 高 | 客户端用相同数字表示不同装备时，联机可能静默分歧 | 按关键模拟代码、内容表和物理引擎版本划分房间。同步独立为 [match-sync.js](../src/match-sync.js)，整包校验通过才应用结算 | 传输仍用数字槽位。增加影响模拟的文件时同步更新 [构建清单](../scripts/build.mjs)，公开跨版本匹配前定义协议版本和内容 ID 握手 |
| 高 | 文案散落在 HTML、程序绘制的纹理、菜单和原生启动器中 | 一张 [双语表](../data/localization.csv)，编译时校验并内嵌。切换时重载主菜单，重建纹理和缓存 | 修改表格需重新构建。原始插画中的字属于图像素材 |
| 中 | 回合、输入与绘制相互依赖，难以脱离界面复现问题 | [BattleSession](../src/runtime/battle-session.js) 单独推进战斗，输入和绘制通过命令与事件接入 | [依赖测试](../tests/architecture.test.js) 检查循环引用，并防止开局与模拟引入渲染、浏览器界面或网络传输模块 |
| 中 | 橡皮泥方向固定，与实际盒子脱离 | [case-shape.js](../src/case-shape.js) 复用盒壁轮廓，按尺寸、涂装圆角生成闭合软边，双子号沿整体外缘包裹 | 航行时隐藏，恢复笔盒时按状态显示。碰撞、持续时间和体力扣减保持原规则 |

## 内容从哪里进入游戏

构建时 [check-content.mjs](../scripts/check-content.mjs) 调用正式的开局逻辑，解析引用、校验数值和技能、检查关卡可用船型与出生位置。运行时由 [catalog.js](../src/catalog.js) 将 ID 解析为内部槽位。新增逻辑应引用内容 ID 或能力字段，避免拿显示名、图集坐标或数组位置判断玩法。

| 需求 | 编辑入口 | 能复用的部分与边界 |
| --- | --- | --- |
| 学生、国家、组别、技能、头像、涂装 | [roster.json](../data/roster.json) | 角色可以共用特性、涂装或改用独立头像。国家和组别是元数据，队伍由比赛指定 |
| 船体、炮位、解锁 | [fleet.json](../data/fleet.json) | 可复用现有四种造型。新结构需同时适配模型、尺子支点、碰撞和航行表现 |
| 世界赛舰种 | [naval.json](../data/naval.json)、[naval.js](../src/naval.js) | 每个舰种绑定船体和弹药，配置耐久、伤害倍率、机动、视野与能力。炮数由船体决定。舰名和说明用 `naval.<id>.name`、`naval.<id>.desc` |
| 炮弹与技能 | [roster.json](../data/roster.json)、[combat.json](../data/combat.json) | 可调速度、质量、伤害、散射、配色和共用数值。新行为需实现事件处理或物理规则 |
| 地图与关卡 | [maps.json](../data/maps.json)、[campaign.json](../data/campaign.json) | 复用场景零件、地形、风力和关卡覆盖。新零件须兼顾预览、寻路和碰撞 |
| 远洋场地 | [arenas.json](../data/arenas.json)、[grounds.js](../src/grounds.js)、[scope.js](../src/scope.js) | 海图决定地形、阵位、初速和横风。世界赛开局另行启用舰种和迷雾 |
| 场地大小、出生位置和队色 | [formations.json](../data/formations.json)、[palettes.json](../data/palettes.json) | 本地自由对战可用 2 至 6 席，原有固定阵型为 2、3、4、6 席。实际桌面采用地图和阵型两者较大的比例，放大地图后仍需检查射程和镜头 |
| 本地自由对战 | [local-room.json](../data/local-room.json)、[local-room.js](../src/local-room.js) | 默认配装、分队预设、草稿校验和独立存档，开局时按队色交错排列席位 |
| 对战配置 | [matches.json](../data/matches.json)、[practice.json](../data/practice.json) | 主菜单、默认双人对战、试射和 3V3 试赛。闯关另由 [season.js](../src/season.js) 管理 |

### 示例 · 增加一名国际选手

原班级角色保留旧 ID 与图集下标。现有世界赛队长的 `division` 为 `open`。每关对应不同国家，新增一关需选用尚未参赛的国家代码。以下用加拿大举例。

1. 在 `roster.json` 的 `pilots` 末尾增加记录。ID 一经发布保持稳定。国家使用两个大写字母。国家、外貌和技能分别设计。

   ```json
   {
     "id": "guest",
     "country": "CA",
     "division": "open",
     "skill": "review",
     "portrait": "guest",
     "reaction": "guest-loss"
   }
   ```

2. 将头像和落败表情放入 `assets/pilots/guest.png` 和 `assets/pilots/guest-loss.png`。独立头像省略 `reaction` 时复用头像。原有图集仍可使用 0 至 11。省略 `edition` 时使用原版笔盒。
3. 在 CSV 增加 `pilot.guest.name`、`pilot.guest.role`、`pilot.guest.loss`。自由对战会自动分页。参加世界赛还需 `country.CA`、`pilot.guest.gear`。专用盒体和杠杆在 [world-cases.js](../src/world-cases.js) 中按角色 ID 注册。检查四个船型、双方朝向、极限尺位和双炮布局，沿用所选船型的物理尺寸。
4. 共用技能时直接引用已有 ID。若只变更名称和描述，新增技能 ID，设置 `effect` 指向已有处理器，并配好 `trigger` 和文案。真正改变规则时要实现相应逻辑。命中、未中、受伤、救援等在 [impact-skills.js](../src/impact-skills.js)，移动在 [actions.js](../src/core/actions.js)，蓄力在 [aim.js](../src/core/aim.js)，穿透、弹跳和掉尺在 [physics.js](../src/physics.js)。新状态还需补充撤销、存档或联机同步及回归测试。
5. 在 `campaign.json` 的 `international.stages` 末尾追加关卡。关卡 ID 在两章之间也要唯一。`arena` 需要六席阵位，`main`、`scout`、`support` 分别填写相应职责的舰种 ID，`aimError` 调整对方电脑的瞄准误差。

   ```json
   {
     "id": "narrows", "pilot": "guest", "arena": "beacons",
     "main": "broadside", "scout": "swift", "support": "escort", "aimError": 0.8
   }
   ```

6. 在双语表添加 `stage.narrows.hint`，写明应对该队舰种搭配的建议。同步更新[赛程测试](../tests/international.test.js)中的关数与代表队名单。构建允许扩展到七关以上，测试仍固定核对当前正式名单，避免误删或调换已发布关卡。

### 文案表的约定

- 使用 Excel 或表格工具编辑 UTF-8 CSV。保留三列 `key,zh,en`，每行一条，避免换行。英文逗号按 CSV 规则包住整个单元格。使用排版引号，避免 HTML 标记、半角双引号和 `&`。
- 两种语言的参数名及出现次数要一致，例如 `{team}` 和 `{number}` 可以调换顺序。HTML 模板写 `{{menu.home}}`，JavaScript 调用 `t('menu.home')`。构建会拒绝重复键、缺失翻译和占位符不匹配。
- 默认简体中文。主菜单按钮会保存 `pencilbox.language` 并重载，浏览器拒绝存储时用地址片段。可在离线文件地址末尾加 `#lang=en` 或 `#lang=zh` 检查语言。桌面启动报错使用系统界面语言，进入游戏后遵循游戏内选择。
- `app.name` 的中文值还用于离线文件名与原生程序名。改名时同步核对分发路径和桌面启动器。

## 正式版本地编队

[房间界面](../src/local-setup.js) 编辑独立草稿。预设中的 `teams` 按行动顺序填写队色 ID，名称放在双语表的 `local.preset.<id>`。加人时默认由电脑操控。角色、船体、炮弹和涂装直接从目录选择。开战时写入 `pencilbox.local-room.v1`，仅保存稳定 ID、操控方式及地图。重开从本局的配置副本创建全新状态，取消编辑不影响本局或存档。

[开局入口](../src/matches.js) 接受 `{ kind: 'local', spec: matchSpec(room) }`。先按队色顺序轮流取每队一人，再跳过没有下一名队员的队伍。战斗中 `side` 是行动序号和炮弹归属，`team` 判断敌友，`teamSlot` 选颜色，`member` 是队内编号。通过 `isLocalPlayer` 或 `isCPU` 判断操控方。第一席也可以是电脑。全部本地玩家出局后进入观战，胜方为最后一支存活队伍。

[阵型计算](../src/formations.js) 保证一支队伍在同一侧出生，按队伍规模向两侧分配。每侧最多五人，另一侧至少一人。常规地图读取 `formations.json` 的 `local`，远洋图使用自身的 `local`。阵位用左侧绝对坐标，右侧旋转 180°。修改地图或船体后运行[阵型测试](../tests/local-battles.test.js)，验证全部分组的出生位置及电脑实战。若扩至六席以上，还需更新队色、每侧阵位、标牌布局和界面容量。

## 世界赛备赛、开局与结算

[club.js](../src/club.js) 管理章节切换、选关、加点与特性槽。[cup-setup.js](../src/cup-setup.js) 负责选舰、选队友和对手的 [3D 装备检查](../src/inspect-gear.js)。备赛显示双方舰种、对手国籍与队长，地图只画己方阵位。第一章仍可单独选择船体、炮弹和涂装。

| 阶段 | 规则与代码入口 |
| --- | --- |
| 编队 | [season-progress.js](../src/season-progress.js) 的 `teammates` 从已通关的第一章主对手中去重并排除教师。目前 10 名学生可选，侦察和辅助各选一人，不能重复。队友只带自己的常规被动，不继承关卡首领能力 |
| 开局 | [world-cup.js](../src/world-cup.js) 的 `cupMatch` 依次安排双方主炮、双方侦察、双方辅助，每对均由我方先行动。对方两艘分舰只用舰种能力，不会复制队长特性。正式对局在各自阵位附近尝试随机部署，检查碰撞、队友间距和初始视野，备赛和构建校验使用固定阵位 |
| 装舰 | `fitFleet` 在基础船体上应用舰种数值，关闭补给。随后只给玩家主炮舰应用升级。主炮舰每回合移动、转向二选一。侦察舰按目标最大耐久限制单次齐射伤害，散弹合并后也受限。辅助舰分别提供拦截、诱饵、装甲或干扰 |
| 结算 | 主炮舰沉没后仍可观战。只要己方有船存活且对方全灭，就能赢得世界赛。`graduate` 核对赛制、章节、关卡 ID 和进度，同一关重打或重复结算不会多给升级点 |

**存档与奖励**　[season-store.js](../src/season-store.js) 按稳定 ID 保存通关记录和配装，两章共用 `levels`。第一章的 `trait` 和世界赛的 `cup.trait` 可分别装备已战胜对手的被动。世界赛的三艘舰和两名队友保存在 `ids.cup`。插关后已解锁的世界赛保持开放。判断是否能挑战、是否已通关和下一场可获奖的比赛，分别调用 `stageAvailable`、`stageCleared` 和 `nextStage`。格式及异常处理见[存档与迁移](saves.md)。

**数据驱动的边界。** 当前有 2 种主炮舰、2 种侦察舰、4 种辅助舰。可按已有职责追加变体，侦察舰限单炮，世界赛舰种不支持弹跳弹。新增第四种职责会影响六席顺序、选舰界面、存档校验、电脑策略和结算，需同时调整。构建会用默认队友创建 7 关 × 16 种我方舰种组合的开局，检查六席阵位、装备、职责、补给关闭和双方开局互不可见。随机部署、不同被动和整场战斗另做回归。

## 海图与迷雾

世界赛使用远洋图 `atlas`、珊瑚浅滩 `shoals` 和双塔海峡 `beacons`。后两张标记为 `tournament`，只在世界赛使用。自由对战、人机、同屏和调试试赛也能在远洋图上开战，保留常规船体与全图可见。好友房继续使用常规场地。

新增海图时，在 [arenas.json](../data/arenas.json) 追加配置，文案键用 `arena.<id>.name` 和 `arena.<id>.hint`。普通试赛可用 `createMatchFromSpec({ arena, seats })`。验证完整世界赛请走 `startMatch({ kind: 'campaign', stage }, run)`。

| 配置 | 含义和验收方法 |
| --- | --- |
| `map`、`place`、`scale` | 三张海图都使用蓝色圆台，当前 `scale` 为 5。阵位与掩体尺寸单独填写。[海面](../src/arena-art.js)、迷雾和缩略图共用 `deskGrid`。参考线相隔 `NAVAL_CELL` 个场景单位，两端止于圆周，不画刻度和数字 |
| `starts`、`startsFrom` | 按席位数定义固定阵位，每项按 X、Z、角度排列。两张赛事专用图通过 `startsFrom` 直接引用远洋图的阵位，地形独立。调整源阵位后要复验三图 |
| `local`、`tournament` | 自由编队需要每侧 1 至 5 人的独立阵位。普通选图列表会排除赛事专用图，构建要求每张赛事专用图都有关卡引用 |
| `launchSpeed`、`mobility` | 远洋图初速为 2.05 倍，另两张默认取 `scale` 的平方根。高速弹以 1/360 秒步进。常规船在海图上移动倍率为 1.6，世界赛用舰种速度覆盖，主炮舰再计算升级 |
| `wind`、`sightDistance` | 横风强度 2.1，每轮反向。`sightDistance` 用于瞄准镜构图，侦察范围由舰种的 `sight` 和 `shellSight` 决定。测距只考虑画面内已发现的敌舰，掩体仍能拦截炮弹 |

[场地模块](../src/grounds.js)用 `arenaRadius(scale)` 定义海面半径，移动时用 `inArena` 逐角检查船体、盖板和尺子，侦察和回波也限制在同一圆内。常规课桌保留矩形边界。

[全局俯视](../src/arena-camera.js)按外沿尺寸和俯角取景。[战斗镜头](../src/battle-camera.js)负责近景、俯视切换和换手。[飞行镜头](../src/shot-camera.js)从发射时的构图开始，按物理时钟跟拍到落点。迷雾中禁用碰撞预演，敌方开火时只允许可见落点改变镜头。修改半径或阵位后运行[场地测试](../tests/sea-chart.test.js)、[俯视测试](../tests/arena-camera.test.js)、[近景测试](../tests/battle-camera.test.js)和[跟拍测试](../tests/shot-camera.test.js)。

[圆桌](../src/tournament.js)与[室内环境](../src/tournament-room.js)按场地比例缓存。桌面的海水材质和[岛礁网格](../src/coastal-landmarks.js)按比例和海图 ID 缓存，三张同尺寸海图切换时可复用房间。岸边浅水带与模型共用 `shoreline`，海面与[选图预览](../src/arena-chart.js)共用[调色板](../src/arena-palette.js)。桌沿铜饰只用于装饰，移动和侦察仍以 `arenaRadius` 为界。

实机场景和缩略图共用 `oceanPalette` 和 `rimWidth`。桌沿的胡桃木和黄铜嵌条分别由截面绕桌心旋转生成，桌面不显示文字或队伍标识。

试射基准使用 [practice.json](../data/practice.json) 的 `world` 预设。两船相距约 4.13 米。标准垫块和默认尺长下，第一回合方块弹在合适角度和蓄力下能命中。偏转 4° 或蓄力偏离 4 个百分点均落空。调整配置后运行 [远射测试](../tests/long-range.test.js) 和 [浏览器实射测试](../tests/world.browser.mjs) 复验。后者按可见按钮和拖动操作，使用受控时钟重复蓄力，验收目标真实掉血。

### 视野如何流转

1. **观测**　[recon.js](../src/recon.js) 的 `startRecon` 按实际队伍 ID 为每队建一张海图。每队共享存活舰船的视野，飞行中的实弹和每颗散弹只照亮发射方的海图。世界赛的落点照明由 `naval.json` 中的 `flareShots` 设置，侦察舰为 6 炮，其他舰为 3 炮。计入本炮，双方开火、双炮分开计数。实弹按物理步长采样，移动每 0.01 格采样，减弱动效不会跳过探雾。弹道预演不探雾，确认移动后不能撤销这次移动。
2. **记忆**　[sea-mist.js](../src/sea-mist.js) 在桌面上用深浅阴影区分未探、已探和当前可见区。敌舰离开视野后只留下上次目击的黄叉，再次扫过空位时清除。干扰会缩短发现受保护舰船的有效距离。
3. **反射**　开局没有波纹。`recordSalvo` 按本队实际落点计算附近隐藏目标和诱饵的反射，散弹每个目标只取最近的一颗。粗略位置带偏移，来向按扇区取整，重叠波纹合并。反射宽于船体，亮边朝向落点，背面和两端渐淡。波纹不追踪移动，最多保留 8 炮。
4. **决策**　[tactics.js](../src/tactics.js) 的电脑首炮优先选本队能看见的敌舰，否则使用记忆点或涟漪，完全没线索时按轮次和席位分区试射。第二炮被锁定在原航向上，优先选择射线附近的目标。盲射只拿到坐标线索，可能打中诱饵所在的空海面。物理结算仍使用真实碰撞体。调整侦察后应同时检查模型、镜头、标牌、角色详情、测距与电脑选点。

## 第一章的可选迷雾

当前第一章各关仍全图可见。试做迷雾关卡时，在 [campaign.json](../data/campaign.json) 的目标关卡中加入 `recon` 字段。以下是试验值。

```json
{ "recon": { "sight": 4, "shellSight": 1.5, "flareShots": 2 } }
```

`sight` 和 `shellSight` 分别指定船体与实弹的视野半径，取正数。`flareShots` 为落点照明持续的炮数，取正整数。[compileRoute](../src/season-progress.js) 校验配置，[schoolMatch](../src/season.js) 在部署完成后初始化侦察。[recon-field.js](../src/recon-field.js) 按矩形桌面或圆形海域裁切。第一章继续使用原有船体、补给、首领技能与胜负规则。

先用[普通课桌侦察测试](../tests/desk-recon.test.js)验证混战、不同队伍 ID、盲射和重开，再在目标关卡检查备赛图、镜头、标牌、双语提示、补给、双炮和首领追击。移除该字段即可恢复全图可见。

## 后续扩展风险

- **组队联机。** 现有房间要另行扩充队伍选择、准备确认、断线处理、掉线后的座位归属和观战。发布前用两个语言客户端实连，再做六席长局一致性测试。
- **性能与资源。** 六艘船、散射、护盾和迷雾同时出现时，记录帧耗时、已探区域增长与遮罩重绘开销。当前独立头像打包为 WebP 并去重，所有资源仍进入单个 HTML。角色大批增加后，用实测包体和首屏耗时决定是否按赛事分包。

## 验证方法

在 Node.js 24 环境下执行 `npm ci`，确保 Git LFS 图片已拉取。

| 命令 | 检查范围 |
| --- | --- |
| `npm run build` | 校验双语表、内容引用、各关阵位与舰队组合，生成离线网页 |
| `npm test` | 模块依赖、无界面对局、存档、语言、状态同步、地图、物理、技能、黏附轮廓、组队终局及世界赛规则。重点看[战役进度](../tests/international.test.js)、[舰种](../tests/naval.test.js)、[海图](../tests/sea-chart.test.js)和[侦察](../tests/recon.test.js) |
| `npm run test:browser` | 需要本机 Chrome。构建正式和调试版，测试离线切换语言、自由编队、观战和远洋实射。[战役测试](../tests/international.browser.mjs)覆盖正式版毕业、两版存档隔离，以及调试版解锁世界赛、双章特性、3D 检查和模拟通关。[迷雾测试](../tests/recon.browser.mjs)覆盖调试版隐蔽开局、测距、手机界面、手动实射照明和电脑接手 |
| `npm run desktop` | 需要 PowerShell 7 与 .NET 10 SDK。生成离线网页、Windows 可执行文件和第三方声明 |

浏览器测试中的模拟胜利用于检查界面与进度。[七关战役测试](../tests/international.test.js)用真实物理射击验证结算与奖励回读，预先给出目标坐标并让对手短射。评估迷雾下的通关难度仍需正常对局。[好友房测试](../tests/peer.browser.mjs) 使用本地信令和两个浏览器会话建立 WebRTC 连接，公网信令和跨设备通信仍需单独验证。
