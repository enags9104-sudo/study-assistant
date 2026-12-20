import type { Card, Deck, Note, QuizQuestion } from '../types';

export type KbChunkType = 'card' | 'note' | 'question';

export interface KbChunk {
  id: string;
  type: KbChunkType;
  sourceId: string; // 笔记 id / 卡组 id / 题目 id
  sourceName: string; // 笔记标题 / 卡组名 / 主题
  title: string;
  content: string;
}

export interface KbRef {
  type: KbChunkType;
  sourceId: string;
  sourceName: string;
  title: string;
}

const CJK = /[\u4e00-\u9fff\u3400-\u4dbf]+/g;
const ASCII = /[a-z0-9]+/g;

// 轻量分词：英文单词 + 中文单字/二元组（无需词典，体积小、速度快）
function tokenize(text: string): Map<string, number> {
  const map = new Map<string, number>();
  const t = text.toLowerCase();
  const add = (tok: string, w = 1) => map.set(tok, (map.get(tok) || 0) + w);

  for (const m of t.matchAll(ASCII)) add(m[0]);
  for (const seg of t.match(CJK) || []) {
    for (let i = 0; i < seg.length; i++) add(seg[i]);
    for (let i = 0; i < seg.length - 1; i++) add(seg.slice(i, i + 2), 2);
  }
  return map;
}

// 从现有数据构建本地知识库
export function buildKb(decks: Deck[], cards: Card[], notes: Note[], questions: QuizQuestion[]): KbChunk[] {
  const chunks: KbChunk[] = [];
  const deckName = (id: string) => decks.find((d) => d.id === id)?.name || '未命名卡组';

  for (const c of cards) {
    chunks.push({
      id: `card-${c.id}`,
      type: 'card',
      sourceId: c.deckId,
      sourceName: deckName(c.deckId),
      title: c.front.slice(0, 60),
      content: `问题：${c.front}\n答案：${c.back}`,
    });
  }

  for (const n of notes) {
    const sections = n.content.split(/(?=^#{1,3} )/m).filter((s) => s.trim());
    if (sections.length <= 1) {
      chunks.push({
        id: `note-${n.id}`,
        type: 'note',
        sourceId: n.id,
        sourceName: n.title,
        title: n.title,
        content: n.content.slice(0, 1500),
      });
    } else {
      sections.forEach((sec, i) => {
        const heading = sec.match(/^#{1,3} (.+)$/m)?.[1] || (i === 0 ? '开头' : `片段 ${i + 1}`);
        chunks.push({
          id: `note-${n.id}-${i}`,
          type: 'note',
          sourceId: n.id,
          sourceName: n.title,
          title: `${n.title} · ${heading}`,
          content: sec.slice(0, 1500),
        });
      });
    }
  }

  for (const q of questions) {
    const options = q.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join('；');
    chunks.push({
      id: `q-${q.id}`,
      type: 'question',
      sourceId: q.id,
      sourceName: q.topic || deckName(q.deckId) || '题库',
      title: q.question.slice(0, 60),
      content: `题目：${q.question}\n选项：${options}\n正确答案：${String.fromCharCode(65 + q.answerIndex)}. ${q.options[q.answerIndex]}${q.explanation ? `\n解析：${q.explanation}` : ''}`,
    });
  }

  return chunks;
}

// 本地检索：按相关度打分，返回最相关的知识块
export function searchKb(chunks: KbChunk[], query: string, topN = 8): { chunk: KbChunk; score: number }[] {
  if (!query.trim()) return [];
  const qt = tokenize(query);
  const qw = [...qt.values()].reduce((a, b) => a + b, 0);
  return chunks
    .map((chunk) => {
      const ct = tokenize(`${chunk.title} ${chunk.sourceName} ${chunk.content}`);
      const cw = [...ct.values()].reduce((a, b) => a + b, 0);
      let match = 0;
      for (const [tok, w] of qt) {
        const cwTok = ct.get(tok);
        if (cwTok) match += w * Math.min(cwTok, 2);
      }
      return { chunk, score: match / Math.max(1, Math.sqrt(qw * cw)) };
    })
    .filter((s) => s.score > 0.06)
    .sort((a, b) => b.score - a.score)
    .slice(0, topN);
}

// 生成注入 AI 提示词的上下文与引用列表
export function kbContext(chunks: KbChunk[], query: string, topN = 8): { text: string; refs: KbRef[] } {
  const hits = searchKb(chunks, query, topN);
  const parts = hits.map((h, i) => `[${i + 1}] ${h.chunk.content.slice(0, 500)}`);
  return {
    text: parts.join('\n\n---\n\n'),
    refs: hits.map((h) => ({
      type: h.chunk.type,
      sourceId: h.chunk.sourceId,
      sourceName: h.chunk.sourceName,
      title: h.chunk.title,
    })),
  };
}
