import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from 'react-query';
import { Flow, useDorothy, useRouter } from 'dorothy-dna-react';
import { useSnackbar } from 'notistack';
import { Menu, MenuItem, TextField } from '@mui/material';

import { PageTitle } from '../../components/PageTitle/PageTitle';
import ConfirmationDialog from '../../components/ConfirmationDialogAdvanced';

import { SCALES, scopeCommands } from './commands';
import { FIELDS } from './fields';
import downloadMarkdown from './markdown';
import ChipsField from './ChipsField';
import ScopeFeed from './ScopeFeed';
import { MergeDialog, SegmentDialog } from './TransformDialogs';
import styles from './styles.module.scss';

const EMPTY = Object.fromEntries(FIELDS.map(f => [f.key, f.kind === 'chips' ? [] : '']));
const snackAt = { vertical: 'top', horizontal: 'right' };

/* id: null when creating */
export default function TopicForm({ id }) {
  const { server } = useDorothy();
  const { currentCommunity, changeRoute } = useRouter();
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();

  const [draft, _draft] = useState(id ? null : EMPTY);
  const [removing, _removing] = useState(false);
  const [finishing, _finishing] = useState(false);
  const [menuAnchor, _menuAnchor] = useState(null);
  const [transform, _transform] = useState(null); /* 'merge' | 'segment' */

  const { data: topic, error } = useQuery(['scope_topic', id], {
    queryFn: async () => (await axios.get(`${server}scope_topic/${id}`)).data,
    enabled: !!id,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (topic) _draft(Object.fromEntries(FIELDS.map(f => [f.key, topic[f.key]])));
  }, [topic]);

  const closed = !!topic?.closedAt;
  const canEdit = !closed;
  const set = (key, value) => _draft(d => ({ ...d, [key]: value }));
  const back = () => changeRoute({ tool: 'topicos' });

  const failed = e => enqueueSnackbar(e.response?.data?.error || 'Erro ao gravar o tópico!', { variant: 'error', anchorOrigin: snackAt });
  const done = message => {
    enqueueSnackbar(message, { variant: 'success', anchorOrigin: snackAt });
    queryClient.removeQueries(['scope_topic', id]);
    queryClient.invalidateQueries('scope_topics');
    back();
  };

  const save = useMutation(
    () => {
      const body = { ...draft, communityId: currentCommunity.id };
      return id ? axios.put(`${server}scope_topic/${id}`, body) : axios.post(`${server}scope_topic`, body);
    },
    { onSuccess: () => done('Tópico gravado com sucesso!'), onError: failed },
  );

  const remove = useMutation(() => axios.delete(`${server}scope_topic/${id}`), {
    onSuccess: () => done('Tópico excluído!'),
    onError: failed,
  });

  const transformed = (message, params) => {
    enqueueSnackbar(message, { variant: 'success', anchorOrigin: snackAt });
    queryClient.removeQueries('scope_topic');
    queryClient.invalidateQueries('scope_topics');
    changeRoute({ tool: 'topicos', params });
  };

  const dirty = !!topic && !!draft && FIELDS.some(f => JSON.stringify(draft[f.key]) !== JSON.stringify(topic[f.key]));

  /* finish or reopen, staying on the topic */
  const status = useMutation(
    async action => {
      if (action === 'close' && dirty) await axios.put(`${server}scope_topic/${id}`, draft);
      await axios.post(`${server}scope_topic/${id}/${action}`);
    },
    {
      onSuccess: (_, action) => {
        enqueueSnackbar(action === 'close' ? 'Tópico finalizado!' : 'Tópico reaberto!', { variant: 'success', anchorOrigin: snackAt });
      },
      onError: failed,
      onSettled: () => {
        queryClient.invalidateQueries(['scope_topic', id]);
        queryClient.invalidateQueries('scope_topics');
      },
    },
  );

  const choose = action => () => {
    _menuAnchor(null);
    action();
  };

  /* the network scale is mandatory to finish a topic */
  const finish = () => {
    if (draft.scale) _finishing(true);
    else enqueueSnackbar('Preencha a Escala para finalizar o tópico', { variant: 'warning', anchorOrigin: snackAt });
  };

  /* the file has what is saved, not what is only typed */
  const download = () => {
    if (dirty) enqueueSnackbar('O arquivo não inclui as alterações ainda não salvas', { variant: 'warning', anchorOrigin: snackAt });
    downloadMarkdown(topic);
  };

  const handleFinish = action => {
    _finishing(false);
    if (action === 'confirm') status.mutate('close');
  };

  const handleRemove = action => {
    _removing(false);
    if (action === 'confirm') remove.mutate();
  };

  return (
    <div className="page width-limiter">
      <div className="page-header">
        <PageTitle title={`${!id ? 'Adicionar' : canEdit ? 'Editar' : 'Visualizar'} tópico de escopo`} />
        <div className="page-header-buttons">
          <button className="button-outline" onClick={back}>← Voltar</button>
          {topic && (
            <>
              <button
                className="button-primary"
                aria-haspopup="menu"
                aria-expanded={!!menuAnchor}
                onClick={e => _menuAnchor(e.currentTarget)}
              >
                Ações ▾
              </button>
              <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => _menuAnchor(null)}>
                {closed
                  ? [
                      !topic.successors.length && (
                        <MenuItem key="reopen" disabled={status.isLoading} onClick={choose(() => status.mutate('reopen'))}>Reabrir</MenuItem>
                      ),
                      <MenuItem key="download" onClick={choose(download)}>Download</MenuItem>,
                    ]
                  : [
                      <MenuItem key="merge" onClick={choose(() => _transform('merge'))}>Mesclar</MenuItem>,
                      <MenuItem key="segment" onClick={choose(() => _transform('segment'))}>Segmentar</MenuItem>,
                      <MenuItem key="close" disabled={status.isLoading} onClick={choose(finish)}>Finalizar</MenuItem>,
                      <MenuItem key="download" onClick={choose(download)}>Download</MenuItem>,
                      <MenuItem key="remove" disabled={remove.isLoading} onClick={choose(() => _removing(true))} sx={{ color: '#c0392b' }}>Excluir</MenuItem>,
                    ]}
              </Menu>
            </>
          )}
        </div>
      </div>
      <div className="page-content">
        <div className="page-body">
          {error && <p className={styles.error}>{error.response?.data?.error || 'Erro ao carregar o tópico.'}</p>}
          {draft && (
            <div className={styles.columns}>
              <div className={styles.form}>
                {topic && <Lineage topic={topic} />}
                <div className={styles.fields}>
                  {FIELDS.map(({ key, label, help, kind, wide, third }) => {
                    const common = { label, helperText: help, disabled: !canEdit };
                    return (
                      <div key={key} className={wide ? styles.wide : third ? styles.third : styles.half}>
                        {kind === 'chips' ? (
                          <ChipsField {...common} value={draft[key]} onChange={value => set(key, value)} />
                        ) : (
                          <TextField
                            {...common}
                            fullWidth
                            size="small"
                            select={kind === 'scale'}
                            multiline={kind === 'text'}
                            minRows={kind === 'text' ? 8 : undefined}
                            maxRows={kind === 'text' ? 20 : undefined}
                            inputProps={key === 'title' ? { maxLength: 255 } : undefined}
                            value={draft[key]}
                            onChange={e => set(key, e.target.value)}
                          >
                            {kind === 'scale' && [
                              <MenuItem key="" value="">—</MenuItem>,
                              ...SCALES.map(v => <MenuItem key={v} value={v}>{v}</MenuItem>),
                            ]}
                          </TextField>
                        )}
                      </div>
                    );
                  })}
                </div>
                {canEdit && (
                  <div className={styles.toolbar}>
                    <button className="button-primary" disabled={save.isLoading} onClick={() => save.mutate()}>Salvar</button>
                  </div>
                )}
              </div>
              {topic && <TopicFeed topicId={String(topic.id)} readOnly={closed} />}
            </div>
          )}
        </div>
      </div>
      {topic && transform === 'merge' && (
        <MergeDialog
          topic={topic}
          onClose={() => _transform(null)}
          onDone={newId => transformed('Tópicos mesclados!', [String(newId)])}
        />
      )}
      {topic && transform === 'segment' && (
        <SegmentDialog
          topic={topic}
          onClose={() => _transform(null)}
          onDone={() => transformed('Tópico segmentado!')}
        />
      )}
      <ConfirmationDialog
        open={finishing}
        content={`Finalizar este tópico de escopo? Ele ficará somente para leitura.${dirty ? ' As alterações ainda não salvas serão gravadas.' : ''}`}
        confirmButtonText="Finalizar"
        onClose={handleFinish}
      />
      <ConfirmationDialog
        open={removing}
        content="Excluir este tópico de escopo?"
        confirmButtonText="Excluir"
        onClose={handleRemove}
      />
    </div>
  );
}

