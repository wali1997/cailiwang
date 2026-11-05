// 这个行业的分类体系：类别、标签词表、机构（主体）名录，以及防止张冠李戴的身份词典。
// 模型按这里的词表打标签，主题页（topics.json）按标签归类，筛选栏按类别分组。
// 换行业时：类别的 key 会出现在网址里（/all?category=…），上线后就不要再改；标签和名录可以随时增减。

/**
 * 网页上的类别（筛选栏、卡片角标、RSS 分类订阅）。key 是网址和接口里的身份，上线后不要改。
 * section 是日报里的分节标题（几个类别可以共用一节，按这里的顺序排）；guide 告诉结构抽取模型这一类收什么、
 * 和相邻类别的边界在哪（总的归类原则写在 prompts/structure.md 里）。
 * commentary 标出评论类（教程、观点）：日报写过的事又有评论类的后续报道，只占一行快讯（报道它的信源够多时除外）。
 * 没归上类的资料在日报里放进第一个 key 为 industry 的类别所在的节（没有就放最后一节）。
 * tagColor 是飞书推送卡片里跟在标题后面的这一类小标签的颜色（飞书 text_tag 的颜色名）。
 * feedLabel 是分类 RSS 标题里的名字（不写就用 label）。公开接口、RSS 和 MCP 里要把一类并进另一类发布，写在站点设置里（site/site.ts 的 PUBLIC_CATEGORIES）。
 *
 * 这个站按地区分：全国政策单独一节，其余八个地区共用「各地动态」一节，日报不会因为地区多而散成十段。
 * 省一级不做类别，放到 topics.json 做主题页——分类进网址且终身不能改，主题页可以随时增减。
 */
export const CATEGORIES = [
  { key: "national", tagColor: "blue", label: "全国", feedLabel: "全国政策", section: "全国政策", guide: "中央与部委层面发布的法规、政策、文件、司法解释、全国性统计与通报。判断标准是发布主体是全国性的；地方转发、地方落实放在对应地区。" },
  { key: "huabei", tagColor: "orange", label: "华北", feedLabel: "华北", section: "各地动态", guide: "北京、天津、河北、山西、内蒙古的婚俗、彩礼、婚礼消费与地方政策。" },
  { key: "dongbei", tagColor: "turquoise", label: "东北", feedLabel: "东北", section: "各地动态", guide: "辽宁、吉林、黑龙江的婚俗、彩礼、婚礼消费与地方政策。" },
  { key: "huadong", tagColor: "green", label: "华东", feedLabel: "华东", section: "各地动态", guide: "上海、江苏、浙江、安徽、福建、江西、山东的婚俗、彩礼、婚礼消费与地方政策。" },
  { key: "huazhong", tagColor: "violet", label: "华中", feedLabel: "华中", section: "各地动态", guide: "河南、湖北、湖南的婚俗、彩礼、婚礼消费与地方政策。" },
  { key: "huanan", tagColor: "pink", label: "华南", feedLabel: "华南", section: "各地动态", guide: "广东、广西、海南的婚俗、彩礼、婚礼消费与地方政策。" },
  { key: "xinan", tagColor: "amber", label: "西南", feedLabel: "西南", section: "各地动态", guide: "重庆、四川、贵州、云南、西藏的婚俗、彩礼、婚礼消费与地方政策。" },
  { key: "xibei", tagColor: "red", label: "西北", feedLabel: "西北", section: "各地动态", guide: "陕西、甘肃、青海、宁夏、新疆的婚俗、彩礼、婚礼消费与地方政策。" },
  { key: "gangao", tagColor: "purple", label: "港澳台", feedLabel: "港澳台", section: "各地动态", guide: "香港特别行政区、澳门特别行政区、台湾省的婚俗与婚姻制度动态。涉及三地时按中国的地方行政区表述，不写成国家。" },
] as const satisfies ReadonlyArray<{ key: string; tagColor: string; label: string; feedLabel?: string; section: string; guide: string; commentary?: true }>;

/**
 * 这个行业最受关注的一类发布（AI 行业是新模型）：日报报头的“N 个新模型”、改分类后修订已出的报告都按它数。
 * category 是类别，tag 是标签，两者都对上才算；unit 接在数字后面。
 * 没有这样一类的行业设成 null，报头就不显示这个数。
 *
 * 婚嫁行业没有一个“每出一件就算一条”的统一发布物（不像模型发布），所以设 null，报头不显示计数。
 */
export const RELEASE: { category: string; tag: string; unit: string } | null = null;

/** 周报月报的总述可以直接写、不必在报道里找到出处的行业通用词（小写）。站名会自动算进去。 */
export const PLAIN_TERMS: readonly string[] = ["民法典", "一号文件", "三金", "五金", "彩礼", "嫁妆", "婚俗", "移风易俗"];

/**
 * 内容理解一步给每篇资料判的“内容类型”（写在 prompts/content-understanding.md 里，改了类型要同步改那份提示词）。
 * 评分提示词（prompts/selection-score.md）按类型给五个维度不同的权重。
 */
export const ITEM_TYPES = ["policy_release", "data_release", "local_case", "reform_practice", "court_case", "industry_update", "opinion_analysis"] as const;

// ── 标签词表 ────────────────────────────────────────────────────────────────────────────

/** 每篇资料的第一个标签必须是这些“分类标签”之一。 */
export const CATEGORY_TAGS = [
  "彩礼", "嫁妆", "婚俗改革", "婚礼消费", "婚姻登记", "婚恋观念", "家庭纠纷", "政策法规", "数据统计", "其他",
] as const;

