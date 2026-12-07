# Spec: build the Redes.A&M group and its tools in legacy MEA

Audience: an AI coding agent working in this repository (`monitoraea-colab`).
Written 2026-12-07 against branch `2.30`. Check every file reference before relying on it.

## 1. Goal

Add a standalone working group (GT), **Redes.A&M**, with these tools:

| Tool (menu) | Element | Status |
| --- | --- | --- |
| tópicos de escopo | `ScopeTopics` | **new**: frontend + backend |
| membros | `Members` | existing, reuse |
| conversa | `Agora` | existing, reuse |

The group has no anchor entity (no project, policy, etc.), no admin group, no network group and no public portal page.

**Reference implementation** (a rewrite on another stack; take behaviour from it, not code):
`/home/ricardo-zylbergeld/projects/CAS/DEV/apps/mea/`
- `backend/src/scope-topics.ts`: rules and validation
- `backend/scripts/create-scope-topics-table.sql`: table
- `frontend/src/TopicosEscopoTool.tsx`: screens and UI texts
- `wg/redes_am.yml`: group definition

The reference group has only topics and members. `Agora` is added here because legacy recipes include it (tools 4 and 1).

## 2. How legacy MEA is organised

### Frontend (`packages/front/src`)
React 18, Vite, MUI, react-query 3, axios, notistack, react-router 5, SCSS modules, and the library `dorothy-dna-react`. Plain JSX, no TypeScript.

- `tools/<Name>/index.jsx` (+ `styles.module.scss`): one folder per tool, default export, no props.
- `tools/index.jsx`: registry. Every tool and notification component is `lazy(() => import(...))`. The key must equal `dorothy_tools.element`.
- `tools/notifications/<Name>.jsx` or `<Name>/`: cards shown inside feeds, prop `data` (`data.content`, `data.createdAt`).
- `tools/icons/index.jsx`: menu icon keys (`home`, `flow`, `member`, `chart`, `cms`, ...).
- `components/`: shared UI (`PageTitle`, `Card`, `FlowRenderer`, `ConfirmationDialog`, `icons`).

Hooks from `dorothy-dna-react`:
```js
const { server } = useDorothy();                       // API base, ends with "/"
const { user } = useUser();                            // { id, name, membership[] }
const { currentCommunity, params, changeRoute } = useRouter();
```
- URL: `/colabora/<community alias>/<community id>/<tool alias>/<params...>`.
- `changeRoute({ tool, params })`. Always pass `tool`; if omitted, it goes to the group's first tool.
- The token header is already set on axios.
- Page skeleton: `div.page.width-limiter > div.page-header (PageTitle) + div.page-content > div.page-body`. Buttons: `button-primary`, `button-outline`.
- Read `tools/CNEHome/index.jsx` (params, queries) and `tools/Agora/index.jsx` (feed, follow).

### Backend (`packages/backend`)
Express 4, Sequelize 5 used for **raw SQL**, PostgreSQL, CommonJS.

- `services/<name>/index.js`: class exported as a singleton; holds the SQL.
- `services/<name>/routes.js`: Express router, mounted at `/<name>`.
- `services/<name>/security.js` (optional): array of `{ method, route, func(user, req) }`. It only applies to handlers wrapped in `SecurityManager.check(...)`.
- `services/index.js`: **list of services. A folder not listed here is not mounted.**
- `services/database.js`: `db.instance().query(sql, { replacements | bind, type: Sequelize.QueryTypes.X })`.
- Errors: `const { sendError } = require('dorothy-dna-services').util;`
- User: `res.locals.user` (decoded `X-Dorothy-Token`). It is **undefined** for anonymous requests; nothing blocks them globally.
- Read `services/territorial/` as the newest example.

### Groups and tools are database rows (`packages/dorothy-dna-services`)
| Table | Role |
| --- | --- |
| `perspectives` | grouping; `aliases[]` lists community aliases |
| `community_types` | `alias → perspective_id` |
| `dorothy_tools` | `element` (React key), `descriptor_json` {icon, alias, title, description} |
| `dorothy_community_recipes` | template for new communities |
| `dorothy_communities` | the group: `alias`, `type` (**char, space padded: use `trim`**), `descriptor_json` {title, tools:[{id}], includes, perspective} |
| `dorothy_members` | `communityId, userId, type` (`member` or `adm`), `order` |
| `dorothy_messages`, `dorothy_following`, `dorothy_alerts` | feeds |

## 3. Step 1: migration

Create `packages/backend/migrations/2.31.0/redes_am.sql` (confirm the version number with the user). Follow `migrations/2.29.1/guarda-chuva-base.sql`: one transaction, idempotent, no hard-coded new ids.