/* where the topic came from and what it turned into */
function Lineage({ topic }) {
  const { changeRoute } = useRouter();

  const links = list =>
    list.map((t, i) => (
      <span key={t.id}>
        {i > 0 && ', '}
        <a
          href="#"
          onClick={e => {
            e.preventDefault();
            changeRoute({ tool: 'topicos', params: [String(t.id)] });
          }}
        >
          {t.title}
        </a>
      </span>
    ));

  return (
    <>
      <div className={styles.meta}>
        <span>Autor: {topic.authorName}</span>
        {topic.origins.length > 0 && (
          <span>
            · {topic.origins[0].kind === 'merge' ? 'Mesclado de: ' : 'Segmentado de: '}
            {links(topic.origins)}
          </span>
        )}
      </div>
      {topic.closedAt && (
        <div className={styles.closed}>
          Encerrado.{' '}
          {topic.successors.length > 0 && (
            <>
              {topic.successors[0].kind === 'merge' ? 'Mesclado em: ' : 'Segmentado em: '}
              {links(topic.successors)}
            </>
          )}
        </div>
      )}
    </>
  );
}

function TopicFeed({ topicId, readOnly }) {
  const { currentCommunity, currentTool } = useRouter();

  const room = `room_c${currentCommunity.id}_t${currentTool?.id}_i${topicId}`;
  const commands = useMemo(() => scopeCommands(topicId), [topicId]);

  if (!currentTool) return null;

  return (
    <div className={styles.feed}>
      {/* Flow picks its room only on mount: the key is required */}
      <Flow key={room} item={topicId} isCommunity={true}>
        <ScopeFeed commands={commands} readOnly={readOnly} />
      </Flow>
    </div>
  );
}
