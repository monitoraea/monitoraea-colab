import { useState } from 'react';
import axios from 'axios';
import { useQuery } from 'react-query';
import { useDorothy, useRouter } from 'dorothy-dna-react';

import { PageTitle } from '../../components/PageTitle/PageTitle';

import styles from './styles.module.scss';

export default function TopicList() {
  const { server } = useDorothy();
  const { currentCommunity, changeRoute } = useRouter();

  const { data, error } = useQuery(['scope_topics', currentCommunity.id], {
    queryFn: async () => (await axios.get(`${server}scope_topic?community=${currentCommunity.id}`)).data,
    refetchInterval: 30000,
  });

  const [showClosed, _showClosed] = useState(false);

  const open = id => changeRoute({ tool: 'topicos', params: [String(id)] });

  const active = data?.filter(t => !t.closedAt) ?? [];
  const closed = data?.filter(t => t.closedAt) ?? [];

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
      <div className={styles.author}>{t.authorName}{t.closedAt && ' · Encerrado'}</div>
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
          {closed.length > 0 && (
            <div className={styles.closedSection}>
              <button type="button" aria-expanded={showClosed} onClick={() => _showClosed(v => !v)}>
                {showClosed ? '▾' : '▸'} Encerrados ({closed.length})
              </button>
              {showClosed && <div className={styles.grid}>{closed.map(card)}</div>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
