import { useRouter } from 'dorothy-dna-react';

import { COMMAND_STYLES } from './commandStyles';
import styles from './feed.module.scss';

const AVATAR_COLORS = ['#7e57c2', '#2d8bba', '#1b9e8a', '#e08a00', '#c2527a', '#5c6bc0', '#8d6e63'];

/* one entry of a topic feed: plain message or "/command" proposal */
export default function FeedCard({ data }) {
  const { changeRoute } = useRouter();
  const content = data.content || {};
  const command = COMMAND_STYLES[content.command];
  const name = data.user_name || content.authorName || 'Usuário';

  const open = id => e => {
    e.preventDefault();
    changeRoute({ tool: 'topicos', params: [String(id)] });
  };

  return (
    <div className={styles.card}>
      <div className={styles.avatar} style={{ background: AVATAR_COLORS[(data.user_id || 0) % AVATAR_COLORS.length] }}>
        {name[0].toUpperCase()}
      </div>
      <div className={styles.content}>
        <div className={styles.meta}>
          <span className={styles.name}>{name}</span>
          <span className={styles.time} title={new Date(data.createdAt).toLocaleString('pt-BR')}>
            {new Date(data.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
        {command ? (
          <div className={styles.proposal} style={{ borderLeftColor: command.color, background: `${command.color}1a` }}>
            <div className={styles.proposalTitle} style={{ color: command.color }}>
              {command.icon} /{content.command} — {command.label}
            </div>
            <div className={styles.text}>
              {content.command === 'mesclar' ? <a href="#" onClick={open(content.targetTopicId)}>{content.text}</a> : content.text}
            </div>
          </div>
        ) : (
          <div className={styles.text}>{content.text}</div>
        )}
        {content.sources?.map(s => (
          <div key={s.id}>
            <a href="#" onClick={open(s.id)}>{s.title}</a>
          </div>
        ))}
      </div>
    </div>
  );
}