Insert, in this order:
1. `perspectives`: name `Redes.A&M`, config `{"key":"redes_am"}`, network and adm community `NULL`, aliases `{redes_am}`.
2. `community_types`: alias `redes_am`, that perspective.
3. `dorothy_tools`: `native`, element `ScopeTopics`, class `community`, descriptor `{"icon":"home","alias":"topicos","title":"tópicos de escopo","description":"Tópicos de escopo"}`.
4. `dorothy_community_recipes`: name and type `redes_am`, alias `redes_am`, tools `[ScopeTopics, {"id":4}, {"id":1}]`.
5. `dorothy_communities`: title `Redes.A&M`, alias `redes_am`, type `redes_am`, same tools, `"perspective": <new id>`.
6. `dorothy_members`: first admin (`type 'adm'`). The existing migration uses user 1; confirm who it should be.
7. The `scope_topics` table:

```sql
CREATE TABLE IF NOT EXISTS public.scope_topics (
  id           serial PRIMARY KEY,
  community_id int4 NOT NULL REFERENCES public.dorothy_communities(id) ON DELETE CASCADE,
  title        varchar(255) NOT NULL,
  description  text NOT NULL DEFAULT '',
  author_id    int4 NOT NULL REFERENCES public.dorothy_users(id),
  tags         varchar(100)[] NOT NULL DEFAULT '{}',
  scale        varchar(60) CHECK (scale IN ('entidades/GTs','indivíduos','transversal','Não é uma questão de análise de redes')),
  "createdAt"  timestamp NOT NULL DEFAULT now(),
  "updatedAt"  timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scope_topics_community_idx ON public.scope_topics (community_id);
```
If `dorothy_users` or `dorothy_communities` lacks a usable primary key in the target database, drop that `REFERENCES` clause.

**Sequences.** Some are behind their tables, because rows were inserted with explicit ids (locally, `dorothy_tools_id_seq` is 4 while max id is 32). Before each insert, run `SELECT setval('<seq>', (SELECT max(id) FROM <table>))` and let the default assign the id. This matters most for `dorothy_communities`: the app inserts into it with the sequence, so an explicit `max+1` can break the next group creation.

## 4. Step 2: register the new perspective in the UI

Required. Without the first item, the home page crashes for every member (`mapPerspective[...]` is undefined).

- `components/Home/index.jsx`: add `<newId>: ['Redes.A&M']` to `mapPerspective`.
- `components/Home/styles.module.scss`: add `$color_<newId>` and both `.color_<newId>` rules.
- `components/Navbar/PerspectiveRenderer.jsx`: add `'redes_am': 'redes.a&m'` to `logos`.
- `backend/services/gt/index.js`, `list4Adm`: add `when TRIM(dc.type) = 'redes_am' then 'Redes.A&M'` (otherwise labelled "Facilitador").

The frontend maps use the numeric id, which can differ between databases. Check the id in each environment.

## 5. Step 3: backend service `scope_topic`

Create `services/scope_topic/{index.js,routes.js}` and add `'scope_topic'` to `services/index.js`.

### Endpoints
| Method and path | Who | Result |
| --- | --- | --- |
| `GET /scope_topic?community=:id` | member | list, newest first |
| `GET /scope_topic/:id` | member | one topic |
| `GET /scope_topic/:id/siblings` | member | `[{id,title}]` of the same group, by title |
| `POST /scope_topic` `{communityId,title,description,tags,scale}` | member | 201 |
| `PUT /scope_topic/:id` | author | updated topic |
| `DELETE /scope_topic/:id` | author | 204; removes the feed |
| `POST /scope_topic/:id/proposal` `{command,...}` | member | posts a proposal in the feed |

Item shape: `{ id, communityId, title, description, authorId, authorName, tags, scale, postCount, createdAt, updatedAt }`.

### Authorization (enforce on every endpoint)
Hiding buttons is not security.
- No `res.locals.user`: 401.
- Take the community from the **stored topic**, never from the request, except on list and create.
- Not a member of that community: 403. On list and create, also require the community type to be `redes_am`.
- Edit and delete: `author_id === res.locals.user.id`, otherwise 403.
- Check membership with your own query. `SecurityManager.isMember` throws for a user with no memberships.

```js
const rows = await db.instance().query(
  `select 1 from dorothy_members where "communityId" = :communityId and "userId" = :userId`,
  { replacements: { communityId, userId }, type: Sequelize.QueryTypes.SELECT });
```
Write the checks directly in the routes or service. `SecurityManager.check` answers only 401 and does not fit the author rule.

