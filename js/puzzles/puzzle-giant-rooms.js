/* 石巨人之廳各房的盤面資料。規則在 puzzle-giant.js。 */
"use strict";
const PuzzleGiantRooms = ({ ROOM_HEIGHT, checkBodySlots, allPowerValid }) => {

  /* ── 房間定義（第 2、3、4、5、7、8 房） ── */
  const ROOMS = {
    "2": {
      id: "2",
      name: "頭身腳",
      tier: "learn",
      summary: "裝好頭、身、腳三塊部件，拉下喚醒桿讓石巨人站起來扛你過深谷。",
      width: 1650,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "east",
      exitPoint: { x: 1480, y: 470, label: "對岸出口" },
      islands: {
        floor: { id: "floor", label: "西岸台", x1: 40, x2: 1190, y: 470, level: 0, home: { x: 590, y: 470 } },
        east:  { id: "east",  label: "東岸台", x1: 1360, x2: 1610, y: 470, level: 0, home: null },
      },
      edges: [
        { from: "floor", to: "east", kind: "bridge", dy: 0, open: s => !!s.seen.awake && checkBodySlots(ROOMS["2"], s).ok },
        { from: "east", to: "floor", kind: "bridge", dy: 0, open: s => !!s.seen.awake && checkBodySlots(ROOMS["2"], s).ok },
      ],
      items: {
        foot: { id: "foot", kind: "body", label: "腳石", motif: "foot", home: "floor", x: 400 },
        body: { id: "body", kind: "body", label: "身石", motif: "core", home: "floor", x: 495 },
        head: { id: "head", kind: "body", label: "頭石", motif: "crown", home: "floor", x: 590 },
      },
      slots: {
        slot_foot: { id: "slot_foot", kind: "body", label: "下槽", silhouette: "foot",  want: "foot", island: "floor", x: 715, y: 470, open: () => true, accepts: (it) => ROOMS["2"].items[it]?.kind === "body" },
        slot_body: { id: "slot_body", kind: "body", label: "中槽", silhouette: "core",  want: "body", island: "floor", x: 840, y: 470, open: () => true, accepts: (it) => ROOMS["2"].items[it]?.kind === "body" },
        slot_head: { id: "slot_head", kind: "body", label: "上槽", silhouette: "crown", want: "head", island: "floor", x: 970, y: 470, open: () => true, accepts: (it) => ROOMS["2"].items[it]?.kind === "body" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 1100, y: 470 },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 270, y: 470, isReset: true },
      },
      routes: [
        { from: [590, 470], to: [970, 470], label: "搬運" },
        { from: [1100, 470], to: [1480, 470], label: "巨人過谷" },
      ],
      solvedCheck: (s) => s.island === "east" && !!s.seen.awake && checkBodySlots(ROOMS["2"], s).ok,
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 3,
      hints: {
        start: "部件外框一樣大，看浮雕與巨人伸手的位置。",
        done: "石巨人起身搭橋，順利越過深谷。",
      },
    },

    "3": {
      id: "3",
      name: "動力爐",
      tier: "learn",
      summary: "裝對身石露出兩個動力槽：金框圓槽必填，方槽選填。",
      width: 1400,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1330, y: 470, label: "石門出口" },
      islands: {
        floor: { id: "floor", label: "爐前廳", x1: 40, x2: 1360, y: 470, level: 0, home: { x: 550, y: 470 } },
        exit:  { id: "exit",  label: "門外",   x1: 1290, x2: 1360, y: 470, level: 0, home: null, isExit: true },
      },
      edges: [
        { from: "floor", to: "exit", kind: "door", dy: 0, open: s => !!s.seen.awake && s.at.body === "slot_body" && allPowerValid(ROOMS["3"], s) },
      ],
      items: {
        body:      { id: "body",      kind: "body",  label: "身石",   motif: "core", home: "floor", x: 370 },
        gauge:     { id: "gauge",     kind: "power", label: "三刻石", shape: "round",  value: 3, stamp: "tick3", home: "floor", x: 550 },
        gauge_alt: { id: "gauge_alt", kind: "power", label: "三刻石", shape: "round",  value: 3, stamp: "tick3", home: "floor", x: 465 },
        name:      { id: "name",      kind: "power", label: "日徽石", shape: "square", emblem: "sun", stamp: "seal", home: "floor", x: 640 },
      },
      slots: {
        slot_body:       { id: "slot_body",       kind: "body",  label: "中槽", silhouette: "core", want: "body", island: "floor", x: 740, y: 470, open: () => true, accepts: (it) => ROOMS["3"].items[it]?.kind === "body" },
        slot_gold_round: { id: "slot_gold_round", kind: "power", label: "圓槽", shape: "round",  wantStamp: "tick3", required: true,  island: "floor", x: 870, y: 470, parentSlot: "slot_body", parentWant: "body", open: s => s.at.body === "slot_body", accepts: (it) => ROOMS["3"].items[it]?.kind === "power" },
        slot_square:     { id: "slot_square",     kind: "power", label: "方槽", shape: "square", wantStamp: "seal",  required: false, island: "floor", x: 980, y: 470, parentSlot: "slot_body", parentWant: "body", open: s => s.at.body === "slot_body", accepts: (it) => ROOMS["3"].items[it]?.kind === "power" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 1130, y: 470 },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 270, y: 470, isReset: true },
      },
      routes: [
        { from: [550, 470], to: [870, 470], label: "填槽" },
        { from: [1130, 470], to: [1330, 470], label: "開門離開" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.seen.awake && s.at.body === "slot_body" && allPowerValid(ROOMS["3"], s),
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 4,
      hints: {
        start: "先放好中槽露出動力槽；金框的一定要裝。",
        done: "動力爐點亮，石門開啟。",
      },
    },

    "4": {
      id: "4",
      name: "報路鳥",
      tier: "hard",
      summary: "每座已亮平台都有鳥鈴繩；鳥只停刻紋石，飛過素石時會帶回遠處線索。",
      width: 1600,
      height: ROOM_HEIGHT,
      startIsland: "west",
      exitIsland: "exit",
      exitPoint: { x: 1560, y: 240, label: "高台出口" },
      bird: {
        start: { x: 336, y: 358 },
        end: { x: 1470, y: 190 },
        perches: {
          west:   { x: 336, y: 358 },
          step_1: { x: 1046, y: 243 },
          step_2: { x: 1216, y: 128 },
        },
        nodes: [
          { slot: "slot_1", island: "west",   x: 880, y: 368 },
          { slot: "slot_2", island: "step_1", x: 960, y: 253 },
          { slot: "slot_3", island: "step_2", x: 1120, y: 138 },
        ],
      },
      islands: {
        west:   { id: "west",   label: "下層起台", x1: 40,   x2: 1100, y: 470, level: 0, home: { x: 620, y: 470 } },
        step_1: { id: "step_1", label: "暗台一",   x1: 900,  x2: 1100, y: 355, level: 1, home: null, darkSlot: "slot_1" },
        step_2: { id: "step_2", label: "暗台二",   x1: 1050, x2: 1310, y: 240, level: 2, home: null, darkSlot: "slot_2" },
        east:   { id: "east",   label: "對岸台",   x1: 1310, x2: 1600, y: 240, level: 2, home: null, darkSlot: "slot_3" },
        exit:   { id: "exit",   label: "門外",     x1: 1500, x2: 1600, y: 240, level: 2, home: null, isExit: true },
      },
      edges: [
        { from: "west",   to: "step_1", kind: "jump", dy: -115, open: s => !!s.seen.birdLit?.slot_1 },
        { from: "step_1", to: "west",   kind: "jump", dy: 115,  open: () => true },
        { from: "step_1", to: "step_2", kind: "jump", dy: -115, open: s => !!s.seen.birdLit?.slot_2 },
        { from: "step_2", to: "step_1", kind: "jump", dy: 115,  open: () => true },
        { from: "step_2", to: "east",   kind: "jump", dy: 0,    open: s => !!s.seen.birdLit?.slot_3 },
        { from: "east",   to: "step_2", kind: "jump", dy: 0,    open: () => true },
        { from: "east",   to: "exit",   kind: "door", dy: 0,    open: s => !!(s.seen.birdLit?.slot_1 && s.seen.birdLit?.slot_2 && s.seen.birdLit?.slot_3) },
      ],
      items: {
        glyph_1: { id: "glyph_1", kind: "glyph", label: "足紋石", motif: "foot",  carved: true,  glyph: "foot",  home: "west", x: 620 },
        glyph_2: { id: "glyph_2", kind: "glyph", label: "核紋石", motif: "core",  carved: true,  glyph: "core",  home: "west", x: 695 },
        glyph_3: { id: "glyph_3", kind: "glyph", label: "冠紋石", motif: "crown", carved: true,  glyph: "crown", home: "west", x: 770 },
        blank_1: { id: "blank_1", kind: "glyph", label: "素石甲", motif: "blank", carved: false, glyph: null,    home: "west", x: 470 },
        blank_2: { id: "blank_2", kind: "glyph", label: "素石乙", motif: "blank", carved: false, glyph: null,    home: "west", x: 545 },
      },
      slots: {
        slot_1: { id: "slot_1", kind: "glyph", label: "石座一", silhouette: "foot",  wantGlyph: "foot",  peekInfo: "暗台一（中紋）", island: "west",   x: 880, y: 470, open: () => true, accepts: (it) => ROOMS["4"].items[it]?.kind === "glyph" },
        slot_2: { id: "slot_2", kind: "glyph", label: "石座二", silhouette: "core",  wantGlyph: "core",  peekInfo: "暗台二（上紋）", island: "step_1", x: 960, y: 355, open: s => !!s.seen.birdLit?.slot_1, accepts: (it) => ROOMS["4"].items[it]?.kind === "glyph" },
        slot_3: { id: "slot_3", kind: "glyph", label: "石座三", silhouette: "crown", wantGlyph: "crown", peekInfo: "對岸高台出口",   island: "step_2", x: 1120, y: 240, open: s => !!s.seen.birdLit?.slot_2, accepts: (it) => ROOMS["4"].items[it]?.kind === "glyph" },
      },
      mechs: {
        bell_w: { id: "bell_w", type: "bell", label: "鳥鈴繩", island: "west",   x: 370, y: 470, isBirdBell: true, controls: "bird_perch" },
        bell_1: { id: "bell_1", type: "bell", label: "鳥鈴繩", island: "step_1", x: 1070, y: 355, isBirdBell: true, controls: "bird_perch_1" },
        bell_2: { id: "bell_2", type: "bell", label: "鳥鈴繩", island: "step_2", x: 1240, y: 240, isBirdBell: true, controls: "bird_perch_2" },
        reset:  { id: "reset",  type: "bell", label: "歸位鈴", island: "west",   x: 260, y: 470, isReset: true },
      },
      routes: [
        { from: [336, 358], to: [880, 368], label: "起飛" },
        { from: [880, 368], to: [960, 253], label: "點亮" },
        { from: [960, 253], to: [1120, 138], label: "點亮" },
        { from: [1120, 138], to: [1470, 190], label: "抵達" },
      ],
      solvedCheck: (s) => s.island === "exit" &&
        s.at.glyph_1 === "slot_1" && s.at.glyph_2 === "slot_2" && s.at.glyph_3 === "slot_3" &&
        !!(s.seen.birdLit?.slot_1 && s.seen.birdLit?.slot_2 && s.seen.birdLit?.slot_3),
      destinationsCount: 4,
      mechanismsCount: 3,
      itemsCount: 5,
      hints: {
        start: "放上石塊後就在本層拉鈴繩；素石不點亮，但會飛去窺見下一處。",
        done: "三處刻紋全亮，報路鳥引出高台之路。",
      },
    },

    "5": {
      id: "5",
      name: "退件",
      tier: "hard",
      summary: "兩圓槽共推一根壓力針落入綠區，方槽對上胸口半截徽記。",
      width: 1480,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1420, y: 470, label: "石門出口" },
      gauge: {
        slots: ["slot_1", "slot_2"],
        emblemSlot: "slot_3",
        min: 5,
        max: 6,
        scaleMax: 8,
        cx: 1230,
        cy: 240,
        emblem: "sun",
      },
      islands: {
        floor: { id: "floor", label: "試爐廳", x1: 40, x2: 1440, y: 470, level: 0, home: { x: 690, y: 470 } },
        exit:  { id: "exit",  label: "門外",   x1: 1380, x2: 1440, y: 470, level: 0, home: null, isExit: true },
      },
      edges: [
        { from: "floor", to: "exit", kind: "door", dy: 0, open: s => !!s.seen.awake && allPowerValid(ROOMS["5"], s) },
      ],
      items: {
        g_2:    { id: "g_2",    kind: "power", label: "二刻石", shape: "round",  value: 2, home: "floor", x: 510 },
        g_3:    { id: "g_3",    kind: "power", label: "三刻石", shape: "round",  value: 3, home: "floor", x: 600 },
        g_5:    { id: "g_5",    kind: "power", label: "五刻石", shape: "round",  value: 5, home: "floor", x: 420 },
        n_ok:   { id: "n_ok",   kind: "power", label: "日徽石", shape: "square", emblem: "sun", chipped: false, home: "floor", x: 780 },
        n_chip: { id: "n_chip", kind: "power", label: "缺角石", shape: "square", emblem: "sun", chipped: true,  home: "floor", x: 690 },
      },
      slots: {
        slot_1: { id: "slot_1", kind: "power", label: "左圓槽", shape: "round",  required: true, island: "floor", x: 880, y: 470, open: () => true, accepts: (it) => ROOMS["5"].items[it]?.kind === "power" },
        slot_2: { id: "slot_2", kind: "power", label: "右圓槽", shape: "round",  required: true, island: "floor", x: 995, y: 470, open: () => true, accepts: (it) => ROOMS["5"].items[it]?.kind === "power" },
        slot_3: { id: "slot_3", kind: "power", label: "方槽",   shape: "square", required: true, wantEmblem: "sun", island: "floor", x: 1110, y: 470, open: () => true, accepts: (it) => ROOMS["5"].items[it]?.kind === "power" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 1230, y: 470 },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 270, y: 470, isReset: true },
      },
      routes: [
        { from: [690, 470], to: [995, 470], label: "填爐" },
        { from: [1230, 470], to: [1420, 470], label: "開門離開" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.seen.awake && allPowerValid(ROOMS["5"], s),
      destinationsCount: 4,
      mechanismsCount: 1,
      itemsCount: 5,
      hints: {
        start: "看刻痕與指針綠區，也要核對胸口半截徽記；拉桿看哪裡退件。",
        done: "壓力針落綠區、徽記相合，石門開啟。",
      },
    },

    "7": {
      id: "7",
      name: "兩個巨人",
      tier: "mixed",
      summary: "部件共用：先組下方巨人壓下永久門閂，再拆件組上方巨人扛你上出口。",
      width: 1700,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1660, y: 240, label: "上層出口" },
      islands: {
        floor: { id: "floor", label: "工地底層", x1: 40,   x2: 1540, y: 470, level: 0, home: { x: 815, y: 470 } },
        upper: { id: "upper", label: "上層門台", x1: 1540, x2: 1700, y: 240, level: 2, home: null },
        exit:  { id: "exit",  label: "門外",     x1: 1640, x2: 1700, y: 240, level: 2, home: null, isExit: true },
      },
      edges: [
        { from: "upper", to: "floor", kind: "jump", dy: 230, open: () => true },
        { from: "upper", to: "exit",  kind: "door", dy: 0,   open: s => !!s.on.latch_down },
      ],
      items: {
        foot: { id: "foot", kind: "body", label: "腳石",   motif: "foot",  home: "floor", x: 732 },
        body: { id: "body", kind: "body", label: "身石",   motif: "core",  home: "floor", x: 800 },
        head: { id: "head", kind: "body", label: "頭石",   motif: "crown", home: "floor", x: 868 },
        bag:  { id: "bag",  kind: "body", label: "工具袋", motif: "hook",  home: "floor", x: 200 },
      },
      slots: {
        low_foot: { id: "low_foot", kind: "body", giant: "low", label: "下槽", silhouette: "foot",  want: "foot", island: "floor", x: 435, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        low_body: { id: "low_body", kind: "body", giant: "low", label: "中槽", silhouette: "core",  want: "body", island: "floor", x: 550, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        low_head: { id: "low_head", kind: "body", giant: "low", label: "上槽", silhouette: "crown", want: "head", island: "floor", x: 665, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        up_foot:  { id: "up_foot",  kind: "body", giant: "up",  label: "下槽", silhouette: "foot",  want: "foot", island: "floor", x: 935, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        up_body:  { id: "up_body",  kind: "body", giant: "up",  label: "中槽", silhouette: "core",  want: "body", island: "floor", x: 1050, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
        up_head:  { id: "up_head",  kind: "body", giant: "up",  label: "上槽", silhouette: "crown", want: "head", island: "floor", x: 1165, y: 470, open: () => true, accepts: (it) => ROOMS["7"].items[it]?.kind === "body" },
      },
      mechs: {
        wake_low: { id: "wake_low", type: "lever", label: "下喚醒桿", island: "floor", x: 295, y: 470, giant: "low" },
        wake_up:  { id: "wake_up",  type: "lever", label: "上喚醒桿", island: "floor", x: 1330, y: 470,  giant: "up" },
        reset:    { id: "reset",    type: "bell",  label: "歸位鈴",   island: "floor", x: 1440, y: 470, isReset: true },
      },
      latchPoint: { x: 176, y: 250, label: "門閂" },
      routes: [
        { from: [800, 470], to: [550, 470], label: "組下" },
        { from: [800, 470], to: [1050, 470], label: "移上" },
        { from: [1330, 470], to: [1590, 240], label: "扛上出口" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.on.latch_down,
      destinationsCount: 7,
      mechanismsCount: 2,
      itemsCount: 4,
      hints: {
        start: "先組下方巨人壓下門閂（永久扣住），再拆件組上方巨人上去。",
        done: "門閂扣住，乘上方巨人直達出口。",
      },
    },

    "8": {
      id: "8",
      name: "起身",
      tier: "mixed",
      summary: "組對三部位露出動力槽；兩圓共推壓力針入綠區、方槽對半截徽記。",
      width: 1700,
      height: ROOM_HEIGHT,
      startIsland: "floor",
      exitIsland: "exit",
      exitPoint: { x: 1648, y: 240, label: "高廊出口" },
      gauge: {
        slots: ["pwr_foot", "pwr_head"],
        emblemSlot: "pwr_body",
        min: 5,
        max: 6,
        scaleMax: 8,
        cx: 1100,
        cy: 170,
        emblem: "sun",
      },
      islands: {
        floor: { id: "floor", label: "廳底",   x1: 40,   x2: 1420, y: 470, level: 0, home: { x: 445, y: 470 } },
        mid:   { id: "mid",   label: "工架",   x1: 915,  x2: 1290, y: 355, level: 1, home: null },
        east:  { id: "east",  label: "對岸廊", x1: 1420, x2: 1700, y: 240, level: 2, home: null },
        exit:  { id: "exit",  label: "門外",   x1: 1640, x2: 1700, y: 240, level: 2, home: null, isExit: true },
      },
      edges: [
        { from: "floor", to: "mid",  kind: "jump",   dy: -115, open: () => true },
        { from: "mid",   to: "floor", kind: "jump",  dy: 115,  open: () => true },
        { from: "mid",   to: "east", kind: "bridge", dy: -115, open: s => !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s) },
        { from: "east",  to: "mid",  kind: "bridge", dy: 115,  open: s => !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s) },
        { from: "east",  to: "exit", kind: "door",   dy: 0,    open: s => !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s) },
      ],
      items: {
        foot: { id: "foot", kind: "body",  label: "腳石",   motif: "foot",  home: "floor", x: 360 },
        body: { id: "body", kind: "body",  label: "身石",   motif: "core",  home: "floor", x: 445 },
        head: { id: "head", kind: "body",  label: "頭石",   motif: "crown", home: "floor", x: 530 },
        g_1:  { id: "g_1",  kind: "power", label: "一刻石", shape: "round",  value: 1, home: "floor", x: 985 },
        g_3:  { id: "g_3",  kind: "power", label: "三刻石", shape: "round",  value: 3, home: "floor", x: 1070 },
        g_4:  { id: "g_4",  kind: "power", label: "四刻石", shape: "round",  value: 4, home: "floor", x: 1155 },
        n_ok: { id: "n_ok", kind: "power", label: "日徽石", shape: "square", emblem: "sun", chipped: false, home: "floor", x: 1240 },
      },
      slots: {
        slot_foot: { id: "slot_foot", kind: "body", label: "下槽", silhouette: "foot",  want: "foot", island: "floor", x: 610, y: 470, open: () => true, accepts: (it) => ROOMS["8"].items[it]?.kind === "body" },
        slot_body: { id: "slot_body", kind: "body", label: "中槽", silhouette: "core",  want: "body", island: "floor", x: 720, y: 470, open: () => true, accepts: (it) => ROOMS["8"].items[it]?.kind === "body" },
        slot_head: { id: "slot_head", kind: "body", label: "上槽", silhouette: "crown", want: "head", island: "floor", x: 835, y: 470, open: () => true, accepts: (it) => ROOMS["8"].items[it]?.kind === "body" },
        pwr_foot:  { id: "pwr_foot",  kind: "power", label: "圓槽甲", shape: "round",  required: true, island: "mid", x: 980, y: 355, parentSlot: "slot_foot", parentWant: "foot", open: s => s.at.foot === "slot_foot", accepts: (it) => ROOMS["8"].items[it]?.kind === "power" },
        pwr_body:  { id: "pwr_body",  kind: "power", label: "方槽",   shape: "square", required: true, wantEmblem: "sun", island: "mid", x: 1100, y: 355, parentSlot: "slot_body", parentWant: "body", open: s => s.at.body === "slot_body", accepts: (it) => ROOMS["8"].items[it]?.kind === "power" },
        pwr_head:  { id: "pwr_head",  kind: "power", label: "圓槽乙", shape: "round",  required: true, island: "mid", x: 1220, y: 355, parentSlot: "slot_head", parentWant: "head", open: s => s.at.head === "slot_head", accepts: (it) => ROOMS["8"].items[it]?.kind === "power" },
      },
      mechs: {
        wake:  { id: "wake",  type: "lever", label: "喚醒桿", island: "floor", x: 1340, y: 470 },
        reset: { id: "reset", type: "bell",  label: "歸位鈴", island: "floor", x: 260, y: 470, isReset: true },
      },
      routes: [
        { from: [530, 470], to: [720, 470], label: "組身" },
        { from: [720, 470], to: [1100, 355], label: "填爐" },
        { from: [1340, 470], to: [1450, 240], label: "化身通道" },
      ],
      solvedCheck: (s) => s.island === "exit" && !!s.seen.awake && checkBodySlots(ROOMS["8"], s).ok && allPowerValid(ROOMS["8"], s),
      destinationsCount: 7,
      mechanismsCount: 1,
      itemsCount: 7,
      hints: {
        start: "裝對部位露出金框槽；兩圓共推壓力針進綠區，方槽對半截徽記。",
        done: "巨人起身化為高廊通道，出口開啟。",
      },
    },
  };

  return { ROOMS };
};
if (typeof module === "object" && module.exports) module.exports = PuzzleGiantRooms;
else globalThis.PuzzleGiantRooms = PuzzleGiantRooms;
