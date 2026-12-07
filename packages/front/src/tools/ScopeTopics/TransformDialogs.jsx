import { useState } from 'react';
import axios from 'axios';
import { useQuery } from 'react-query';
import { useDorothy } from 'dorothy-dna-react';
import { useSnackbar } from 'notistack';
import { Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, FormGroup, TextField } from '@mui/material';

function useSubmit(url, onDone) {
  const { enqueueSnackbar } = useSnackbar();
  const [busy, _busy] = useState(false);

  const submit = async body => {
    _busy(true);
    try {
      const { data } = await axios.post(url, body);
      onDone(data);
    } catch (e) {
      enqueueSnackbar(e.response?.data?.error || 'Erro ao gravar!', { variant: 'error' });
      _busy(false);
    }
  };

  return { busy, submit };
}

function Shell({ title, hint, children, disabled, confirm, onConfirm, onClose }) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <p>{hint}</p>
        {children}
      </DialogContent>
      <DialogActions>
        <button className="button-outline" onClick={onClose}>Cancelar</button>
        <button className="button-primary" disabled={disabled} onClick={onConfirm}>{confirm}</button>
      </DialogActions>
    </Dialog>
  );
}

export function MergeDialog({ topic, onClose, onDone }) {
  const { server } = useDorothy();
  const { busy, submit } = useSubmit(`${server}scope_topic/${topic.id}/merge`, data => onDone(data.id));
  const [selected, _selected] = useState([]);
  const [title, _title] = useState(topic.title);

  const { data } = useQuery(['scope_siblings', topic.id], {
    queryFn: async () => (await axios.get(`${server}scope_topic/${topic.id}/siblings`)).data,
    cacheTime: 0,
  });

  const toggle = id => _selected(list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]));

  return (
    <Shell
      title="Mesclar tópicos"
      hint={`"${topic.title}" e os tópicos escolhidos serão encerrados e darão lugar a um novo tópico.`}
      confirm="Mesclar"
      disabled={busy || !selected.length || !title.trim()}
      onConfirm={() => submit({ title, otherIds: selected })}
      onClose={onClose}
    >
      {data && !data.length && <p>Nenhum outro tópico aberto.</p>}
      <FormGroup>
        {data?.map(t => (
          <FormControlLabel key={t.id} label={t.title} control={<Checkbox checked={selected.includes(t.id)} onChange={() => toggle(t.id)} />} />
        ))}
      </FormGroup>
      <TextField fullWidth margin="normal" label="Título do novo tópico" value={title} inputProps={{ maxLength: 255 }} onChange={e => _title(e.target.value)} />
    </Shell>
  );
}

export function SegmentDialog({ topic, onClose, onDone }) {
  const { server } = useDorothy();
  const { busy, submit } = useSubmit(`${server}scope_topic/${topic.id}/segment`, onDone);
  const [titles, _titles] = useState(['', '']);

  const filled = titles.map(t => t.trim()).filter(Boolean);
  const repeated = new Set(filled).size !== filled.length;

  return (
    <Shell
      title="Segmentar tópico"
      hint={`"${topic.title}" será encerrado. Cada novo tópico recebe uma cópia da descrição.`}
      confirm="Segmentar"
      disabled={busy || filled.length < 2 || repeated}
      onConfirm={() => submit({ titles: filled })}
      onClose={onClose}
    >
      {titles.map((value, i) => (
        <TextField
          key={i}
          fullWidth
          margin="dense"
          label={`Título do novo tópico ${i + 1}`}
          value={value}
          inputProps={{ maxLength: 255 }}
          onChange={e => _titles(list => list.map((t, j) => (j === i ? e.target.value : t)))}
        />
      ))}
      {repeated && <p>Os títulos precisam ser diferentes.</p>}
      {titles.length < 20 && (
        <button className="button-outline" onClick={() => _titles(list => [...list, ''])}>+ Adicionar</button>
      )}
    </Shell>
  );
}
