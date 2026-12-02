export type PersonaId = 'boss' | 'ceo' | 'hr' | 'colleague' | 'girlfriend';

export interface PersonaDef {
  id: PersonaId;
  title: string;
  defaultName: string;
  maxHp: number;
  bodyTexture: string;
  minionTexture: string;
  bgTexture: string;
  capeColor: number;
  accentColor: number;
  leftPartName: string;
  rightPartName: string;
  specialMechanic: 'heavyPierce' | 'ceoVaultHeal' | 'hrSealSp' | 'colleagueDecoy' | 'girlfriendReflect';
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
    capeColor: 0x831843,
    accentColor: 0xf472b6,
    leftPartName: '冷戰結界儀',
    rightPartName: '情緒增幅器',
    specialMechanic: 'girlfriendReflect',
    quotes: ['隨便你啊!', '我沒生氣!', '不愛我了嗎!', '自己想錯在哪!'],
    hitQuotes: ['你居然敢兇我?!', '別人的男友都...', '我再也不理你了!'],
  },
};
