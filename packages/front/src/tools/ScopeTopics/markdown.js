import { FIELDS } from './fields';

const EMPTY = '_Não preenchido._';

/* all the topic information, in form order, without the feed */
export function toMarkdown(topic) {
  const today = new Date().toLocaleDateString('pt-BR');
  const status = !topic.closedAt ? `Em elaboração (versão de ${today})` : topic.successors.length ? 'Encerrado' : 'Finalizado';

  const parts = [`# ${topic.title}`, `**Situação:** ${status}`, `**Autor:** ${topic.authorName}`];

  if (topic.origins.length) {
    const label = topic.origins[0].kind === 'merge' ? 'Mesclado de' : 'Segmentado de';
    parts.push(`**${label}:** ${topic.origins.map(t => t.title).join(', ')}`);
  }
  if (topic.successors.length) {
    const label = topic.successors[0].kind === 'merge' ? 'Mesclado em' : 'Segmentado em';
    parts.push(`**${label}:** ${topic.successors.map(t => t.title).join(', ')}`);
  }

  for (const { key, label } of FIELDS) {
    if (key === 'title') continue;
    const value = topic[key];
    const text = Array.isArray(value) ? value.map(v => `- ${v}`).join('\n') : String(value || '').trim();
    parts.push(`## ${label}`, text || EMPTY);
  }

  return `${parts.join('\n\n')}\n`;
}

export default function downloadMarkdown(topic) {
  /* characters not allowed in file names */
  const name = topic.title.replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-').trim() || 'topico';

  const url = URL.createObjectURL(new Blob([toMarkdown(topic)], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.md`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
