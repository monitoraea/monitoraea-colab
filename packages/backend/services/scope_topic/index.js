const Sequelize = require('sequelize');
const db = require('../database');

const { Messagery } = require('dorothy-dna-services');

const SCALES = ['entidades/GTs', 'indivíduos', 'transversal', 'Não é uma questão de análise de redes'];

/* requirement items: API name -> column */
const TEXT_ITEMS = {
  requirements: 'requirements',
  risks: 'risks',
  data: 'data_needs',
  integration: 'integration',
  security: 'security_lgpd',
  performance: 'performance',
};
const ITEM_KEYS = Object.keys(TEXT_ITEMS);

const COLUMNS = ['title', 'description', 'tags', 'scale', 'actors', ...Object.values(TEXT_ITEMS)];
const params = data => ({
  title: data.title,
  description: data.description,
  tags: data.tags,
  scale: data.scale,
  actors: data.actors,
  ...Object.fromEntries(ITEM_KEYS.map(k => [TEXT_ITEMS[k], data[k]])),
});
const placeholder = c => (c === 'tags' || c === 'actors' ? `$${c}::varchar[]` : `$${c}`);

const parseChips = (value, label) => {
  const chips = Array.isArray(value)
    ? [...new Set(value.filter(t => typeof t === 'string').map(t => t.trim()).filter(Boolean))]
    : [];
  if (chips.some(t => t.length > 100)) throw new HttpError(400, `${label}: máx. 100 caracteres por item`);
  return chips;
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const select = (sql, options = {}) => db.instance().query(sql, { ...options, type: Sequelize.QueryTypes.SELECT });
const run = (sql, replacements) => db.instance().query(sql, { replacements });

/* ids are int4 */
function parseId(value) {
  if (!/^[1-9]\d{0,8}$/.test(String(value))) throw new HttpError(400, 'Identificador inválido');
  return Number(value);
}

function parseTopic(body) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 255) throw new HttpError(400, 'Título obrigatório (máx. 255 caracteres)');

  const description = typeof body.description === 'string' ? body.description : '';

  const scale = body.scale === undefined || body.scale === null || body.scale === '' ? null : body.scale;
  if (scale !== null && !SCALES.includes(scale)) throw new HttpError(400, 'Escala inválida');

  const items = Object.fromEntries(ITEM_KEYS.map(k => [k, typeof body[k] === 'string' ? body[k] : '']));

  return {
    title,
    description,
    scale,
    tags: parseChips(body.tags, 'Tags'),
    actors: parseChips(body.actors, 'Atores'),
    ...items,
  };
}

/* Hiding buttons is not security: every operation goes through here */
async function requireMember(user, communityId) {
  if (!user) throw new HttpError(401, 'Não autenticado');
  const rows = await select(
    `select 1 from dorothy_members where "communityId" = :communityId and "userId" = :userId`,
    { replacements: { communityId, userId: user.id } },
  );
  if (!rows.length) throw new HttpError(403, 'Acesso negado');
}

async function requireScopeGroup(user, communityId) {
  await requireMember(user, communityId);
  const rows = await select(
    `select 1 from dorothy_communities where id = :communityId and trim("type") = 'redes_am'`,
    { replacements: { communityId } },
  );
  if (!rows.length) throw new HttpError(403, 'Acesso negado');
}

async function getToolId() {
  const rows = await select(`select id from dorothy_tools where element = 'ScopeTopics'`);
  if (!rows.length) throw new Error('ScopeTopics tool not registered');
  return rows[0].id;
}

const roomName = (communityId, toolId, topicId) => `room_c${communityId}_t${toolId}_i${topicId}`;

async function fetchTopics(where, replacements) {
  const toolId = await getToolId();
  return select(
    `
    select
      t.id,
      t.community_id as "communityId",
      t.title,
      t.description,
      t.author_id as "authorId",
      u.name as "authorName",
      t.tags,
      coalesce(t.scale, '') as scale,
      t.actors,
      t.requirements,
      t.risks,
      t.data_needs as data,
      t.integration,
      t.security_lgpd as security,
      t.performance,
      (
        select count(*)::int from dorothy_messages m
        where trim(m.room) = 'room_c' || t.community_id || '_t' || :toolId || '_i' || t.id
        and m."deletedAt" is null
      ) as "postCount",
      t."createdAt",
      t."updatedAt",
      t."closedAt",
      (
        select coalesce(json_agg(json_build_object('id', s.id, 'title', s.title, 'kind', o.kind) order by s.id), '[]'::json)
        from scope_topic_origins o inner join scope_topics s on s.id = o.source_id
        where o.topic_id = t.id
      ) as origins,
      (
        select coalesce(json_agg(json_build_object('id', d.id, 'title', d.title, 'kind', o.kind) order by d.id), '[]'::json)
        from scope_topic_origins o inner join scope_topics d on d.id = o.topic_id
        where o.source_id = t.id
      ) as successors
    from scope_topics t
    left join dorothy_users u on u.id = t.author_id
    where ${where}
    order by (t."closedAt" is not null), t."createdAt" desc, t.id desc
    `,
    { replacements: { ...replacements, toolId } },
  );
}