### Validation
- Ids: positive integers (400).
- `title`: trimmed, 1 to 255 characters: "Título obrigatório (máx. 255 caracteres)".
- `description`: string, default `''`.
- `scale`: empty means `NULL`; otherwise one of the four values: "Escala inválida".
- `tags`: strings, trimmed, deduplicated, each up to 100 characters.
- Never interpolate input into SQL. For arrays use `bind` with `$tags::varchar[]` (the `toPGArray` helper breaks on commas).

### Feed per topic
The topic feed has **no following and no alerts**: this is a temporary tool.
Dorothy rooms already support items: `room_c<communityId>_t<toolId>_i<topicId>`. Get `toolId` from `dorothy_tools where element = 'ScopeTopics'`.
- Room columns are `char(20)`. With a 4-digit community id and a 2-digit tool id, topic ids fit only up to 9999.
- `postCount`: messages where `trim(room)` is that room and `"deletedAt" is null`.
- On delete: soft-delete the messages, remove following rows, cancel alerts (`canceledAt`) for the room.

### Proposals (`/mesclar`, `/escala`, `/segmentar`)
Proposals are recorded in the feed and **never change the topic**.

| command | input | text |
| --- | --- | --- |
| `mesclar` | `targetTopicId` (another topic, same group) | `Propõe mesclar com "<title>"` |
| `escala` | `scale` (valid value) | `Sugere a escala: <scale>` |
| `segmentar` | `description` (1 to 5000) | `Propõe segmentar: <description>` |

```js
const { Messagery } = require('dorothy-dna-services');
await Messagery.sendNotification({ id: user.id }, room, {
  content: { text, command, authorName: user.name, targetTopicId },
  userId: user.id,
  tool: { type: 'native', element: 'ScopeProposalNotification' },
});
```

## 6. Step 4: frontend tool `ScopeTopics`

Files: `tools/ScopeTopics/{index.jsx,TopicList.jsx,TopicForm.jsx,styles.module.scss}`, `tools/notifications/ScopeProposalNotification.jsx`. Register both in `tools/index.jsx`.

Routing by `params`:
- none: list
- `['novo']`: create
- `['<id>']` or `['<id>','flow']`: view or edit (alert clicks produce the second form)

**List.** Button "Adicionar tópico de escopo". Responsive card grid: title, 💬 when `postCount > 0` (tooltip "N publicações no feed"), author in small text, description clamped to 4 lines, full-width "Acessar". Empty state: "Nenhum tópico de escopo ainda."

**Form.** "← Voltar"; heading "Adicionar / Editar / Visualizar tópico de escopo"; "Autor: <name>"; fields Título, Descrição, Tags (free entry chips; comma, Enter or blur adds), "Escala (opcional)". Non-authors see disabled fields and no buttons. Author gets "Salvar" and "Excluir" (confirm: "Excluir este tópico de escopo?"). Report success and errors with notistack.

**Feed** (existing topics only), beside the form and stacked on narrow screens:
```jsx
<Flow key={topicId} item={String(topicId)} isCommunity={true}>
  <ScopeFeed />
</Flow>
```
- `item` must be a string. `key` is required: `Flow` picks its room only on mount.
- `/mesclar`, `/escala` and `/segmentar` are **commands typed in the feed input**, not buttons elsewhere on the screen. See "Feed commands" below.
- `ScopeProposalNotification`: re-exports `FeedCard`; show author, date, text, and for `mesclar` a link: `changeRoute({ tool: 'topicos', params: [String(targetTopicId)] })`.

### Feed commands

Behaviour (reference: `apps/mea/frontend/src/topicFeedCommands.tsx` in the CAS repo):

1. Typing `/` as the first character of the feed input opens a menu above it, filtered as the user types.
2. The user picks a command with click, or arrows and Enter (Tab also selects). Escape closes the menu.
3. The command's form replaces the textarea, with "Confirmar" and "Cancelar". "Confirmar" stays disabled until the input is valid.
4. "Confirmar" calls `POST scope_topic/:id/proposal`. On success the form closes; on error it stays open and notistack shows the message.
5. The proposal arrives in the feed through the socket. Do **not** also call `onSend`, and do not add an optimistic card.

| Command | Menu description | Form |
| --- | --- | --- |
| `/mesclar` | Propor mesclar com outro tópico | select from `GET scope_topic/:id/siblings`; "Nenhum outro tópico" when empty |
| `/escala` | Sugerir uma escala | select with the four scales |
| `/segmentar` | Propor segmentar o tópico | textarea, "Descreva como segmentar este tópico…", up to 5000 characters |

Rules:
- A message starting with `/` is never published as plain text. For an unknown command, keep the text and show "Comando desconhecido".
- A `/` elsewhere in the message is ordinary text.
- Text typed after the command name is ignored; the form collects the input.

