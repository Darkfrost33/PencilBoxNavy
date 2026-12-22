# 复古热血 · 角色头像

使用内置 `image_gen` 按 R 版立绘重绘，背景不透明。原始输出本地保存在 `docs/art-direction/retro-final/`，旧版参考图保存在该目录下的 `originals/`。R 版参考图位于 `docs/art-direction/round2/retro/`。这些本地参考图不随游戏分发。下文按生成顺序列出输入和提示词。

## 班级常态

[class.png](class.png) 为 4 列 3 行，保留旧版索引。输入依次为旧版班级图集和 R 版 `duel.png`。

```text
Use case: style-transfer. Redraw image 1 (the TWELVE portrait grid) as a game sprite atlas. KEEP the 4 equal columns x 3 equal rows of edge-to-edge SQUARES, EXACT 4:3 landscape canvas, cast, order, colors of the backgrounds and character-specific details of image 1. Image 2, the dueling pair, is the definitive STYLE reference. The FIRST tile should look exactly like the girl on the right of image 2 cropped to her head and shoulders, in that same pose, looking left.
Match the approved ink, palette and distinctive character design of the STYLE reference precisely: beautifully hand-drawn 1990s tournament sports manga in printed cel paint. Authoritative thick-to-razor black ink contours, graphic whites of eyes with small dark pupils, angular wedge brows, spare short dry-pen hatching on cheeks, lively narrow chins, individual expressive faces. Near-black hair with jagged angular indigo highlights and windswept tufts. Warm terracotta skin shadows, flat peach key light, crisp two-step cel shadows with bold midnight indigo masses, deep cobalt, vermilion and egg-yolk yellow pigments, very subtle analog grain. Dynamic forceful diagonals in folds. NO chibi, no toddler proportions, no huge eyes, no glossy shading, no 3D, no glow or airbrush.
Give EVERY character the cool flair and attitude of image 2 with lively slight 3/4 head turns and youthful competitive expressions. Each head centered, entire crown with a small gap above, equally large head and shoulders down to collarbone. No hands. Hair and accessories stay within tile. Each tile has its own light flat solid pastel background reaching all four edges. No gutters, no border, NO text or lettering, no lines between cells. Match the pastel backgrounds of image 1. First TEN people are different Chinese school kids age 11-12 with vermilion Young Pioneer neckerchiefs, last TWO are middle-aged teachers.
Row 1: (1) The fierce girl from image 2 on mint: black bob, straight bangs, rectangular yellow hair clip, crisp white shirt, red scarf, cobalt-white jacket on shoulders. (2) Fat happy boy, round cheeks, close buzz cut, laughing eyes squeezed shut and mouth open, blue-white sports jacket. (3) Skinny boy, spiky messy hair, big teasing toothy grin, cheek bandage, blue-white tracksuit. (4) Dapper boy, slicked side-parted shiny black hair, raised brow and smug smile, pale blue cardigan, white shirt.
Row 2: (5) Athletic girl, high ponytail, yellow sports headband, excited smile, blue-white tracksuit. (6) Slim bookish boy, oversized round black glasses, black bowl cut, shy smile, blue-white tracksuit. (7) Gentle smiling girl, twin braids tied with red bows, rosy cheeks, white blouse. (8) Sporty boy, tan, red baseball cap worn BACKWARDS, broad jaw, thick brows, big confident grin, blue-white tracksuit.
Row 3: (9) Thoughtful smiling girl with two high hair buns, round wire glasses, white shirt. (10) Lanky boy with long curved cowlick, freckles, buck-toothed proud grin, green tracksuit. (11) Kind middle-aged teacher, SQUARE brown glasses, side part and receding black hair with grey temples, light blue shirt, tan blazer. (12) Stern female dean, upswept black bun, beauty mark, pearl earrings, dramatic pointed white cat-eye glasses, purple blazer.
Precisely 12 separate heads in 4 columns and 3 rows. No scenery or objects.
```

## 班级落败和小船长

[reactions.png](reactions.png) 为 4 列 4 行。前 12 格按班级图集排序，索引 12、13、14 依次为小船长的常态、落败与胜利，索引 15 为纸船。输入依次为旧版表情图集、新版班级图集和 R 版 `duel.png`。

