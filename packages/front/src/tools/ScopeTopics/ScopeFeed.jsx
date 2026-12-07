import { Fragment, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useUser } from 'dorothy-dna-react';

import FeedCard from './FeedCard';
import { COMMAND_STYLES } from './commandStyles';
import styles from './feed.module.scss';

function dayLabel(date) {
  const day = new Date(date).toDateString();
  const now = new Date();
  if (day === now.toDateString()) return 'Hoje';
  now.setDate(now.getDate() - 1);
  if (day === now.toDateString()) return 'Ontem';
  return new Date(date).toLocaleDateString('pt-BR');
}

/*
 * Child of <Flow>, which provides notifications (newest first), hasMore, onMore, onSend, loading and sending.
 * Shown as a chat: oldest at the top, newest at the bottom.
 * commands: [{ name, description, Form({ onSubmit, onCancel }) }]
 * A message starting with "/" is never published as text.
 */
export default function ScopeFeed({ notifications, hasMore, onMore, onSend, loading, sending, commands, readOnly }) {
  const [message, _message] = useState('');
  const [active, _active] = useState(null);
  const [selected, _selected] = useState(0);
  const [dismissed, _dismissed] = useState(false);
  const [unknown, _unknown] = useState(false);

  const { user } = useUser();
  const [unseen, _unseen] = useState(false);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const atBottom = useRef(true);
  const fromBottom = useRef(0); /* scrollHeight - scrollTop: stable when older entries are added above */
  const latestRef = useRef(null);
  const oldestRef = useRef(null);
  const asked = useRef(false);

  const toBottom = () => {
    const el = scrollRef.current;
    el.scrollTop = el.scrollHeight;
    atBottom.current = true;
    fromBottom.current = el.clientHeight;
    _unseen(false);
  };

  const loadOlder = () => {
    const el = scrollRef.current;
    if (!hasMore || loading !== 'fetched' || asked.current || el.scrollTop > 40) return;
    asked.current = true;
    onMore();
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    fromBottom.current = el.scrollHeight - el.scrollTop;
    atBottom.current = fromBottom.current - el.clientHeight < 40;
    if (atBottom.current) _unseen(false);
    loadOlder();
  };

  const latest = notifications[0];
  const oldest = notifications[notifications.length - 1];

  useLayoutEffect(() => {
    const el = scrollRef.current;
    const first = latestRef.current === null;

    if (latest && latest.id !== latestRef.current) {
      /* opening the feed, own message, or already reading the end: follow it */
      if (first || atBottom.current || latest.user_id === user.id) toBottom();
      else _unseen(true);
    } else if (oldest && oldest.id !== oldestRef.current) {
      /* older page added above: keep the reader where they were */
      el.scrollTop = el.scrollHeight - fromBottom.current;
    }

    latestRef.current = latest?.id ?? null;
    oldestRef.current = oldest?.id ?? null;
  }, [latest?.id, oldest?.id]);

  useEffect(() => {
    if (loading !== 'fetched') return;
    asked.current = false;
    loadOlder(); /* a first page too short to scroll */
  }, [loading, hasMore]);

  /* the list shrinks when the input grows or a command form opens: stay at the end */
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (atBottom.current) toBottom();
    });
    observer.observe(scrollRef.current);
    return () => observer.disconnect();
  }, []);

  /* the input grows with its content */
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight + 2}px`;
  }, [message, active]);

  const closeCommand = () => {
    _active(null);
    setTimeout(() => inputRef.current?.focus());
  };

  const isCommand = message.startsWith('/');
  const typed = isCommand ? message.slice(1).split(/\s/)[0].toLowerCase() : '';
  const matches = isCommand ? commands.filter(c => c.name.startsWith(typed)) : [];
  const menuOpen = !dismissed && matches.length > 0;

  const change = value => {
    _message(value);
    _selected(0);
    _dismissed(false);
    _unknown(false);
  };

  const choose = command => {
    change('');
    _active(command);
  };

  const publish = () => {
    if (!message.trim() || sending === 'sending') return;
    if (isCommand) {
      const command = commands.find(c => c.name === typed);
      if (command) choose(command);
      else _unknown(true);
      return;
    }
    onSend(message.trim());
    change('');
  };

  const handleKeyDown = e => {
    if (e.nativeEvent.isComposing) return;

    if (menuOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        _selected((selected + step + matches.length) % matches.length);
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey) || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        choose(matches[selected]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        _dismissed(true);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      publish();
    }
  };

  const activeStyle = active && COMMAND_STYLES[active.name];

  return (
    <div className={styles.panel}>
      <div className={styles.header}><strong>Feed</strong></div>

      <div className={styles.body}>
        <div className={styles.list} ref={scrollRef} onScroll={handleScroll} role="log" aria-label="Mensagens" tabIndex={0}>
          {loading && loading !== 'fetched' && <p className={styles.loading}>Carregando…</p>}
          {loading === 'fetched' && !notifications.length && <p className={styles.empty}>Nenhuma mensagem ainda. Comece a conversa!</p>}
          {[...notifications].reverse().map((n, i, all) => {
            const { id, Element } = n;
            const day = dayLabel(n.createdAt);
            return (
              <Fragment key={id}>
                {(i === 0 || day !== dayLabel(all[i - 1].createdAt)) && <div className={styles.day}>{day}</div>}
                {/* messages and proposals use the compact card; anything else keeps its own */}
                {typeof n.content?.text === 'string' ? (
                  <FeedCard data={n} />
                ) : (
                  <Suspense fallback={<div>...</div>}>
                    <Element data={n} />
                  </Suspense>
                )}
              </Fragment>
            );
          })}
        </div>
        {unseen && (
          <button type="button" className={styles.unseen} onClick={toBottom}>
            Novas mensagens ↓
          </button>
        )}
      </div>

      {readOnly ? (
        <div className={styles.footer}>Tópico encerrado: não recebe novas mensagens.</div>
      ) : (
      <div className={styles.footer}>
        {unknown && <div className={styles.error} role="alert">Comando desconhecido</div>}

        {active ? (
          <div onKeyDown={e => e.key === 'Escape' && closeCommand()}>
            <div className={styles.proposalTitle} style={{ color: activeStyle.color }}>
              {activeStyle.icon} /{active.name} — {activeStyle.label}
            </div>
            <active.Form onSubmit={closeCommand} onCancel={closeCommand} />
          </div>
        ) : (
          <>
            {menuOpen && (
              <ul className={styles.menu} role="listbox">
                {matches.map((c, i) => (
                  <li
                    key={c.name}
                    role="option"
                    aria-selected={i === selected}
                    onMouseEnter={() => _selected(i)}
                    onMouseDown={e => {
                      e.preventDefault();
                      choose(c);
                    }}
                  >
                    <span>{COMMAND_STYLES[c.name].icon}</span>
                    <strong>/{c.name}</strong>
                    <small>{c.description}</small>
                  </li>
                ))}
              </ul>
            )}
            <div className={styles.composer}>
              <textarea
                ref={inputRef}
                rows={1}
                value={message}
                placeholder="Escrever mensagem ou / para comandos..."
                title="Enter envia, Shift+Enter quebra a linha"
                aria-label="Mensagem"
                onChange={e => change(e.target.value)}
                onKeyDown={handleKeyDown}
              />
              <button type="button" onClick={publish} disabled={!message.trim() || sending === 'sending'}>
                Enviar
              </button>
            </div>
          </>
        )}
      </div>
      )}
    </div>
  );
}