Implementation:
- The topic feed has its own renderer, `tools/ScopeTopics/ScopeFeed.jsx`, modelled on the CAS `FeedPanel`: bordered panel, "Feed" header, chat-style list (oldest at top, opens at the end, follows new messages unless the reader scrolled up, then shows "Novas mensagens ↓"; older pages load on scroll up; day separators), growing input where Enter sends and Shift+Enter breaks the line. The shared `components/FlowRenderer` is **not** changed.
- Messages and proposals are drawn by `FeedCard.jsx`; command colours and icons are in `commandStyles.js`.
- `Flow` clones its child and keeps the child's own props:

```jsx
<Flow key={room} item={topicId} isCommunity={true}>
  <ScopeFeed commands={scopeCommands(topicId)} />
</Flow>
```

**Data.** react-query with keys that include the community and topic ids; invalidate after mutations. For the list use `refetchInterval: 30000`: legacy has no per-group refresh event.

## Permissions (replaces the author-only rules above)

**Any member of the group can do anything in this tool**: create, edit, delete, merge, segment and propose, on any topic. `author_id` is only displayed. Outsiders get 403 and anonymous requests 401. Closed topics are read-only for everyone.

## Requirement items

Migration: `migrations/2.31.0/redes_am_requirements.sql`. Below "Escala": requisitos funcionais e não funcionais, riscos e limites, atores (chips), dados, integração, segurança/LGPD, desempenho. All optional. Labels and help texts live in `tools/ScopeTopics/fields.js`.
Merge joins each text under its source title and unites atores and tags; segment copies everything except the title.

## Finish, reopen, download

- Header: "← Voltar" and an "Ações" dropdown: Mesclar, Segmentar, Finalizar, Download, Excluir on open topics; Reabrir, Download on closed ones. Only Salvar is under the form.
- The list shows active topics, then two collapsed groups: "Finalizados" and "Mesclados e segmentados".
- `POST /scope_topic/:id/close` after confirmation (unsaved changes are saved first): the topic becomes read-only. **Escala is mandatory to finish**: the UI warns and the server answers 400.
- Download is offered on every saved topic; the file states its status ("Em elaboração", "Finalizado", "Encerrado").
- A closed topic offers Reabrir (`POST /:id/reopen`) only if nothing was merged or segmented from it.
- Download builds `<title>.md` in the browser, in form order, without the feed (`tools/ScopeTopics/markdown.js`).

## Merge and segment (added after the first version)

Migration: `migrations/2.31.0/redes_am_merge_segment.sql` (`scope_topics."closedAt"`, table `scope_topic_origins`).

- "Mesclar" and "Segmentar" sit at the right of the form's button row. **Any group member** can use them on an open topic.
- `POST /scope_topic/:id/merge` `{title, otherIds}`: one new topic from this one plus 1 to 20 others. Descriptions are concatenated under each source title; tags are joined; scale is kept only if all sources agree.
- `POST /scope_topic/:id/segment` `{titles}`: 2 to 20 new topics, each with a copy of description, tags and scale.
- Whoever acts is the author of the new topics. Each new feed starts with a single message naming the sources.
- Sources are **closed**: readable, but no edit, delete or proposals, and no input in the feed. Plain messages go through the shared socket, so the server does not block them.
- `/mesclar` and `/segmentar` remain proposals only.

## 7. Out of scope, and known gaps to report (do not fix silently)

- The existing `gt` member and invite endpoints, which `Members` uses, appear to have no authorization (`services/gt` has no `security.js`).
- Feed messages and socket rooms do not appear to check group membership, so topic feeds may be readable by outsiders who build the room name.
- Verify both, tell the user, and ask before changing shared code.
- Not included: portal pages, network connections, maps, automatically applying proposals.

## 8. Working rules and checks

- Do not run the migration against staging or production. Run locally using `DATABASE_URL` from `packages/backend/.env.local`, after confirming it points to a local database. Do not print secrets.
- Dev: `npm run dev` in `packages/backend` (port 4006) and in `packages/front`. Restart the backend after adding the service, and log in again (or reload) after changing memberships.
- No test suite exists, so verify by hand:

1. Migration run twice: no errors, no duplicate rows.
2. Member sees Redes.A&M on the home page with three tools; home and navbar render for old groups too.
3. Create, edit and delete a topic; reload keeps the URL and data.
4. Second member: can read and post, cannot edit or delete (also with `curl`: 403).
5. Non-member and no token: 403 and 401 on every endpoint.
6. Feed posts stay within their topic.
7. Each command, by mouse and by keyboard: the proposal appears live for both users and leaves the topic unchanged. Unknown `/xyz` is not published. In "conversa", typing `/` behaves as before.
8. Creating a group of another type still works (sequence check).
9. `npm run build` in `packages/front` succeeds.
