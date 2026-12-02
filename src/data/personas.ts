export type PersonaId = 'boss' | 'ceo' | 'hr' | 'colleague' | 'girlfriend' | 'blue_camp' | 'green_camp' | 'jiangshi_young';

export interface PuppetRigDef {
  torsoTexture: string;
  leftArmTexture: string;
  rightArmTexture: string;
  headIdleTexture: string;
  headHitTexture: string;
  headAngryTexture: string;
}

export interface PersonaDef {
  id: PersonaId;
  title: string;
  defaultName: string;
  maxHp: number;
  bodyTexture: string;
  minionTexture: string;
  bgTexture: string;
  hasFullBodyArt?: boolean;
  visualScale?: number;
  puppet?: PuppetRigDef;
  capeColor: number;
  accentColor: number;
  leftPartName: string;
  rightPartName: string;
  specialMechanic:
    | 'heavyPierce'
    | 'ceoVaultHeal'
    | 'hrSealSp'
    | 'colleagueDecoy'
    | 'girlfriendReflect'
    | 'blueCampaign'
    | 'greenRally'
    | 'jiangshiYoung';
  quotes: string[];
  hitQuotes: string[];
}

export const PERSONAS: Record<PersonaId, PersonaDef> = {
  boss: {
    id: 'boss',
    title: '慣老闆',
    defaultName: '陳總 / 慣老闆',
    maxHp: 2400,
    bodyTexture: 'boss_mecha',
    minionTexture: 'minion_boss',
    bgTexture: 'bg_battlefield',
    puppet: {
      torsoTexture: 'boss_mecha_torso',
      leftArmTexture: 'boss_mecha_arm_l',
      rightArmTexture: 'boss_mecha_arm_r',
      headIdleTexture: 'boss_head_idle',
      headHitTexture: 'boss_head_hit',
      headAngryTexture: 'boss_head_angry',
    },
    capeColor: 0x1e293b,
    accentColor: 0xdc2626,
    leftPartName: '六管飛彈艙',
    rightPartName: '魔導反應爐',
    specialMechanic: 'heavyPierce',
    quotes: ['週五17:59急件!', '共體時艱好嗎?', '能者多勞懂不懂!', '明天早上八點簡報!'],
    hitQuotes: ['你敢反抗?!', '我要扣你考績!', '試用期不想過了?!'],
  },
  ceo: {
    id: 'ceo',
    title: '小氣 CEO',
    defaultName: '鐵公雞 / 小氣 CEO',
    maxHp: 2600,
    bodyTexture: 'boss_ceo',
    minionTexture: 'minion_ceo',
    bgTexture: 'bg_ceo',
    puppet: {
      torsoTexture: 'boss_ceo_torso',
      leftArmTexture: 'boss_ceo_arm_l',
      rightArmTexture: 'boss_ceo_arm_r',
      headIdleTexture: 'ceo_head_idle',
      headHitTexture: 'ceo_head_hit',
      headAngryTexture: 'ceo_head_angry',
    },
    capeColor: 0x292524,
    accentColor: 0xeab308,
    leftPartName: '黃金保險箱',
    rightPartName: '畫大餅投影機',
    specialMechanic: 'ceoVaultHeal',
    quotes: ['今年沒年終!', '冷氣調 28 度!', '衛生紙自己帶!', '公司明年就上市!'],
    hitQuotes: ['別碰我的錢袋!', '電費很貴知道嗎!', '裁員名單加一!'],
  },
  hr: {
    id: 'hr',
    title: '扣薪 HR',
    defaultName: '扣薪魔 / 刁鑽 HR',
    maxHp: 2300,
    bodyTexture: 'boss_hr',
    minionTexture: 'minion_hr',
    bgTexture: 'bg_hr',
    puppet: {
      torsoTexture: 'boss_hr_torso',
      leftArmTexture: 'boss_hr_arm_l',
      rightArmTexture: 'boss_hr_arm_r',
      headIdleTexture: 'hr_head_idle',
      headHitTexture: 'hr_head_hit',
      headAngryTexture: 'hr_head_angry',
    },
    capeColor: 0x4c0519,
    accentColor: 0xfb7185,
    leftPartName: '考勤打卡鐘',
    rightPartName: '扣薪審判印',
    specialMechanic: 'hrSealSp',
    quotes: ['遲到1分扣半天!', '特休不准請!', '這是責任制!', '考績打丙等!'],
    hitQuotes: ['我要記你曠職!', '假單退回重寫!', '約談警告一次!'],
  },
  colleague: {
    id: 'colleague',
    title: '小報告同事',
    defaultName: '抓耙仔 / 小報告同事',
    maxHp: 2150,
    bodyTexture: 'boss_colleague',
    minionTexture: 'minion_colleague',
    bgTexture: 'bg_colleague',
    puppet: {
      torsoTexture: 'boss_colleague_torso',
      leftArmTexture: 'boss_colleague_arm_l',
      rightArmTexture: 'boss_colleague_arm_r',
      headIdleTexture: 'colleague_head_idle',
      headHitTexture: 'colleague_head_hit',
      headAngryTexture: 'colleague_head_angry',
    },
    capeColor: 0x1f2937,
    accentColor: 0xa855f7,
    leftPartName: '偷拍截圖機',
    rightPartName: '甩鍋擴音器',
    specialMechanic: 'colleagueDecoy',
    quotes: ['主管你看他!', '他剛剛去廁所10分!', '這鍋是他寫的!', '我截圖存證了!'],
    hitQuotes: ['我要跟主管講!', '我都有錄音喔!', '你這樣很不合群!'],
  },
  girlfriend: {
    id: 'girlfriend',
    title: '傲嬌女友',
    defaultName: '情緒勒索女友',
    maxHp: 2250,
    bodyTexture: 'boss_girlfriend',
    minionTexture: 'minion_girlfriend',
    bgTexture: 'bg_girlfriend',
    visualScale: 0.78,
    puppet: {
      torsoTexture: 'boss_girlfriend_torso',
      leftArmTexture: 'boss_girlfriend_arm_l',
      rightArmTexture: 'boss_girlfriend_arm_r',
      headIdleTexture: 'gf_head_idle',
      headHitTexture: 'gf_head_hit',
      headAngryTexture: 'gf_head_angry',
    },
    capeColor: 0x831843,
    accentColor: 0xf472b6,
    leftPartName: '冷戰結界儀',
    rightPartName: '情緒增幅器',
    specialMechanic: 'girlfriendReflect',
    quotes: ['隨便你啊!', '我沒生氣!', '不愛我了嗎!', '自己想錯在哪!'],
    hitQuotes: ['你居然敢兇我?!', '別人的男友都...', '我再也不理你了!'],
  },
  blue_camp: {
    id: 'blue_camp',
    title: '藍營戰將',
    defaultName: '藍營戰將 / 市政菁英',
    maxHp: 2450,
    bodyTexture: 'boss_blue_camp',
    minionTexture: 'minion_ceo',
    bgTexture: 'bg_ceo',
    hasFullBodyArt: true,
    capeColor: 0x1e3a8a,
    accentColor: 0x3b82f6,
    leftPartName: '政見擴音器',
    rightPartName: '剪綵金剪刀',
    specialMechanic: 'blueCampaign',
    quotes: ['這項建設早就規劃好了!', '請看我的政見白皮書!', '數據會說話好嗎!', '剪綵儀式三分鐘後開始!'],
    hitQuotes: ['這一定是斷章取義!', '我的團隊會發新聞稿澄清!', '別打壞我的西裝!'],
  },
  green_camp: {
    id: 'green_camp',
    title: '綠營戰將',
    defaultName: '綠營戰將 / 爆炸頭辯士',
    maxHp: 2450,
    bodyTexture: 'boss_green_camp',
    minionTexture: 'minion_colleague',
    bgTexture: 'bg_colleague',
    hasFullBodyArt: true,
    capeColor: 0x064e3b,
    accentColor: 0x10b981,
    leftPartName: '街頭大聲公',
    rightPartName: '動員應援旗',
    specialMechanic: 'greenRally',
    quotes: ['現場直播講清楚!', '大家站出來聽我說!', '麥克風幫我開大聲一點!', '這題我們直接對決!'],
    hitQuotes: ['別想打斷我的演講!', '支持者都在看著呢!', '爆炸頭不能亂摸!'],
  },
  jiangshi_young: {
    id: 'jiangshi_young',
    title: '年輕殭屍',
    defaultName: '少爺僵屍 / 荒廢義莊',
    maxHp: 1400,
    bodyTexture: 'boss_jiangshi_young_torso',
    minionTexture: 'minion_jiangshi',
    bgTexture: 'bg_yizhuang',
    visualScale: 0.9,
    puppet: {
      torsoTexture: 'boss_jiangshi_young_torso',
      leftArmTexture: 'boss_jiangshi_young_arm_l',
      rightArmTexture: 'boss_jiangshi_young_arm_r',
      headIdleTexture: 'jiangshi_head_idle',
      headHitTexture: 'jiangshi_head_hit',
      headAngryTexture: 'jiangshi_head_angry',
    },
    capeColor: 0x0f172a,
    accentColor: 0x2dd4bf,
    leftPartName: '額頭鎮屍黃符',
    rightPartName: '屍氣護臂',
    specialMechanic: 'jiangshiYoung',
    quotes: ['呼…有人氣的味道…', '本少爺剛起床肚子餓了!', '別躲在供桌後面!', '把你的陽氣交出來!'],
    hitQuotes: ['哎呀！這是桃木劍?!', '誰貼的符這麼痛!', '好膽別跑！'],
  },
};
