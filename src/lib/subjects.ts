// 大学常见课程预设（面向大一新生，可按需选择或自定义）
export interface CoursePreset {
  name: string;
  category: string;
  desc: string;
  tags: string;
}

export const COURSE_PRESETS: CoursePreset[] = [
  { name: '高等数学', category: '数学', desc: '极限、连续、导数与微分、积分、微分方程', tags: '理工科大一必修' },
  { name: '线性代数', category: '数学', desc: '行列式、矩阵、线性方程组、特征值、二次型', tags: '理工/经管' },
  { name: '概率论与数理统计', category: '数学', desc: '随机事件、概率、随机变量、分布、数理统计', tags: '大一下/大二' },
  { name: '离散数学', category: '数学', desc: '命题逻辑、集合、关系、图论、数理逻辑', tags: '计算机专业' },
  { name: '大学英语', category: '语言', desc: '四级核心词汇、语法、阅读、翻译、写作', tags: '四级备考' },
  { name: '大学物理', category: '物理', desc: '力学、电磁学、热学、波动与光学、原子物理', tags: '理工科必修' },
  { name: '大学物理实验', category: '物理', desc: '实验原理、仪器使用、误差分析、数据处理', tags: '必修实践' },
  { name: '程序设计基础', category: '计算机', desc: 'C/C++/Python 基础语法、流程控制、函数、数组、指针', tags: '编程入门' },
  { name: '数据结构', category: '计算机', desc: '线性表、栈、队列、树、图、排序、查找', tags: '大二' },
  { name: '计算机科学导论', category: '计算机', desc: '计算机组成、操作系统、网络、数据结构入门、算法', tags: '信息素养' },
  { name: '数字逻辑', category: '计算机', desc: '逻辑门、组合逻辑、时序逻辑、进制与编码', tags: '计算机/电子' },
  { name: '微观经济学', category: '经管', desc: '供需、弹性、消费者理论、生产者理论、市场结构', tags: '经管大一大二' },
  { name: '宏观经济学', category: '经管', desc: '国民收入、失业通胀、财政货币政策、经济增长', tags: '经管' },
  { name: '会计学原理', category: '经管', desc: '会计要素、借贷记账、凭证账簿、报表', tags: '财会入门' },
  { name: '管理学原理', category: '经管', desc: '计划、组织、领导、控制、决策、激励', tags: '经管' },
  { name: '无机化学', category: '化学', desc: '原子结构、化学键、酸碱、氧化还原、元素性质', tags: '化学/化工' },
  { name: '有机化学', category: '化学', desc: '有机化合物命名、反应类型、异构、官能团', tags: '化学/药学' },
  { name: '普通生物学', category: '生物', desc: '细胞、遗传、进化、生态、生物化学基础', tags: '生命科学' },
  { name: '基础医学概论', category: '医学', desc: '人体解剖、生理、病理、药理基础概念', tags: '医学生' },
  { name: '心理学导论', category: '人文社科', desc: '认知、情绪、人格、社会心理、心理研究方法', tags: '通识' },
  { name: '法学概论', category: '人文社科', desc: '法律体系、宪法、民法、刑法、诉讼法基础', tags: '通识' },
  { name: '思想道德与法治', category: '思政', desc: '思想道德、价值观、法治观念与基本法律', tags: '大一必修' },
  { name: '中国近现代史纲要', category: '思政', desc: '近代中华民族奋斗史、近现代史重大事件', tags: '思政必修' },
  { name: '马克思主义基本原理', category: '思政', desc: '唯物辩证法、认识论、历史唯物主义、政治经济学', tags: '思政必修' },
];