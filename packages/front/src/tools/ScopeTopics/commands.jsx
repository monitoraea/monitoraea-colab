import { useState } from 'react';
import axios from 'axios';
import { useQuery } from 'react-query';
import { useDorothy } from 'dorothy-dna-react';
import { useSnackbar } from 'notistack';
import { MenuItem, TextField } from '@mui/material';

import styles from './styles.module.scss';

export const SCALES = ['entidades/GTs', 'indivíduos', 'transversal', 'Não é uma questão de análise de redes'];

/* "/commands" of a topic feed: proposals only, they never change the topic */

function useProposal(topicId, command, onSubmit) {
  const { server } = useDorothy();
  const { enqueueSnackbar } = useSnackbar();
  const [busy, _busy] = useState(false);

  const send = async input => {
    _busy(true);
    try {
      await axios.post(`${server}scope_topic/${topicId}/proposal`, { command, ...input });
      onSubmit();
    } catch (e) {
      enqueueSnackbar(e.response?.data?.error || 'Erro ao enviar a proposta!', { variant: 'error' });
      _busy(false);
    }
  };

  return { busy, send };
}

function Actions({ disabled, onConfirm, onCancel }) {
  return (
    <div className={styles.actions}>
      <button type="button" className="button-primary" disabled={disabled} onClick={onConfirm}>Confirmar</button>
      <button type="button" className="button-outline" onClick={onCancel}>Cancelar</button>
    </div>
  );
}

function MesclarForm({ topicId, onSubmit, onCancel }) {
  const { server } = useDorothy();
  const { busy, send } = useProposal(topicId, 'mesclar', onSubmit);
  const [target, _target] = useState('');

  const { data } = useQuery(['scope_siblings', topicId], {
    queryFn: async () => (await axios.get(`${server}scope_topic/${topicId}/siblings`)).data,
    cacheTime: 0,
  });

  return (
    <div className={styles.command}>
      <TextField
        select
        fullWidth
        label={data && !data.length ? 'Nenhum outro tópico' : 'Mesclar com'}
        value={target}
        disabled={!data?.length}
        onChange={e => _target(e.target.value)}
      >
        {data?.map(t => <MenuItem key={t.id} value={t.id}>{t.title}</MenuItem>)}
      </TextField>
      <Actions disabled={busy || !target} onConfirm={() => send({ targetTopicId: target })} onCancel={onCancel} />
    </div>
  );
}

function EscalaForm({ topicId, onSubmit, onCancel }) {
  const { busy, send } = useProposal(topicId, 'escala', onSubmit);
  const [scale, _scale] = useState('');

  return (
    <div className={styles.command}>
      <TextField select fullWidth label="Escala sugerida" value={scale} onChange={e => _scale(e.target.value)}>
        {SCALES.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
      </TextField>
      <Actions disabled={busy || !scale} onConfirm={() => send({ scale })} onCancel={onCancel} />
    </div>
  );
}

function SegmentarForm({ topicId, onSubmit, onCancel }) {
  const { busy, send } = useProposal(topicId, 'segmentar', onSubmit);
  const [description, _description] = useState('');

  return (
    <div className={styles.command}>
      <TextField
        fullWidth
        autoFocus
        multiline
        minRows={4}
        label="Descreva como segmentar este tópico…"
        value={description}
        inputProps={{ maxLength: 5000 }}
        onChange={e => _description(e.target.value)}
      />
      <Actions disabled={busy || !description.trim()} onConfirm={() => send({ description })} onCancel={onCancel} />
    </div>
  );
}

export function scopeCommands(topicId) {
  const bind = Component => function Form(props) {
    return <Component topicId={topicId} {...props} />;
  };

  return [
    { name: 'mesclar', description: 'Propor mesclar com outro tópico', Form: bind(MesclarForm) },
    { name: 'escala', description: 'Sugerir uma escala', Form: bind(EscalaForm) },
    { name: 'segmentar', description: 'Propor segmentar o tópico', Form: bind(SegmentarForm) },
  ];
}
