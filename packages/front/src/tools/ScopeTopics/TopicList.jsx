import { useState } from 'react';
import axios from 'axios';
import { useQuery } from 'react-query';
import { useDorothy, useRouter } from 'dorothy-dna-react';

import { PageTitle } from '../../components/PageTitle/PageTitle';

import styles from './styles.module.scss';

/* collapsed group below the active topics */
function Group({ title, topics, card }) {
  const [open, _open] = useState(false);

  if (!topics.length) return null;

  return (
    <div className={styles.closedSection}>
      <button type="button" aria-expanded={open} onClick={() => _open(v => !v)}>
        {open ? '▾' : '▸'} {title} ({topics.length})
      </button>
      {open && <div className={styles.grid}>{topics.map(card)}</div>}
    </div>
  );
}

export default function TopicList() {
  const { server } = useDorothy();
  const { currentCommunity, changeRoute } = useRouter();

  const { data, error } = useQuery(['scope_topics', currentCommunity.id], {
    queryFn: async () => (await axios.get(`${server}scope_topic?community=${currentCommunity.id}`)).data,
    refetchInterval: 30000,
  });

  const open = id => changeRoute({ tool: 'topicos', params: [String(id)] });

  const active = data?.filter(t => !t.closedAt) ?? [];
  /* closed: finished by someone, or replaced by the topics merged or segmented from it */
  const finished = data?.filter(t => t.closedAt && !t.successors.length) ?? [];
  const replaced = data?.filter(t => t.closedAt && t.successors.length) ?? [];

  const card = t => (
    <div key={t.id} className={`${styles.card} ${t.closedAt ? styles.closedCard : ''}`} onClick={() => open(t.id)}>
      <div className={styles.cardTitle}>
        <span>{t.title}</span>
        {t.postCount > 0 && (
          <span
            title={`${t.postCount} ${t.postCount === 1 ? 'publicação' : 'publicações'} no feed`}
            aria-label="Tem publicações no feed"
          >
            💬
          </span>
        )}
      </div>
      <div className={styles.author}>{t.authorName}{t.closedAt && (t.successors.length ? ' · Encerrado' : ' · Finalizado')}</div>
      <p className={styles.description}>{t.description}</p>
      <button className="button-outline">Acessar</button>
    </div>
  );

  return (
    <div className="page width-limiter">
      <div className="page-header">
        <PageTitle title="Tópicos de escopo" />
        <div className="page-header-buttons">
          <button className="button-primary" onClick={() => open('novo')}>
            Adicionar tópico de escopo
          </button>
        </div>
      </div>
      <div className="page-content">
        <div className="page-body">
          {error && <p className={styles.error}>Erro ao carregar os tópicos.</p>}
          {data && !data.length && <p>Nenhum tópico de escopo ainda.</p>}
          <div className={styles.grid}>{active.map(card)}</div>
          {data && data.length > 0 && !active.length && <p>Nenhum tópico ativo.</p>}
          <Group title="Finalizados" topics={finished} card={card} />
          <Group title="Mesclados e segmentados" topics={replaced} card={card} />
        </div>
      </div>
    </div>
  );
}
