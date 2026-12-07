import { useState } from 'react';
import { Autocomplete, Chip, TextField } from '@mui/material';

/* free entry chips: comma, Enter or leaving the field adds */
export default function ChipsField({ value, onChange, label, helperText, disabled }) {
  const [input, _input] = useState('');

  const clean = list => [...new Set(list.map(t => t.trim()).filter(Boolean))];

  const commit = raw => {
    if (raw.trim()) onChange(clean([...value, ...raw.split(',')]));
    _input('');
  };

  return (
    <Autocomplete
      multiple
      freeSolo
      size="small"
      options={[]}
      value={value}
      inputValue={input}
      disabled={disabled}
      onChange={(_, list) => onChange(clean(list))}
      onInputChange={(_, text, reason) => {
        if (reason === 'reset') _input('');
        else if (text.includes(',')) commit(text);
        else _input(text);
      }}
      onBlur={() => commit(input)}
      renderTags={(tags, getTagProps) => tags.map((tag, index) => <Chip size="small" label={tag} {...getTagProps({ index })} key={tag} />)}
      renderInput={props => <TextField {...props} label={label} helperText={helperText} />}
    />
  );
}