```text
Use case: style-transfer. Create the finished reaction sprite atlas of our game. SQUARE CANVAS with an exact 4 columns x 4 rows grid of 16 EQUAL SQUARE tiles. Use image 1 only as template for the specified poses, backgrounds and emotional reactions. IMPORTANT OVERRIDE: no paper hats on anyone, no hats at all in row 4. Image 2 is our final approved characters and STYLE for rows 1-3, preserve these 12 faces exactly, in the same order. Image 3 is our STYLE and character reference for row 4, our boy with wild black hair in yellow sports jacket, absolutely NO HAT.
Match the approved ink, palette and distinctive character design of the STYLE reference precisely: beautifully hand-drawn 1990s tournament sports manga in printed cel paint. Authoritative thick-to-razor black ink contours, graphic whites of eyes with small dark pupils, angular wedge brows, spare short dry-pen hatching on cheeks, lively narrow chins, individual expressive faces. Near-black hair with jagged angular indigo highlights and windswept tufts. Warm terracotta skin shadows, flat peach key light, crisp two-step cel shadows with bold midnight indigo masses, deep cobalt, vermilion and egg-yolk yellow pigments, very subtle analog grain. Dynamic forceful diagonals in folds. NO chibi, no toddler proportions, no huge eyes, no glossy shading, no 3D, no glow or airbrush.
Same framing as image 2. Large face dominating each tile, mostly 3/4 view, cropped to shoulders and collar, faces equally sized and centered in their respective squares, hair within own tile. Full-bleed solid pastels and minimal black speed lines in the corners. All colors and outfits identical to images 2 and 3. Abutting squares, no dividers or gutters, absolutely no text, no UI, no captions or labels. Make each expression comedic and dramatic like a vintage defeat screen in a tournament manga.
Row 1 L-R. (1) Class monitor in cobalt white jacket, white collar and red scarf. Same black bob and yellow barrette as image 3's girl. Teary-eyed stubborn pout, tears on both cheeks. (2) Heavy boy with crewcut bawling loudly, tears spraying. (3) Spiky hair boy with beige cheek bandage teeth clenched with frustration, steam puffs. (4) Slick parted hair boy, pale blue cardigan, shocked and sweating.
Row 2 L-R. (5) Ponytail athlete girl with yellow headband, annoyed pout and clenched fist. (6) Bowlcut boy in large black round glasses, eyes teary and confused. (7) Girl with red-bow braids wiping tears with a handkerchief. (8) Backwards red baseball cap boy grits teeth, angrily clenches one fist.
Row 3 L-R. (9) Twin-buns girl with wire glasses, bowed head, crying quietly. (10) Cowlick boy with buck teeth and freckles in green jacket weeping loudly. (11) Middle aged teacher with rectangular glasses and tan blazer closes eyes in dismay and scratches his head. (12) Stern teacher in pointed cat eye glasses purple blazer, black bun, pearl earrings furiously berating with open hand.
Row 4 L-R. Redraw this entire row. First THREE squares are the same protagonist from image 3: an 11-year-old boy, fully BAREHEADED, wild windblown short blue-black hair framing his face EXACTLY like image 3. Zero hats or head accessories. Golden yellow track jacket with twin white stripes, vermilion Young Pioneer neckerchief. (13) Pale blue background. Hero's normal portrait, copy the exact pose, expression and character design as the boy in image 3. Stubborn cocky half-smile, narrowed eyes toward right. (14) Mint. Same bareheaded boy bawling loudly with eyes squeezed shut and tears streaming. (15) Yellow. Same bareheaded boy laughing joyfully in victory, one fist raised. (16) Pale sky. Only a single white origami paper boat with a tiny triangular red pennant sailing on curling teal waves, no person.
Four columns and four rows on a SQUARE canvas, equally sized squares.
```

## 国际赛常态

输入依次为 R 版 `world-1.png`、`world-2.png` 和新版班级图集。生成的 `world.png` 和下一组 `world-loss.png` 均按下表从左至右切图。仅前 7 格用于游戏，[独立头像](pilots/) 尺寸为 400 × 400，常态为 `<id>.png`，落败为 `<id>-loss.png`。

| 行 | 第一列 | 第二列 | 第三列 | 第四列 |
| --- | --- | --- | --- | --- |
| 上 | 水野凛 `rin` | 比娅 `bia` | 尼科斯 `nikos` | 米沙 `misha` |
| 下 | 艾诺 `aino` | 拉维 `ravi` | 汉克 `hank` | 备用 |