/* the community always comes from the stored topic */
async function loadTopic(user, id) {
  if (!user) throw new HttpError(401, 'Não autenticado');
  const [topic] = await fetchTopics('t.id = :id', { id: parseId(id) });
  if (!topic) throw new HttpError(404, 'Tópico não encontrado');
  await requireMember(user, topic.communityId);
  return topic;
}

/* any member of the group can change any open topic */
async function loadOpenTopic(user, id) {
  const topic = await loadTopic(user, id);
  requireOpen(topic);
  return topic;
}

/* closed topics (finished, merged or segmented) are read only */
function requireOpen(topic) {
  if (topic.closedAt) throw new HttpError(409, 'Tópico encerrado');
}

function parseTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  if (!title || title.length > 255) throw new HttpError(400, 'Título obrigatório (máx. 255 caracteres)');
  return title;
}

/* locks the sources so that two people cannot transform the same topic at once */
async function lockOpen(ids, communityId, transaction) {
  const rows = await select(
    `select id, title, description, tags, scale, actors, requirements, risks, data_needs as data,
       integration, security_lgpd as security, performance
     from scope_topics
     where id in (:ids) and community_id = :communityId and "closedAt" is null
     order by id for update`,
    { replacements: { ids, communityId }, transaction },
  );
  if (rows.length !== ids.length) throw new HttpError(409, 'Algum dos tópicos não existe ou já foi encerrado');
  return rows;
}

function insertTopic(communityId, authorId, data, transaction) {
  return select(
    `insert into scope_topics (community_id, author_id, ${COLUMNS.join(', ')})
     values ($communityId, $authorId, ${COLUMNS.map(placeholder).join(', ')})
     returning id`,
    { bind: { ...params(data), communityId, authorId }, transaction },
  );
}

/* texts of several topics, each under the title it came from */
const joinTexts = (sources, key) =>
  sources.filter(s => s[key].trim()).map(s => `— ${s.title} —\n${s[key]}`).join('\n\n');

/* inserts the new topic, records where it came from */
async function derive(communityId, authorId, data, sources, kind, transaction) {
  const [{ id }] = await insertTopic(communityId, authorId, data, transaction);
  for (const source of sources) {
    await db.instance().query(
      `insert into scope_topic_origins (topic_id, source_id, kind) values (:id, :sourceId, :kind)`,
      { replacements: { id, sourceId: source.id, kind }, transaction },
    );
  }
  return id;
}

const close = (ids, transaction) =>
  db.instance().query(`update scope_topics set "closedAt" = now(), "updatedAt" = now() where id in (:ids)`, {
    replacements: { ids },
    transaction,
  });

/* the only message of a new topic's feed */
async function announce(user, communityId, topicId, event, text, sources) {
  await Messagery.sendNotification(
    { id: user.id },
    roomName(communityId, await getToolId(), topicId),
    {
      content: { event, text, authorName: user.name, sources: sources.map(({ id, title }) => ({ id, title })) },
      userId: user.id,
      tool: { type: 'native', element: 'ScopeProposalNotification' },
    },
    [],
    false,
  );
}

class Service {
  async list(user, community) {
    if (!user) throw new HttpError(401, 'Não autenticado');
    const communityId = parseId(community);
    await requireScopeGroup(user, communityId);
    return fetchTopics('t.community_id = :communityId', { communityId });
  }

  async get(user, id) {
    return loadTopic(user, id);
  }

  async siblings(user, id) {
    const topic = await loadTopic(user, id);
    return select(
      `select id, title from scope_topics where community_id = :communityId and id <> :id and "closedAt" is null order by title`,
      { replacements: { communityId: topic.communityId, id: topic.id } },
    );
  }

  async create(user, body) {
    if (!user) throw new HttpError(401, 'Não autenticado');
    const communityId = parseId(body.communityId);
    await requireScopeGroup(user, communityId);
    const data = parseTopic(body);

    const [{ id }] = await insertTopic(communityId, user.id, data);

    return loadTopic(user, id);
  }

  async update(user, id, body) {
    const topic = await loadOpenTopic(user, id);
    const data = parseTopic(body);

    await db.instance().query(
      `update scope_topics
       set ${COLUMNS.map(c => `${c} = ${placeholder(c)}`).join(', ')}, "updatedAt" = now()
       where id = $id`,
      { bind: { ...params(data), id: topic.id } },
    );

    return loadTopic(user, topic.id);
  }

  async remove(user, id) {
    const topic = await loadOpenTopic(user, id);
    const room = roomName(topic.communityId, await getToolId(), topic.id);

    await run(`update dorothy_messages set "deletedAt" = now() where room = :room and "deletedAt" is null`, { room });
    await run(`delete from dorothy_following where room = :room`, { room });
    await run(`update dorothy_alerts set "canceledAt" = now() where room = :room and "canceledAt" is null`, { room });
    await run(`delete from scope_topics where id = :id`, { id: topic.id });
  }

