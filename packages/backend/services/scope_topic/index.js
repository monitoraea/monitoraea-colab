const Sequelize = require('sequelize');
const db = require('../database');

const { Messagery } = require('dorothy-dna-services');

const SCALES = ['entidades/GTs', 'indivíduos', 'transversal', 'Não é uma questão de análise de redes'];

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

  const tags = Array.isArray(body.tags)
    ? [...new Set(body.tags.filter(t => typeof t === 'string').map(t => t.trim()).filter(Boolean))]
    : [];
  if (tags.some(t => t.length > 100)) throw new HttpError(400, 'Tag muito longa');

  return { title, description, scale, tags };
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
      (
        select count(*)::int from dorothy_messages m
        where trim(m.room) = 'room_c' || t.community_id || '_t' || :toolId || '_i' || t.id
        and m."deletedAt" is null
      ) as "postCount",
      t."createdAt",
      t."updatedAt"
    from scope_topics t
    left join dorothy_users u on u.id = t.author_id
    where ${where}
    order by t."createdAt" desc, t.id desc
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

async function loadOwnTopic(user, id) {
  const topic = await loadTopic(user, id);
  if (topic.authorId !== user.id) throw new HttpError(403, 'Só o autor pode alterar o tópico');
  return topic;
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
      `select id, title from scope_topics where community_id = :communityId and id <> :id order by title`,
      { replacements: { communityId: topic.communityId, id: topic.id } },
    );
  }

  async create(user, body) {
    if (!user) throw new HttpError(401, 'Não autenticado');
    const communityId = parseId(body.communityId);
    await requireScopeGroup(user, communityId);
    const data = parseTopic(body);

    const [{ id }] = await select(
      `insert into scope_topics (community_id, title, description, author_id, tags, scale)
       values ($communityId, $title, $description, $authorId, $tags::varchar[], $scale)
       returning id`,
      { bind: { ...data, communityId, authorId: user.id } },
    );

    return loadTopic(user, id);
  }

  async update(user, id, body) {
    const topic = await loadOwnTopic(user, id);
    const data = parseTopic(body);

    await db.instance().query(
      `update scope_topics
       set title = $title, description = $description, tags = $tags::varchar[], scale = $scale, "updatedAt" = now()
       where id = $id`,
      { bind: { ...data, id: topic.id } },
    );

    return loadTopic(user, topic.id);
  }

  async remove(user, id) {
    const topic = await loadOwnTopic(user, id);
    const room = roomName(topic.communityId, await getToolId(), topic.id);

    await run(`update dorothy_messages set "deletedAt" = now() where room = :room and "deletedAt" is null`, { room });
    await run(`delete from dorothy_following where room = :room`, { room });
    await run(`update dorothy_alerts set "canceledAt" = now() where room = :room and "canceledAt" is null`, { room });
    await run(`delete from scope_topics where id = :id`, { id: topic.id });
  }

  /* Proposals are recorded in the feed and never change the topic */
  async propose(user, id, body) {
    const topic = await loadTopic(user, id);
    const { command } = body;
    const content = { command, authorName: user.name };

    if (command === 'mesclar') {
      const targetId = parseId(body.targetTopicId);
      const [target] = await select(
        `select id, title from scope_topics where id = :targetId and community_id = :communityId and id <> :id`,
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