```text
Use case: style-transfer. Produce the final production atlas of international contenders for our 1990s stationery regatta game. WIDE LANDSCAPE canvas exactly 2:1 aspect. Compose EXACTLY EIGHT separate square head-and-shoulders portraits, 4 equal columns and 2 equal rows. Use image 1 and image 2 as both character models and definitive STYLE. Image 3 (12 portraits) is a guide for head size, single-square framing and tile finish ONLY. Two rows this time, not three. Full bleed solid color backgrounds abut directly. Absolutely NO borders, lines or gutters, no labels or any letters, numbers, logos, flags, UI, watermark. No props or hands, no scenery; every face centered, hair within tile, equally large chest-up framing from crown down to collarbone. Dynamic 3/4 views as in references.
Match the approved ink, palette and distinctive character design of the STYLE reference precisely: beautifully hand-drawn 1990s tournament sports manga in printed cel paint. Authoritative thick-to-razor black ink contours, graphic whites of eyes with small dark pupils, angular wedge brows, spare short dry-pen hatching on cheeks, lively narrow chins, individual expressive faces. Near-black hair with jagged angular indigo highlights and windswept tufts. Warm terracotta skin shadows, flat peach key light, crisp two-step cel shadows with bold midnight indigo masses, deep cobalt, vermilion and egg-yolk yellow pigments, very subtle analog grain. Dynamic forceful diagonals in folds. NO chibi, no toddler proportions, no huge eyes, no glossy shading, no 3D, no glow or airbrush.
Each of the 8 contenders is unique, some noticeably older than others! Preserve hairstyles, signature outfits, ethnicities and color palettes. Vary age through faces and builds with convincing differences in jawlines, bone structure, weathering. Casual international open competition, no age divisions.
TOP row left to right:
1. Japanese girl, reference 1 second panel. Youthful, intense stern gaze left, blue-black flowing HIGH ponytail tied in white, classic dark navy sailor blouse with broad squared collar, double white trim and knotted sky-blue sailor scarf. Pale blue ground.
2. Afro-Brazilian young woman with rich DEEP dark brown skin, exuberant cocky grin to the right, tight springy curls piled up with yellow headband. As in reference 1 third panel, canary yellow vintage soccer jersey with forest green V collar and green side inserts. Pale mint ground.
3. Mature Greek navigator, late forties, olive skin aged by sun and salty winds, long nose, unruly dark brown wavy hair streaked with grey at temples, thin round brass glasses, handsome thick salt-and-pepper neatly trimmed short beard, calculating side-eye down and left. As in reference 1 last panel, loose ivory linen pullover with short standing collar edged with unmistakable cobalt Greek key meander pattern. Pale peach ground.
4. Burly middle-aged Russian engineer, 35, short sandy blond buzz cut, freckles on broad nose, thick brows, strong chin and muscular neck, squared jaw with faint stubble, confident relaxed half smile to right. As in reference 2 first panel, retro red-white-blue bold diagonal chevron zip track jacket, high open collar. Pale lilac ground.
BOTTOM row left to right:
5. Finnish ice fisher, woman in her twenties, asymmetric ice-blonde short windswept hair, serious ice-blue eyes left. As in image 2 second panel, chunky navy wired 1990s headphones around her neck, thick petrol blue Nordic wool sweater with white snowflake knitting. Pale mint ground.
6. British man of South Asian heritage, young adult with warm medium brown skin, swept wavy black hair, cheek mole, mischievous broad grin to right. As in reference 2 third panel, tailored dark navy blazer with precise red piping on lapels, white collared shirt, diagonally striped gold-red-navy tie. Pale yellow ground.
7. NEW CHARACTER: American baseball veteran Hank. Make him VISIBLY VERY OLD, unmistakably in his EIGHTIES, deeply etched laugh lines and forehead wrinkles, huge bushy white eyebrows, large craggy nose, unruly silvery grey hair and full flowing silver-white moustache and beard, battered old faded red baseball cap with curved brim, NO LOGO, dark navy denim work overalls and faded warm flannel workshirt. Canny amused squint and competitive half grin facing left. Pale sky blue ground.
8. Chinese national representative, same teen boy as image 1 first panel, cocky smirk, BAREHEADED. Short windswept black hair, no hat of any kind or headband, vermilion zip jacket with twin golden yellow sleeve stripes and indigo stand collar. Pale peach ground.
FOUR equal columns by TWO rows of squares. All heads large, centered and isolated inside own square.
```

## 国际赛落败

输入依次为 `world.png` 和新版 [reactions.png](reactions.png)。表情配合各选手的落败台词。