  async close(user, id) {
    const topic = await loadOpenTopic(user, id);
    if (!topic.scale) throw new HttpError(400, 'Preencha a Escala para finalizar o tópico');
    await close([topic.id]);
    return loadTopic(user, topic.id);
  }

  /* only while nothing was derived from it: merged or segmented sources are history */
  async reopen(user, id) {
    const topic = await loadTopic(user, id);
    if (!topic.closedAt) throw new HttpError(409, 'Tópico já está aberto');
    if (topic.successors.length) throw new HttpError(409, 'Tópico mesclado ou segmentado não pode ser reaberto');
    await run(`update scope_topics set "closedAt" = null, "updatedAt" = now() where id = :id`, { id: topic.id });
    return loadTopic(user, topic.id);
  }

  /* any member of the group can merge or segment */
  async merge(user, id, body) {
    const topic = await loadTopic(user, id);
    requireOpen(topic);
    const title = parseTitle(body.title);
    const others = Array.isArray(body.otherIds) ? body.otherIds.map(parseId) : [];
    const ids = [...new Set([topic.id, ...others])];
    if (ids.length < 2 || ids.length > 21) throw new HttpError(400, 'Escolha de 1 a 20 tópicos para mesclar');

    const { newId, sources } = await db.instance().transaction(async transaction => {
      const sources = await lockOpen(ids, topic.communityId, transaction);
      /* the topic where the merge started comes first */
      sources.sort((a, b) => (b.id === topic.id) - (a.id === topic.id));
      const scales = [...new Set(sources.map(s => s.scale))];

      const newId = await derive(
        topic.communityId,
        user.id,
        {
          title,
          description: sources.map(s => `— ${s.title} —\n${s.description}`.trim()).join('\n\n'),
          tags: [...new Set(sources.flatMap(s => s.tags))],
          actors: [...new Set(sources.flatMap(s => s.actors))],
          ...Object.fromEntries(ITEM_KEYS.map(k => [k, joinTexts(sources, k)])),
          scale: scales.length === 1 ? scales[0] : null,
        },
        sources,
        'merge',
        transaction,
      );
      await close(ids, transaction);
      return { newId, sources };
    });

    const list = sources.map(s => `"${s.title}"`).join(', ');
    await announce(user, topic.communityId, newId, 'merge', `Este tópico foi criado pela mesclagem de: ${list}`, sources);

    return { id: newId };
  }

  async segment(user, id, body) {
    const topic = await loadTopic(user, id);
    requireOpen(topic);
    const titles = Array.isArray(body.titles) ? body.titles.map(parseTitle) : [];
    if (titles.length < 2 || titles.length > 20 || new Set(titles).size !== titles.length)
      throw new HttpError(400, 'Informe de 2 a 20 títulos diferentes');

    const { ids, source } = await db.instance().transaction(async transaction => {
      const [source] = await lockOpen([topic.id], topic.communityId, transaction);
      const ids = [];
      for (const title of titles) {
        /* a copy of everything but the title */
        ids.push(await derive(topic.communityId, user.id, { ...source, title }, [source], 'segment', transaction));
      }
      await close([topic.id], transaction);
      return { ids, source };
    });

    for (const newId of ids) {
      await announce(user, topic.communityId, newId, 'segment', `Este tópico foi criado pela segmentação de "${source.title}"`, [source]);
    }

    return { ids };
  }

  /* Proposals are recorded in the feed and never change the topic */
  async propose(user, id, body) {
    const topic = await loadTopic(user, id);
    requireOpen(topic);
    const { command } = body;
    const content = { command, authorName: user.name };

    if (command === 'mesclar') {
      const targetId = parseId(body.targetTopicId);
      const [target] = await select(
        `select id, title from scope_topics where id = :targetId and community_id = :communityId and id <> :id and "closedAt" is null`,
        { replacements: { targetId, communityId: topic.communityId, id: topic.id } },
      );
      if (!target) throw new HttpError(400, 'Tópico de destino inválido');
      content.text = `Propõe mesclar com "${target.title}"`;
      content.targetTopicId = target.id;
    } else if (command === 'escala') {
      if (!SCALES.includes(body.scale)) throw new HttpError(400, 'Escala inválida');
      content.text = `Sugere a escala: ${body.scale}`;
    } else if (command === 'segmentar') {
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      if (!description || description.length > 5000)
        throw new HttpError(400, 'Descrição obrigatória (máx. 5000 caracteres)');
      content.text = `Propõe segmentar: ${description}`;
    } else throw new HttpError(400, 'Comando desconhecido');

    await Messagery.sendNotification({ id: user.id }, roomName(topic.communityId, await getToolId(), topic.id), {
      content,
      userId: user.id,
      tool: { type: 'native', element: 'ScopeProposalNotification' },
    });

    return { success: true };
  }
}

const singletonInstance = new Service();
module.exports = singletonInstance;
