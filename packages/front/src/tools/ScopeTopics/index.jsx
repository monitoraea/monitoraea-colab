import { useRouter } from 'dorothy-dna-react';

import TopicList from './TopicList';
import TopicForm from './TopicForm';

/* params: none -> list | ['novo'] -> create | [id] or [id, 'flow'] -> view/edit */
export default function ScopeTopics() {
  const { currentCommunity, params } = useRouter();

  if (!currentCommunity) return null;

  const sub = params && params.length ? String(params[0]) : null;

  if (!sub) return <TopicList />;

  return <TopicForm key={`${currentCommunity.id}_${sub}`} id={sub === 'novo' ? null : sub} />;
}