```text
Use case: identity-preserve. Edit the 8 international portraits in image 1 to make a set of defeated player portraits. Image 1 is THE EXACT TEMPLATE. Keep its wide 2:1 aspect ratio, 4 equal columns and 2 equal rows of edge-to-edge squares. Preserve the 8 characters and all their details (ages, skin tones, costumes, accessories, hairstyles, intense ink contours, cel shadows, grain and colors). Image 2 is reference only for a few black manga speed lines in corners and comedy expressions. No characters or clothes from image 2. No text, symbols, captions, labels, logos, scenery, borders or gutters. All 8 heads remain large and centered inside their own squares cropped below collarbone, with the original solid pastel backgrounds plus a few short black speed lines at edges.
Change all poses and expressions individually in response to their surprise defeat. Big fun emotions and gestures readable even as small icons. Every person looks visibly different from their previous face and angle. No victory stances. A mixture of chagrin, good sportsmanship and comic astonishment; match each loser's personal response to unexpected defeat:
TOP ROW left to right.
(1) Japanese girl with high ponytail and white hair tie, navy sailor collar and blue scarf. Still facing left. Her eyes now wide with genuine admiration, small awed smile with lips parted, cheeks flushed, one big sweat drop at temple.
(2) Dark brown Afro-Brazilian woman with yellow headband and curly puff and yellow-green jersey. Flustered, blown out cheeks like holding her breath, lips puckered into a comical pout, eyebrows furrowed, sweat droplets spraying.
(3) Greek navigator, curly brown hair greying at temples, brass round glasses and short salt and pepper beard, ivory shirt with Greek key collar. A perturbed thoughtful frown, wrinkled forehead, one brow arched and a hand cupping his bearded chin while he studies his loss in disbelief.
(4) Burly Russian man with sandy buzzcut, freckles, short stubble, white blue red sports jacket. Jaw dropping, eyes bulging, eyebrows way up in comic astonishment, sweat drops flying.
SECOND ROW left to right.
(5) Ice-blonde short-haired Finnish woman with chunky blue wired headphones and knitted sweater. Wince, squeezing one eye shut with lips clenched awkwardly, one sweat drop on forehead.
(6) South Asian man with wavy black hair, cheek mole and navy blazer with red piping, striped tie. Awkward apologetic smile, eyes screwed shut, hand scratching the back of his head, sweat drop at temple.
(7) Very elderly American veteran, silver beard, wrinkles, work overalls and plaid shirt, battered red baseball cap. Head tilted down, tipping his cap at the winner by grasping the brim with thumb and index finger. Eyes squeezed shut, mouth open wide in a good-natured, self-deprecating belly laugh, a tear of laughter in his eye.
(8) Teen boy in vermilion zip track jacket with yellow sleeve stripes. Windswept black hair, BAREHEADED, no hat or hair accessory. Clenched teeth, fiery frustrated scowl, embarrassed flush and two puffs of steam.
Keep all hands anatomically natural. WIDE image, 4 columns × 2 rows.
```

## 比娅和拉维的肤色校准

取上述国际赛两张图集的第二列，依次传入比娅常态、比娅落败、拉维常态、拉维落败四张独立头像。最终版本由 `bia-ravi.png` 四等分得到。

```text
Use case: precise-object-edit. Make one SQUARE sprite atlas, a 2x2 grid of four equal edge-to-edge square portraits from the 4 reference images, only changing skin paint to keep both characters' skin tone consistent between their two expressions. Reproduce the exact same images, same crop, same bold expressive vintage sports manga ink, same poses, same scale and proportions. Preserve details of hair, faces, clothing and backgrounds unchanged. NO grid lines or gaps between squares. Each portrait fills its own quarter of the image.
TOP LEFT = image 1 (Bia grinning). TOP RIGHT = image 2 (Bia comically pouting with puffed cheeks and sweat spray). In BOTH portraits Bia is an Afro-Brazilian woman with rich deep cocoa brown skin (absolutely identical complexion in both pictures), tight black curls under the broad yellow headband, gold football jersey with dark green V collar on mint background. Keep deep brown melanin-rich skin tone for both lit and shaded areas, retain vibrant warm skin shadows.
BOTTOM LEFT = image 3 (Ravi grinning). BOTTOM RIGHT = image 4 (Ravi scratching head, sheepish grin and sweat drop). In BOTH portraits Ravi is a man of South Asian heritage with warm medium brown skin. Preserve his cheek mole, swept wavy blue-black hair, tailored dark navy blazer with red piping and red-gold striped tie on pastel yellow ground. Use identical warm brown skin tone on his face, ears, neck and hand in both expressions.
Do not lighten skin in the right column. Skin color must be rich brown in all four panels with the woman slightly darker than the man. Absolutely no typography or logos or extra shapes.
```