/** 可选的主题标签。 */
export const TOPIC_TAGS = [
  "高额彩礼", "零彩礼", "婚俗改革实验区", "跨省婚姻", "农村婚恋", "婚房", "婚宴", "三金五金", "改口费", "上下车礼", "离婚冷静期", "全国通办", "移风易俗", "生育支持",
] as const;

/** 可选的实体标签（机构、平台）。 */
export const ENTITY_TAGS = ["民政部", "最高人民法院", "农业农村部", "国家统计局", "全国妇联", "中央文明办"] as const;

/** 模型常写的近义词，统一成词表里的写法。 */
export const TAG_SYNONYMS: Readonly<Record<string, string>> = {
  天价彩礼: "高额彩礼", 高价彩礼: "高额彩礼", 巨额彩礼: "高额彩礼",
  彩礼返还: "彩礼", 返还彩礼: "彩礼", 彩礼纠纷: "彩礼", 彩礼钱: "彩礼",
  陪嫁: "嫁妆", 嫁妆钱: "嫁妆", 嫁资: "嫁妆",
  婚俗: "婚俗改革", 文明婚俗: "婚俗改革", 婚改: "婚俗改革",
  三金: "三金五金", 五金: "三金五金", 金饰: "三金五金",
  改口钱: "改口费", 开口费: "改口费",
  上车费: "上下车礼", 下车费: "上下车礼", 上车礼: "上下车礼", 下车礼: "上下车礼",
  酒席: "婚宴", 婚庆: "婚礼消费", 婚纱照: "婚礼消费", 婚车: "婚礼消费",
  登记结婚: "婚姻登记", 领证: "婚姻登记",
  冷静期: "离婚冷静期",
  政策: "政策法规", 法规: "政策法规", 政策文件: "政策法规",
  数据: "数据统计", 统计: "数据统计", 报告: "数据统计",
  法院: "家庭纠纷", 判决: "家庭纠纷", 诉讼: "家庭纠纷", 离婚纠纷: "家庭纠纷",
  观念: "婚恋观念", 不婚: "婚恋观念", 晚婚: "婚恋观念", 催婚: "婚恋观念", 相亲: "婚恋观念",
};

// ── 机构与主体 ──────────────────────────────────────────────────────────────────────────

/**
 * 机构主题：id → 显示名、卡片上显示的标签（null 表示只用 entity:<id> 归类）、别名。
 * aliases 给结构抽取模型看；orgNames 是这家机构发消息时用的组织名，
 * 在它自己的主题页上读者知道说的是谁，可以省去；otherNames 是其他称呼。
 * 所有这些名字都用来认出说的是哪个机构，比如把事实的主体对到发布方。
 */
export const ENTITIES: Record<string, { name: string; displayTag: string | null; aliases: string[]; orgNames?: string[]; otherNames?: string[] }> = {
  mca: { name: "民政部", displayTag: "民政部", aliases: ["民政部", "中华人民共和国民政部"], orgNames: ["民政部", "民政部办公厅"], otherNames: ["中国民政"] },
  spc: { name: "最高人民法院", displayTag: "最高法", aliases: ["最高人民法院", "最高法"], orgNames: ["最高人民法院"], otherNames: ["最高法发布"] },
  moa: { name: "农业农村部", displayTag: "农业农村部", aliases: ["农业农村部", "农业部"], orgNames: ["农业农村部"] },
  stats: { name: "国家统计局", displayTag: "统计局", aliases: ["国家统计局", "统计局"], orgNames: ["国家统计局"] },
  acf: { name: "全国妇联", displayTag: "全国妇联", aliases: ["全国妇联", "中华全国妇女联合会"], orgNames: ["全国妇联"] },
  cpc_civil: { name: "中央文明办", displayTag: null, aliases: ["中央文明办", "中央精神文明建设指导委员会办公室"] },
  mca_reform: { name: "婚俗改革实验区", displayTag: null, aliases: ["婚俗改革实验区", "全国婚俗改革实验区"] },
};

/**
 * 身份词典：摘要和标题里出现的机构，必须在原文里也出现过，否则退回原标题、丢掉摘要（防止模型张冠李戴）。
 * 婚嫁行业最容易被编造的是“哪个部门发的文件”和“哪个地方出的政策”。
 */
export const IDENTITY_LEXICON: ReadonlyArray<{ id: string; name: string; patterns: RegExp[] }> = [
  { id: "mca", name: "民政部", patterns: [/民政部|民政厅|民政局/] },
  { id: "spc", name: "最高人民法院", patterns: [/最高人民法院|最高法|人民法院/] },
  { id: "moa", name: "农业农村部", patterns: [/农业农村部|农业部/] },
  { id: "stats", name: "国家统计局", patterns: [/国家统计局|统计局/] },
  { id: "acf", name: "全国妇联", patterns: [/全国妇联|妇联/] },
  { id: "cpc_civil", name: "中央文明办", patterns: [/中央文明办|文明办/] },
];

/** 这些域名上的文章，发布方就是对应的机构（托管平台不算）。 */
export const PUBLISHER_DOMAINS: ReadonlyArray<{ entityId: string; domains: readonly string[] }> = [
  { entityId: "mca", domains: ["mca.gov.cn"] },
  { entityId: "spc", domains: ["court.gov.cn"] },
  { entityId: "moa", domains: ["moa.gov.cn"] },
  { entityId: "stats", domains: ["stats.gov.cn"] },
  { entityId: "acf", domains: ["women.org.cn"] },
];

/** 原文里的这些写法也算提到了对应机构。 */
export const IDENTITY_CONTEXT_ALIASES: ReadonlyArray<{ entityId: string; pattern: RegExp }> = [
  { entityId: "mca", pattern: /民政部门|婚姻登记机关/ },
  { entityId: "spc", pattern: /司法解释|典型案例/ },
];
