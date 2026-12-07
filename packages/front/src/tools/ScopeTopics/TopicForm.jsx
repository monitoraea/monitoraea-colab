import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { useMutation, useQuery, useQueryClient } from 'react-query';
import { Flow, useDorothy, useRouter, useUser } from 'dorothy-dna-react';
import { useSnackbar } from 'notistack';
import { Autocomplete, Chip, MenuItem, TextField } from '@mui/material';

import { PageTitle } from '../../components/PageTitle/PageTitle';
import ConfirmationDialog from '../../components/ConfirmationDialogAdvanced';

import { SCALES, scopeCommands } from './commands';
import ScopeFeed from './ScopeFeed';
import { MergeDialog, SegmentDialog } from './TransformDialogs';
import styles from './styles.module.scss';

const EMPTY = { title: '', description: '', tags: [], scale: '' };
const snackAt = { vertical: 'top', horizontal: 'right' };

/* id: null when creating */
export default function TopicForm({ id }) {
  const { server } = useDorothy();
  const { user } = useUser();
  const { currentCommunity, changeRoute } = useRouter();
  const { enqueueSnackbar } = useSnackbar();
  const queryClient = useQueryClient();

  const [draft, _draft] = useState(id ? null : EMPTY);
  const [tagInput, _tagInput] = useState('');
  const [removing, _removing] = useState(false);
  const [transform, _transform] = useState(null); /* 'merge' | 'segment' */

  const { data: topic, error } = useQuery(['scope_topic', id], {
    queryFn: async () => (await axios.get(`${server}scope_topic/${id}`)).data,
    enabled: !!id,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (topic) _draft({ title: topic.title, description: topic.description, tags: topic.tags, scale: topic.scale });
  }, [topic]);

  const closed = !!topic?.closedAt;
  const isAuthor = !closed && (!id || topic?.authorId === user.id);
  const set = (key, value) => _draft(d => ({ ...d, [key]: value }));
  const back = () => changeRoute({ tool: 'topicos' });

  const addTags = (tags, raw) => [
    ...new Set([...tags, ...raw.split(',').map(t => t.trim()).filter(Boolean)]),
  ];
  const commitTag = raw => {
    _draft(d => ({ ...d, tags: addTags(d.tags, raw) }));
    _tagInput('');
  };

  const failed = e => enqueueSnackbar(e.response?.data?.error || 'Erro ao gravar o tópico!', { variant: 'error', anchorOrigin: snackAt });
  const done = message => {
    enqueueSnackbar(message, { variant: 'success', anchorOrigin: snackAt });
    queryClient.removeQueries(['scope_topic', id]);
    queryClient.invalidateQueries('scope_topics');
    back();
  };

  const save = useMutation(
    () => {
      const body = { ...draft, tags: addTags(draft.tags, tagInput), communityId: currentCommunity.id };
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

  const handleRemove = action => {
    _removing(false);
    if (action === 'confirm') remove.mutate();
  };

  return (
    <div className="page width-limiter">
      <div className="page-header">
        <PageTitle title={`${!id ? 'Adicionar' : isAuthor ? 'Editar' : 'Visualizar'} tópico de escopo`} />
        <div className="page-header-buttons">
          <button className="button-outline" onClick={back}>← Voltar</button>
        </div>
      </div>
      <div className="page-content">
        <div className="page-body">
          {error && <p className={styles.error}>{error.response?.data?.error || 'Erro ao carregar o tópico.'}</p>}
          {draft && (
            <div className={styles.columns}>
              <div className={styles.form}>
                {topic && <div>Autor: {topic.authorName}</div>}
                {topic && <Lineage topic={topic} />}
                <TextField
                  label="Título"
                  value={draft.title}
                  disabled={!isAuthor}
                  inputProps={{ maxLength: 255 }}
                  onChange={e => set('title', e.target.value)}
                />
                <TextField
                  label="Descrição"
                  value={draft.description}
                  disabled={!isAuthor}
                  multiline
                  minRows={6}
                  onChange={e => set('description', e.target.value)}
                />
                <Autocomplete
                  multiple
                  freeSolo
                  options={[]}
                  value={draft.tags}
                  inputValue={tagInput}
                  disabled={!isAuthor}
                  onChange={(_, tags) => set('tags', [...new Set(tags.map(t => t.trim()).filter(Boolean))])}
                  onInputChange={(_, value, reason) => {
                    if (reason === 'reset') _tagInput('');
                    else if (value.includes(',')) commitTag(value);
                    else _tagInput(value);
                  }}
                  onBlur={() => commitTag(tagInput)}
                  renderTags={(tags, getTagProps) => tags.map((tag, index) => <Chip label={tag} {...getTagProps({ index })} key={tag} />)}
                  renderInput={inputProps => <TextField {...inputProps} label="Tags" />}
                />
                <TextField
                  select
                  label="Escala (opcional)"
                  value={draft.scale}
                  disabled={!isAuthor}
                  onChange={e => set('scale', e.target.value)}
                >
                  <MenuItem value="">—</MenuItem>
                  {SCALES.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                </TextField>
                <div className={styles.toolbar}>
                  {isAuthor && (
                    <div className={styles.actions}>
                      <button className="button-primary" disabled={save.isLoading} onClick={() => save.mutate()}>Salvar</button>
                      {id && <button className="button-outline" disabled={remove.isLoading} onClick={() => _removing(true)}>Excluir</button>}
                    </div>
                  )}
                  {topic && !closed && (
                    <div className={`${styles.actions} ${styles.right}`}>
                      <button className="button-outline" onClick={() => _transform('merge')}>Mesclar</button>
                      <button className="button-outline" onClick={() => _transform('segment')}>Segmentar</button>
                    </div>
                  )}
                </div>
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
      {topic.origins.length > 0 && (
        <div>
          {topic.origins[0].kind === 'merge' ? 'Mesclado de: ' : 'Segmentado de: '}
          {links(topic.origins)}
        </div>
      )}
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
